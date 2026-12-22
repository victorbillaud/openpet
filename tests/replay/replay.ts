import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import type { Frame, Renderer, TimedEvent } from "@openpet/contract"
import type { DroppedIntent } from "@openpet/agent-kit"
import {
  createRuntime,
  createState,
  defaultTickHz,
  msToTicks,
  step,
  type AttentionTarget,
  type Creature,
  type Intent,
  type LifecycleEvent,
  type Presence,
  type ShownText,
  type StepInput,
} from "@openpet/core"
import {
  serializeEvents,
  serializeTimeline,
  type Timeline,
} from "@openpet/testing"
import { serializeFace, serializeSpeech } from "../filtered.ts"
import { serializeWithoutTime } from "../without-time.ts"
import {
  defaultChunk,
  inputsOf,
  sendTo,
  type Fixture,
  type Input,
} from "./inputs.ts"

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

/** `of` a fixture's name, computed on first use and kept. */
export function perFixture<T>(of: (name: string) => T): (name: string) => T {
  const known = new Map<string, T>()
  return (name) => {
    if (!known.has(name)) known.set(name, of(name))
    return known.get(name)!
  }
}

/** A host beside the replay: its renderers, and what it does at each host time. */
export interface Beside {
  readonly renderers: readonly Renderer[]
  /** Moves the host's clock to `now`, then calls `advance` once. */
  at(now: number, advance: () => void): void
}

/** Runs a fixture on a virtual host clock, the way `record` does. */
export function replay(
  creature: Creature,
  fixture: Fixture,
  seed: number,
  tickHz = defaultTickHz,
  chunk = defaultChunk,
  beside?: Beside
): Replay {
  const frames: Frame[] = []
  const events: { tick: number; event: TimedEvent }[] = []
  const sent: (Input & { tick: number })[] = []
  const runtime = createRuntime({
    creature,
    seed,
    tickHz,
    renderers: [
      {
        contract: 1,
        render(frame, published) {
          frames.push(frame)
          for (const event of published) {
            events.push({ tick: frame.tick, event })
          }
        },
      },
      ...(beside?.renderers ?? []),
    ],
  })
  const { inputs, dropped } = inputsOf(creature, fixture, chunk)
  const hidden = fixture.hidden ?? []
  const pending: Input[] = []
  const presence: [number, Presence][] = []
  let level: Presence = "unsure"
  let next = 0
  for (let now = 0; now <= fixture.seconds * 1000; now += hostStepMs) {
    for (; next < inputs.length && inputs[next]!.atMs <= now; next++) {
      const { input } = inputs[next]!
      sendTo(runtime, input)
      if ("presence" in input) level = input.presence
      else pending.push(input)
    }
    if (hidden.some(([from, to]) => from <= now && now < to)) continue
    const tick = frames.length
    if (beside) beside.at(now, () => runtime.advance(now))
    else runtime.advance(now)
    if (frames.length === tick) continue
    if (level !== (presence.at(-1)?.[1] ?? "unsure")) {
      presence.push([tick, level])
      sent.push({ tick, presence: level })
    }
    for (const input of pending.splice(0)) sent.push({ ...input, tick })
  }
  return {
    seed,
    tickHz,
    frames,
    events,
    sent,
    dropped,
    ...(fixture.presence && { presence }),
  }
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
  let shown: ShownText[] = []
  let applied: Presence = "unsure"
  let presence: Presence = "unsure"
  let interrupted = false
  let origin: number | undefined
  let tick = 0
  let skipped = 0
  let next = 0
  for (let now = 0; now <= fixture.seconds * 1000; now += hostStepMs) {
    for (; next < inputs.length && inputs[next]!.atMs <= now; next++) {
      const { input } = inputs[next]!
      const open = shown.at(-1)?.ended === false
      if ("presence" in input) presence = input.presence
      else if (input.event) {
        if (input.event.type === "session.start") {
          intents = []
          shown = []
        }
        events.push(input.event)
      } else if (input.intent) {
        intents.push(input.intent)
      } else if ("shown" in input) {
        const units = (open ? shown.pop()!.units : 0) + input.shown
        shown.push({ units, ended: false })
      } else if ("interrupt" in input) {
        intents = []
        shown = []
        interrupted = true
      } else {
        shown.push({ units: open ? shown.pop()!.units : 0, ended: true })
      }
    }
    if (hidden.some(([from, to]) => from <= now && now < to)) continue
    origin ??= now
    const elapsed = Math.floor(((now - origin) * tickHz) / 1000)
    const behind = elapsed - skipped + 1 - tick
    let skippedTicks = behind > longGap ? behind - 1 : 0
    skipped += skippedTicks
    if (skippedTicks > 0) {
      intents = []
      shown = shown.some(({ ended }) => ended)
        ? [{ units: 0, ended: true }]
        : []
    }
    for (; tick <= elapsed - skipped; tick++) {
      yield {
        ...(presence === applied ? {} : { presence }),
        events,
        intents,
        shown,
        skippedTicks,
        ...(interrupted ? { interrupted } : {}),
      }
      applied = presence
      events = []
      intents = []
      shown = []
      skippedTicks = 0
      interrupted = false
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

/** A look attention started, read from the engine state. */
export interface Started {
  readonly tick: number
  /** The lived tick it started on. */
  readonly lived: number
  readonly presence: Presence
  readonly target: AttentionTarget
  readonly x: number
  readonly y: number
  /** 1: an approval, 2: a look intent, 3: a turn, 4: owed, 5: idle, 6: speaking. */
  readonly rule: number
  /** The turns open and the approvals pending as it starts. */
  readonly turns: number
  readonly approvals: number
}

/** Each look attention starts over a fixture, in order. */
export function looksOf(
  creature: Creature,
  fixture: Fixture,
  seed = 7,
  tickHz = defaultTickHz
): Started[] {
  const started: Started[] = []
  let presence: Presence = "unsure"
  let state = createState(creature, { seed, tickHz })
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    const next = step(creature, state, input)
    presence = input.presence ?? presence
    const { look } = next.state.attention
    const { turns, approvals } = next.state.work
    if (look !== state.attention.look) {
      const { target, x, y, since, rule } = look
      started.push({
        tick: next.frame.tick,
        lived: since,
        presence,
        target,
        x,
        y,
        rule,
        turns: turns.length,
        approvals: approvals.length,
      })
    }
    state = next.state
  }
  return started
}

/** A clip selection played, read from the engine state. */
export interface Played {
  readonly tick: number
  readonly lived: number
  /** The moment whose pool it came from. */
  readonly moment: string
  readonly reaction: string
  readonly size: number
  readonly factor: number
  /** How many ticks of it showed: 0 when a wake tick dropped it. */
  readonly length: number
  /** The id of the event that fired the moment, when it has one. */
  readonly cause?: string
  /** The pool's reactions no claim held on the cue tick, itself included. */
  readonly eligible: readonly string[]
}

/** Each clip selection plays over a fixture, in order, leaving out the clips a `do` plays. */
export function playsOf(
  creature: Creature,
  fixture: Fixture,
  seed = 7,
  tickHz = defaultTickHz
): Played[] {
  const played: Omit<Played, "length">[] = []
  const lengths: number[] = []
  const pools = creature.pools ?? {}
  let state = createState(creature, { seed, tickHz })
  let reacting = false
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    const next = step(creature, state, input)
    const before = state.player.play
    const { play } = next.state.player
    const dropped =
      (input.skippedTicks > 0 || input.interrupted === true) &&
      before?.tick === 0
    if (reacting && before && play !== before && !dropped) {
      lengths[lengths.length - 1]!++
    }
    const cued = play?.tick === 0
    if (cued) reacting = next.state.player.seed !== state.player.seed
    if (cued && reacting) {
      const fresh = next.state.memory.filter(
        (fact) => !state.memory.includes(fact)
      )
      const moment = fresh
        .flatMap(({ key }) => (key.kind === "moment" ? [key.name] : []))
        .sort()
        .find((name) => pools[name]?.reactions.includes(play.clip))!
      const pause = fresh.find(({ key }) => key.kind === "reaction")!
      const held = new Set(
        creature.behaviors.flatMap(({ name, claims = [] }) =>
          Object.hasOwn(next.state.claims, name) ? claims : []
        )
      )
      const eligible = pools[moment]!.reactions.filter((reaction) =>
        Object.keys(creature.clips![reaction]!.keys ?? {}).every(
          (channel) => !held.has(channel)
        )
      )
      played.push({
        tick: next.frame.tick,
        lived: next.state.lived - 1,
        moment,
        reaction: play.clip,
        size: play.size,
        factor: play.factor,
        ...(pause.cause === undefined ? {} : { cause: pause.cause }),
        eligible,
      })
      lengths.push(0)
    }
    state = next.state
  }
  return played.map((play, i) => ({ ...play, length: lengths[i]! }))
}

const sha256Of = (text: string) =>
  createHash("sha256").update(text).digest("hex")

/**
 * The stored form of a replay: the sha256 of the full timeline, of the
 * timeline without frame time, of its events, of the face alone and of the
 * speech alone, then the affect channels once a second.
 */
export function summarize(timeline: Timeline): string {
  const header = JSON.stringify({
    seed: timeline.seed,
    tickHz: timeline.tickHz,
    frames: timeline.frames.length,
    sha256: sha256Of(serializeTimeline(timeline)),
    sha256WithoutTime: sha256Of(serializeWithoutTime(timeline)),
    sha256Events: sha256Of(serializeEvents(timeline)),
    sha256Face: sha256Of(serializeFace(timeline)),
    sha256Speech: sha256Of(serializeSpeech(timeline)),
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
