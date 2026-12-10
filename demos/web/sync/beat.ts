import type { Frame, Renderer, TimedEvent } from "@openpet/contract"
import { defaultTickHz, msToTicks, planningHorizonMs } from "@openpet/core"
import type { FaceValues } from "@openpet/renderer-canvas"
import type { Voice } from "@openpet/renderer-web-audio"

const tickHz = defaultTickHz
/** One beat a second, far enough apart to tell on film. Provisional: starting point. */
const beatTicks = tickHz
/** A click is published a planning horizon ahead, as babble plans a syllable. */
const horizonTicks = msToTicks(planningHorizonMs, tickHz)
const timeOf = (tick: number) => (tick * 1000) / tickHz

/** Short, bright and at full volume, so it reads as a click. Provisional: by ear, starting point. */
export const clickVoice: Voice = {
  basePitchHz: 1000,
  formantHz: 5000,
  glideSemitones: 0,
  volume: 1,
  energyGain: 0,
  pleasantnessGain: 0,
}

/**
 * The frame of `tick` and the events published with it. A beat's tick
 * publishes a click a planning horizon ahead, and the frame at that time
 * flashes: `face.mouthOpenness` is 1 on it and 0 on every other.
 */
export function beatAt(tick: number): {
  readonly frame: Frame
  readonly events: readonly TimedEvent[]
} {
  const flash = tick >= horizonTicks && (tick - horizonTicks) % beatTicks === 0
  const frame = {
    tick,
    timeMs: timeOf(tick),
    channels: { "face.mouthOpenness": flash ? 1 : 0 },
  }
  if (tick % beatTicks !== 0) return { frame, events: [] }
  return {
    frame,
    events: [
      {
        kind: "syllable",
        id: `click:${tick / beatTicks}`,
        timeMs: timeOf(tick) + planningHorizonMs,
        /** One tick long. Provisional: by ear, starting point. */
        payload: { lengthMs: 1000 / tickHz, role: "passing", pitchStep: 0 },
      },
    ],
  }
}

/** The whole canvas is white while the flash is above 0.5, and black otherwise. */
export const flashOf = (values: FaceValues): "white" | "black" =>
  values["face.mouthOpenness"] > 0.5 ? "white" : "black"

/**
 * Hands every renderer each tick's frame and events due by `now`, from the
 * first advance, on the host clock and with no runtime.
 */
export function createBeats(renderers: readonly Renderer[]): {
  advance(now: number): void
} {
  let start: number | undefined
  let next = 0
  return {
    advance(now) {
      start ??= now
      for (; timeOf(next) <= now - start; next++) {
        const { frame, events } = beatAt(next)
        for (const renderer of renderers) renderer.render(frame, events)
      }
    },
  }
}
