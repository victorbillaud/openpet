import { affectChannels, faceProfile } from "@openpet/contract"

export const channels = { ...faceProfile.channels, ...affectChannels }

export type MochiValues = Readonly<Record<keyof typeof channels, number>>

/** The members of the shader's `Mochi` struct, by name. */
export interface ShaderInputs {
  readonly resolution: readonly [width: number, height: number]
  readonly breath: number
  readonly eyeOpenness: number
  readonly mouthCurve: number
  readonly mouthOpenness: number
  readonly blush: number
  readonly warmth: number
  readonly glow: number
}

/** Provisional, no source: the pleasantness below which there is no blush. */
const blushFrom = -0.05

/** Provisional, no source: how fast the blush deepens with pleasantness. */
const blushGain = 1

/** Provisional, no source: how far pleasantness moves the warmth from 0.5. */
const warmthGain = 0.6

/** Provisional, no source: how far energy moves the glow from 0.5. */
const glowGain = 0.6

const unit = (value: number) => Math.min(1, Math.max(0, value))

/**
 * The shader's inputs for one display frame. The affect only shapes the look:
 * the light and the blush, never the geometry.
 */
export function shaderInputs(
  values: MochiValues,
  resolution: readonly [number, number]
): ShaderInputs {
  return {
    resolution,
    breath: values["face.breath"],
    eyeOpenness: values["face.eyeOpenness"],
    mouthCurve: values["face.mouthCurve"],
    mouthOpenness: values["face.mouthOpenness"],
    blush: unit((values["affect.pleasantness"] - blushFrom) * blushGain),
    warmth: unit(0.5 + values["affect.pleasantness"] * warmthGain),
    glow: unit(0.5 + values["affect.energy"] * glowGain),
  }
}
