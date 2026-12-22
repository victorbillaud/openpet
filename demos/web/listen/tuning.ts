import type { affectChannels, Renderer } from "@openpet/contract"
import {
  createWebAudioRenderer,
  voiceDefaults,
  type AudioOutput,
  type Voice,
} from "@openpet/renderer-web-audio"

/** The affect channels the page pins for the sound alone. */
export type Pins = Partial<Record<keyof typeof affectChannels, number>>

/**
 * The listening page's one audio renderer. It forwards each frame to a web
 * audio renderer in `voice`, with the pinned affect channels in place of the
 * frame's own, and leaves the frame itself as it is, so the canvas never sees
 * a pin. The renderer has no voice setter, so `tune` makes a new one on the
 * same output.
 */
export function createTunedVoice(options: {
  readonly output: AudioOutput
  readonly voice: Voice
  readonly pins: Pins
  readonly now?: () => number
}): Renderer & { tune(voice: Voice): void; pin(pins: Pins): void } {
  const { output, now } = options
  const rendererIn = (voice: Voice) =>
    createWebAudioRenderer({ output, voice, ...(now && { now }) })
  let renderer = rendererIn(options.voice)
  let pins = options.pins
  return {
    contract: 1,
    capabilities: renderer.capabilities,
    render(frame, events) {
      renderer.render(
        { ...frame, channels: { ...frame.channels, ...pins } },
        events
      )
    },
    tune(voice) {
      renderer = rendererIn(voice)
    },
    pin(next) {
      pins = next
    },
  }
}

export interface SliderRange {
  readonly label: string
  readonly min: number
  readonly max: number
  readonly step: number
  /** What moving it does, in a line. */
  readonly hint: string
}

/**
 * A slider for each voice option, around its value in `voiceDefaults`.
 * Provisional: by ear, starting point.
 */
export const voiceSliders: Readonly<Record<keyof Voice, SliderRange>> = {
  basePitchHz: {
    label: "Base pitch (Hz)",
    min: 110,
    max: 880,
    step: 1,
    hint: "Where the voice sits. Higher sounds smaller.",
  },
  formantHz: {
    label: "Formant (Hz)",
    min: 300,
    max: 5000,
    step: 10,
    hint: "The filter's brightness. Lower is muffled, higher is buzzy.",
  },
  glideSemitones: {
    label: "Glide (semitones)",
    min: 0,
    max: 12,
    step: 0.5,
    hint: "How far the last syllable of a phrase falls.",
  },
  volume: {
    label: "Volume",
    min: 0,
    max: 0.5,
    step: 0.01,
    hint: "Loudness at neutral energy.",
  },
  energyGain: {
    label: "Energy gain",
    min: 0,
    max: 3,
    step: 0.05,
    hint: "How much energy raises pitch, loudness and brightness. 0 ignores it.",
  },
  pleasantnessGain: {
    label: "Pleasantness gain",
    min: 0,
    max: 3,
    step: 0.05,
    hint: "How much pleasantness lifts the pitch and softens the fall. 0 ignores it.",
  },
}

/** The pinned affect's sliders: the affect's own range. */
export const pinSliders: Readonly<Record<keyof Pins, SliderRange>> = {
  "affect.pleasantness": {
    label: "Pleasantness",
    min: -1,
    max: 1,
    step: 0.05,
    hint: "Below 0 the voice drops and falls further, above 0 it lifts.",
  },
  "affect.energy": {
    label: "Energy",
    min: -1,
    max: 1,
    step: 0.05,
    hint: "Below 0 it is low, soft and dull, above 0 high, loud and bright.",
  },
}

/** Voices to start from. Provisional: by ear, starting point. */
export const voicePresets: readonly {
  readonly name: string
  readonly hint: string
  readonly voice: Voice
}[] = [
  {
    name: "Default",
    hint: "The voice the renderer ships with.",
    voice: voiceDefaults,
  },
  {
    name: "Small and chirpy",
    hint: "High and bright, with a wide fall: a small creature.",
    voice: {
      basePitchHz: 520,
      formantHz: 2400,
      glideSemitones: 5,
      volume: 0.22,
      energyGain: 1.2,
      pleasantnessGain: 1,
    },
  },
  {
    name: "Low and mellow",
    hint: "Low and muffled, with a gentle fall: a larger creature.",
    voice: {
      basePitchHz: 180,
      formantHz: 700,
      glideSemitones: 2,
      volume: 0.32,
      energyGain: 0.8,
      pleasantnessGain: 1,
    },
  },
  {
    name: "Expressive",
    hint: "The default, with mood moving the voice twice as much.",
    voice: {
      ...voiceDefaults,
      glideSemitones: 4,
      energyGain: 2,
      pleasantnessGain: 2,
    },
  },
  {
    name: "Steady",
    hint: "The default, with mood ignored: compare it with the others.",
    voice: { ...voiceDefaults, energyGain: 0, pleasantnessGain: 0 },
  },
]

/** Moods to hold the sound at, whatever the creature feels. Provisional: starting point. */
export const pinPresets: readonly {
  readonly name: string
  readonly hint: string
  readonly pins: Pins
}[] = [
  {
    name: "Follow the creature",
    hint: "The sound takes the creature's own mood.",
    pins: {},
  },
  {
    name: "Pleased and lively",
    hint: "High pleasantness, high energy.",
    pins: { "affect.pleasantness": 0.8, "affect.energy": 0.8 },
  },
  {
    name: "Content and calm",
    hint: "High pleasantness, low energy.",
    pins: { "affect.pleasantness": 0.7, "affect.energy": -0.7 },
  },
  {
    name: "Tense",
    hint: "Low pleasantness, high energy.",
    pins: { "affect.pleasantness": -0.7, "affect.energy": 0.8 },
  },
  {
    name: "Weary",
    hint: "Low pleasantness, low energy.",
    pins: { "affect.pleasantness": -0.7, "affect.energy": -0.7 },
  },
]
