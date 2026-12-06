import type { ChannelMeta, Frame, TimedEvent } from "@openpet/contract"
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
