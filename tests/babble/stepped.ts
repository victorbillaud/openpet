import type {
  ChannelMeta,
  Frame,
  SyllableEvent,
  TimedEvent,
} from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  step,
  type Behavior,
  type Creature,
  type EngineState,
  type StepInput,
} from "@openpet/core"
import { stepInputsOf, type Fixture } from "../replay/replay.ts"
import type { SpokenText } from "./anti-patterns.ts"

/** One tick of a fixture, stepped by hand so the engine state shows. */
export interface Stepped {
  readonly input: StepInput
  /** This tick's lived time. */
  readonly now: number
  readonly before: EngineState
  readonly after: EngineState
  readonly frame: Frame
  readonly events: readonly TimedEvent[]
}

/** Every tick of `fixture`, the way the runtime steps it. */
export function stepped(
  creature: Creature,
  fixture: Fixture,
  seed = 7,
  tickHz = defaultTickHz
): Stepped[] {
  const ticks: Stepped[] = []
  let state = createState(creature, { seed, tickHz })
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    const next = step(creature, state, input)
    ticks.push({
      input,
      now: state.lived + input.skippedTicks,
      before: state,
      after: next.state,
      frame: next.frame,
      events: next.events,
    })
    state = next.state
  }
  return ticks
}

/** Where `traced` writes a behavior's own proposal for `face.mouthOpenness`. */
export const traceOf = (name: string) => `body.mouthOpenness.${name}`

/** `behavior`, also writing its mouth to a channel of its own, so it reads apart from the mix. */
export function traced(behavior: Behavior): Behavior {
  const meta: ChannelMeta = {
    range: [-2, 2],
    blend: "add",
    interpolation: "linear",
  }
  return {
    ...behavior,
    channels: { ...behavior.channels, [traceOf(behavior.name)]: meta },
    step(state, input) {
      const next = behavior.step(state, input)
      return {
        ...next,
        values: {
          ...next.values,
          [traceOf(behavior.name)]: next.values["face.mouthOpenness"]!,
        },
      }
    },
  }
}

/** Each syllable published over `ticks`, with the index of its tick and its onset as a lived tick. */
export function syllablesOf(ticks: readonly Stepped[], tickHz = defaultTickHz) {
  return ticks.flatMap(({ events }, index) =>
    events.flatMap((event) =>
      event.kind === "syllable"
        ? [
            {
              index,
              event,
              onset: Math.round((event.timeMs * tickHz) / 1000),
              ticks: Math.round((event.payload.lengthMs * tickHz) / 1000),
            },
          ]
        : []
    )
  )
}

/** The ids of every syllable cancelled over `ticks`. */
export const cancelledOf = (ticks: readonly Stepped[]) =>
  new Set(
    ticks.flatMap(({ events }) =>
      events.flatMap((event) =>
        event.kind === "cancel" ? [event.payload.target] : []
      )
    )
  )

/**
 * Each syllable played over `ticks`, in order, none cancelled, and whether an
 * opening published it: only an opening goes on being planned after one.
 */
export function playedOf(ticks: readonly Stepped[]) {
  const cancelled = cancelledOf(ticks)
  return syllablesOf(ticks)
    .filter(({ event }) => !cancelled.has(event.id))
    .map((syllable) => ({
      ...syllable,
      opening:
        ticks[syllable.index]!.after.babble.utterance?.kind === "opening",
    }))
}

/**
 * Each text over `ticks`, as the engine reads `StepInput.shown`, with the
 * syllables of its utterances that weren't cancelled. A `session.start` or
 * an interrupt ends the open text. A syllable belongs to the last text that spoke: a new
 * text speaks only once the last one's utterances are planned.
 */
export function textsOf(ticks: readonly Stepped[]): SpokenText[] {
  const cancelled = cancelledOf(ticks)
  const texts: { endedMs?: number; syllables: SyllableEvent[] }[] = []
  let open: number | undefined
  let speaking: number | undefined
  for (const { input, after, frame, events } of ticks) {
    if (
      open !== undefined &&
      (input.interrupted ||
        input.events.some(({ type }) => type === "session.start"))
    ) {
      texts[open]!.endedMs = frame.timeMs
      open = undefined
    }
    let started: number | undefined
    for (const { units, ended } of input.shown) {
      if (units > 0 && open === undefined) {
        started = open = texts.push({ syllables: [] }) - 1
      }
      if (ended && open !== undefined) {
        texts[open]!.endedMs = frame.timeMs
        open = undefined
      }
    }
    const spoke =
      started === open
        ? after.babble.text?.speaks
        : after.babble.utterance?.kind === "closing"
    if (started !== undefined && spoke) speaking = started
    for (const event of events) {
      if (event.kind === "syllable" && !cancelled.has(event.id)) {
        texts[speaking!]!.syllables.push(event)
      }
    }
  }
  return texts
}
