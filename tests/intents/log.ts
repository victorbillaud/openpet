import type { Frame } from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  emotions,
  step,
  type Affect,
  type Creature,
  type Emotion,
  type EngineState,
  type FeelLevel,
  type Intent,
  type LifecycleEvent,
} from "@openpet/core"
import { creature } from "../../demos/creature.ts"

export const tickHz = defaultTickHz
export const at = (seconds: number) => Math.round(seconds * tickHz)

export const allEmotions = Object.keys(emotions) as Emotion[]

export const feel = (emotion: Emotion, level: FeelLevel): Intent => ({
  verb: "feel",
  emotion,
  level,
})

/** A creature, the demo one by default, declaring these emotions. */
export const declaring = (
  feel: readonly Emotion[],
  from: Creature = creature
): Creature => ({ ...from, intents: { feel } })

/** What reaches the engine, at seconds from the start. */
export type Log = readonly (readonly [
  seconds: number,
  LifecycleEvent | Intent,
])[]

export interface Run {
  readonly frames: readonly Frame[]
  readonly moods: readonly Affect[]
  readonly state: EngineState
}

/** Steps the engine through `seconds` of a log, one tick at a time. */
export function run(
  subject: Creature,
  seconds: number,
  log: Log = [],
  from = createState(subject, { seed: 7, tickHz })
): Run {
  let state = from
  const frames: Frame[] = []
  const moods: Affect[] = []
  for (let tick = 0; tick < at(seconds); tick++) {
    const due = log.filter(([s]) => at(s) === tick).map(([, item]) => item)
    const next = step(subject, state, {
      events: due.filter((item) => !("verb" in item)) as LifecycleEvent[],
      intents: due.filter((item) => "verb" in item) as Intent[],
      shown: [],
      skippedTicks: 0,
    })
    state = next.state
    frames.push(next.frame)
    moods.push(state.affect.mood)
  }
  return { frames, moods, state }
}

export const affectOf = (frame: Frame): Affect => ({
  pleasantness: frame.channels["affect.pleasantness"]!,
  energy: frame.channels["affect.energy"]!,
})

/** The largest distance between the affect two runs' frames show. */
export function farthest(a: Run, b: Run): number {
  return Math.max(
    ...a.frames.map((frame, i) => {
      const x = affectOf(frame)
      const y = affectOf(b.frames[i]!)
      return Math.hypot(x.pleasantness - y.pleasantness, x.energy - y.energy)
    })
  )
}
