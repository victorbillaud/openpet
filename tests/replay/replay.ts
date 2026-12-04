import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import type { Frame } from "@openpet/contract"
import {
  createIntentParser,
  type DroppedIntent,
  type ParsedText,
} from "@openpet/agent-kit"
import {
  createRuntime,
  defaultTickHz,
  msToTicks,
  type Creature,
  type Intent,
  type LifecycleEvent,
  type StepInput,
} from "@openpet/core"
import { serializeTimeline, type Timeline } from "@openpet/testing"

/**
 * Provisional: the input log format isn't settled. Times are host ms from the
 * start. During a hidden range the host never advances the runtime, like a
 * hidden browser tab. Each text entry is one message the mind streams, with
 * its intent tags inline.
 */
export interface Fixture {
  readonly seconds: number
  readonly hidden?: readonly (readonly [fromMs: number, toMs: number])[]
  readonly events: readonly (readonly [
    atMs: number,
    type: string,
    id?: string,
  ])[]
  readonly text?: readonly (readonly [atMs: number, text: string])[]
}

type Input =
  | { readonly event: LifecycleEvent; readonly intent?: never }
  | { readonly intent: Intent; readonly event?: never }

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
/**
 * Provisional: text appears at a constant rate from its entry's time, and an
 * intent fires when the text reaches it. Reigns' babble runs at 55 characters
 * a second (Disasterpeace, motion-and-feel knowledge).
 */
const displayedPerSecond = 55
/** Splitting the text differently never changes the timeline. */
const defaultChunk = 7

export const fixtureNames = (): string[] =>
  readdirSync(sessions)
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .sort()

export const loadFixture = (name: string): Fixture =>
  JSON.parse(readFileSync(new URL(`${name}.json`, sessions), "utf8"))

/**
 * The fixture's events and the intents its text expresses, in host time order,
 * events first at the same time. Each text streams through its own parser in
 * chunks of `chunk` characters.
 */
export function inputsOf(
  creature: Creature,
  fixture: Fixture,
  chunk = defaultChunk
) {
  const timed: { atMs: number; input: Input }[] = fixture.events.map(
    ([atMs, type, id]) => ({
      atMs,
      input: {
        event: (id === undefined ? { type } : { type, id }) as LifecycleEvent,
      },
    })
  )
  const dropped: (DroppedIntent & { atMs: number })[] = []
  const shownAt = (startMs: number, offset: number) =>
    startMs + (offset * 1000) / displayedPerSecond
  for (const [startMs, text] of fixture.text ?? []) {
    const parser = createIntentParser(creature.intents)
    const parts: ParsedText[] = []
    for (let at = 0; at < text.length; at += chunk) {
      parts.push(parser.push(text.slice(at, at + chunk)))
    }
    parts.push(parser.end())
    for (const { intents, dropped: lost } of parts) {
      for (const { offset, intent } of intents) {
        timed.push({ atMs: shownAt(startMs, offset), input: { intent } })
      }
      for (const tag of lost) {
        dropped.push({ ...tag, atMs: shownAt(startMs, tag.offset) })
      }
    }
  }
  return {
    inputs: timed.sort((a, b) => a.atMs - b.atMs),
    dropped: dropped.sort((a, b) => a.atMs - b.atMs),
  }
}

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
