import type { Affect } from "./affect.ts"
import type { Attention } from "./attention.ts"
import {
  blinkDefaults,
  checkBlink,
  initialBlink,
  stepBlink,
  type BlinkOptions,
  type BlinkState,
} from "./blink.ts"
import {
  breathingDefaults,
  checkBreathing,
  initialBreathing,
  stepBreathing,
  type BreathingOptions,
  type BreathingState,
} from "./breathing.ts"
import {
  checkGaze,
  gazeDefaults,
  initialGaze,
  stepGaze,
  type GazeOptions,
  type GazeState,
} from "./gaze.ts"
import { streamSeed } from "./random.ts"

/** The creature's own options for each rhythm. */
interface Tuning {
  readonly breathing?: Partial<BreathingOptions>
  readonly blink?: Partial<BlinkOptions>
  readonly gaze?: Partial<GazeOptions>
}

/** @experimental Each rhythm draws from its own random stream, keyed by its name. */
export interface RhythmsState {
  readonly breathing: BreathingState
  readonly blink: BlinkState
  readonly gaze: GazeState
}

const optionsOf = ({ breathing, blink, gaze }: Tuning) => ({
  breathing: { ...breathingDefaults, ...breathing },
  blink: { ...blinkDefaults, ...blink },
  gaze: { ...gazeDefaults, ...gaze },
})

/** Throws on options that would stop a rhythm. */
export function initialRhythms(
  tuning: Tuning,
  seed: number,
  tickHz: number
): RhythmsState {
  const { breathing, blink, gaze } = optionsOf(tuning)
  checkBreathing(breathing, tickHz)
  checkBlink(blink, tickHz)
  checkGaze(gaze, tickHz)
  return {
    breathing: initialBreathing(
      streamSeed(seed, "breathing"),
      breathing,
      tickHz
    ),
    blink: initialBlink(streamSeed(seed, "blink"), blink, tickHz),
    gaze: initialGaze(streamSeed(seed, "gaze"), gaze, tickHz),
  }
}

export function stepRhythms(
  state: RhythmsState,
  tuning: Tuning,
  affect: Affect,
  attention: Attention,
  tickHz: number
) {
  const options = optionsOf(tuning)
  const breathing = stepBreathing(
    state.breathing,
    options.breathing,
    affect.energy,
    tickHz
  )
  const blink = stepBlink(state.blink, options.blink, attention, tickHz)
  const gaze = stepGaze(state.gaze, options.gaze, attention, tickHz)
  return {
    state: { breathing: breathing.state, blink: blink.state, gaze },
    breath: breathing.breath,
    eyeOpenness: blink.eyeOpenness,
    eyes: gaze.eyes,
  }
}
