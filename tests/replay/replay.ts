import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import type { Frame } from "@openpet/contract"
import {
  createRuntime,
  defaultTickHz,
  msToTicks,
  type Creature,
  type LifecycleEvent,
  type StepInput,
} from "@openpet/core"
import { serializeTimeline, type Timeline } from "@openpet/testing"

/**
 * Provisional: the input log format isn't settled. Times are host ms from the
 * start. During a hidden range the host never advances the runtime, like a
 * hidden browser tab.
 */
export interface Fixture {
  readonly seconds: number
  readonly hidden?: readonly (readonly [fromMs: number, toMs: number])[]
  readonly events: readonly (readonly [
    atMs: number,
    type: string,
    id?: string,
  ])[]
}

export interface Replay extends Timeline {
  /** Each event with the tick it reached the engine at. */
  readonly sent: readonly {
    readonly tick: number
    readonly event: LifecycleEvent
  }[]
}

const sessions = new URL("sessions/", import.meta.url)
const hostStepMs = 50
/** The runtime's long-gap threshold, which it doesn't export. */
const runtimeLongGapMs = 2000

export const fixtureNames = (): string[] =>
  readdirSync(sessions)
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .sort()

export const loadFixture = (name: string): Fixture =>
  JSON.parse(readFileSync(new URL(`${name}.json`, sessions), "utf8"))

export const eventsOf = (fixture: Fixture) =>
  fixture.events.map(([atMs, type, id]) => ({
    atMs,
    event: (id === undefined ? { type } : { type, id }) as LifecycleEvent,
  }))

/** Runs a fixture on a virtual host clock, the way `record` does. */
export function replay(
  creature: Creature,
  fixture: Fixture,
  seed: number,
  tickHz = defaultTickHz
): Replay {
  const frames: Frame[] = []
  const sent: { tick: number; event: LifecycleEvent }[] = []
  const runtime = createRuntime({
    creature,
    seed,
    tickHz,
    renderers: [{ render: (frame) => frames.push(frame) }],
  })
  const events = eventsOf(fixture)
  const hidden = fixture.hidden ?? []
  const pending: LifecycleEvent[] = []
  let next = 0
  for (let now = 0; now <= fixture.seconds * 1000; now += hostStepMs) {
    for (; next < events.length && events[next]!.atMs <= now; next++) {
      runtime.send(events[next]!.event)
      pending.push(events[next]!.event)
    }
    if (hidden.some(([from, to]) => from <= now && now < to)) continue
    for (const event of pending.splice(0)) {
      sent.push({ tick: frames.length, event })
    }
    runtime.advance(now)
  }
  return { seed, tickHz, frames, sent }
}

/** The step inputs the runtime gives the engine while `replay` drives it. */
export function* stepInputsOf(
  fixture: Fixture,
  tickHz = defaultTickHz
): Generator<StepInput> {
  const events = eventsOf(fixture)
  const hidden = fixture.hidden ?? []
  const longGap = msToTicks(runtimeLongGapMs, tickHz)
  let pending: LifecycleEvent[] = []
  let tick = 0
  let skipped = 0
  let next = 0
  for (let now = 0; now <= fixture.seconds * 1000; now += hostStepMs) {
    for (; next < events.length && events[next]!.atMs <= now; next++) {
      pending.push(events[next]!.event)
    }
    if (hidden.some(([from, to]) => from <= now && now < to)) continue
    const elapsed = Math.floor((now * tickHz) / 1000)
    const behind = elapsed - skipped + 1 - tick
    let skippedTicks = behind > longGap ? behind - 1 : 0
    skipped += skippedTicks
    for (; tick <= elapsed - skipped; tick++) {
      yield { events: pending, intents: [], skippedTicks }
      pending = []
      skippedTicks = 0
    }
  }
}

/**
 * The stored form of a replay: the sha256 of the full timeline, then the
 * affect channels once a second.
 */
export function summarize(timeline: Timeline): string {
  const sha256 = createHash("sha256")
    .update(serializeTimeline(timeline))
    .digest("hex")
  const header = JSON.stringify({
    seed: timeline.seed,
    tickHz: timeline.tickHz,
    frames: timeline.frames.length,
    sha256,
  })
  const samples = timeline.frames
    .filter((frame) => frame.tick % timeline.tickHz === 0)
    .map(({ tick, channels }) =>
      JSON.stringify({
        tick,
        "affect.energy": channels["affect.energy"],
        "affect.pleasantness": channels["affect.pleasantness"],
      })
    )
  return [header, ...samples].join("\n") + "\n"
}
