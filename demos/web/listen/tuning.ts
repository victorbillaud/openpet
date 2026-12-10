import type { affectChannels, Renderer } from "@openpet/contract"
import {
  createWebAudioRenderer,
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
}

/**
 * A slider for each voice option, around its value in `voiceDefaults`.
 * Provisional: by ear, starting point.
 */
export const voiceSliders: Readonly<Record<keyof Voice, SliderRange>> = {
  basePitchHz: { label: "Base pitch (Hz)", min: 110, max: 880, step: 1 },
  formantHz: { label: "Formant (Hz)", min: 300, max: 5000, step: 10 },
  glideSemitones: { label: "Glide (semitones)", min: 0, max: 12, step: 0.5 },
  volume: { label: "Volume", min: 0, max: 0.5, step: 0.01 },
  energyGain: { label: "Energy gain", min: 0, max: 3, step: 0.05 },
  pleasantnessGain: { label: "Pleasantness gain", min: 0, max: 3, step: 0.05 },
}

/** The pinned affect's sliders: the affect's own range. */
export const pinSliders: Readonly<Record<keyof Pins, SliderRange>> = {
  "affect.pleasantness": { label: "Pleasantness", min: -1, max: 1, step: 0.05 },
  "affect.energy": { label: "Energy", min: -1, max: 1, step: 0.05 },
}
