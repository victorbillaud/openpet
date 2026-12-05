import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import type { Frame } from "@openpet/contract"
import type { DroppedIntent } from "@openpet/agent-kit"
import {
  createRuntime,
  createState,
  defaultTickHz,
  msToTicks,
  step,
  type Creature,
  type Intent,
  type LifecycleEvent,
  type StepInput,
} from "@openpet/core"
import { serializeTimeline, type Timeline } from "@openpet/testing"
import { defaultChunk, inputsOf, type Fixture, type Input } from "./inputs.ts"

export { inputsOf, type Fixture } from "./inputs.ts"

export interface Replay extends Timeline {
  /** Each input with the tick it reached the engine at. */
  readonly sent: readonly (Input & { readonly tick: number })[]
  /** The tags the parser dropped, by host time. */
  readonly dropped: readonly (DroppedIntent & { readonly atMs: number })[]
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

/** Runs a fixture on a virtual host clock, the way `record` does. */
export function replay(
  creature: Creature,
  fixture: Fixture,
  seed: number,
  tickHz = defaultTickHz,
  chunk = defaultChunk
): Replay {
  const frames: Frame[] = []
  const sent: (Input & { tick: number })[] = []
  const runtime = createRuntime({
    creature,
    seed,
    tickHz,
    renderers: [{ render: (frame) => frames.push(frame) }],
  })
  const { inputs, dropped } = inputsOf(creature, fixture, chunk)
  const hidden = fixture.hidden ?? []
  const pending: Input[] = []
  let next = 0
  for (let now = 0; now <= fixture.seconds * 1000; now += hostStepMs) {
    for (; next < inputs.length && inputs[next]!.atMs <= now; next++) {
      const { input } = inputs[next]!
      if (input.event) runtime.send(input.event)
      else runtime.express(input.intent)
      pending.push(input)
    }
    if (hidden.some(([from, to]) => from <= now && now < to)) continue
    for (const input of pending.splice(0)) {
      sent.push({ ...input, tick: frames.length })
    }
    runtime.advance(now)
  }
  return { seed, tickHz, frames, sent, dropped }
}

/** The step inputs the runtime gives the engine while `replay` drives it. */
export function* stepInputsOf(
  creature: Creature,
  fixture: Fixture,
  tickHz = defaultTickHz
): Generator<StepInput> {
  const { inputs } = inputsOf(creature, fixture)
  const hidden = fixture.hidden ?? []
  const longGap = msToTicks(runtimeLongGapMs, tickHz)
  let events: LifecycleEvent[] = []
  let intents: Intent[] = []
  let tick = 0
  let skipped = 0
  let next = 0
  for (let now = 0; now <= fixture.seconds * 1000; now += hostStepMs) {
    for (; next < inputs.length && inputs[next]!.atMs <= now; next++) {
      const { input } = inputs[next]!
      if (input.event) events.push(input.event)
      else intents.push(input.intent)
    }
    if (hidden.some(([from, to]) => from <= now && now < to)) continue
    const elapsed = Math.floor((now * tickHz) / 1000)
    const behind = elapsed - skipped + 1 - tick
    let skippedTicks = behind > longGap ? behind - 1 : 0
    skipped += skippedTicks
    if (skippedTicks > 0) intents = []
    for (; tick <= elapsed - skipped; tick++) {
      yield { events, intents, skippedTicks }
      events = []
      intents = []
      skippedTicks = 0
    }
  }
}

/**
 * Each moment the creature fires over a fixture, with the tick of its frame
 * and its lived tick, read from the moment facts that appear in its memory.
 */
export function momentsOf(
  creature: Creature,
  fixture: Fixture,
  tickHz = defaultTickHz
): { readonly tick: number; readonly lived: number; readonly name: string }[] {
  const fired: { tick: number; lived: number; name: string }[] = []
  let state = createState(creature, { seed: 7, tickHz })
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    const before = state.memory
    const next = step(creature, state, input)
    for (const fact of next.state.memory) {
      if (fact.key.kind === "moment" && !before.includes(fact)) {
        fired.push({
          tick: next.frame.tick,
          lived: next.state.lived - 1,
          name: fact.key.name,
        })
      }
    }
    state = next.state
  }
  return fired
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
