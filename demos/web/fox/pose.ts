import { faceProfile } from "@openpet/contract"
import type { FaceValues } from "@openpet/renderer-canvas"

// Provisional. The head turn at full gaze is the maintainer's starting value.
// The breath sizes, per unit of breath, are from the look: the rise is about
// 1% of the head's height, the swell just visible.
const fullGazeYaw = (8 * Math.PI) / 180
const fullGazePitch = (5 * Math.PI) / 180
const breathRise = 0.01
const breathSwell = 0.008

/**
 * The fox shader's `Pose` uniform, member for member: fox.wgsl says what each
 * one means.
 */
export interface FoxPose {
  readonly lidUpper: number
  readonly lidLower: number
  readonly cheekLift: number
  readonly mouthCorner: number
  readonly mouthDip: number
  readonly mouthOpen: number
  readonly breathRise: number
  readonly breathSwell: number
  readonly pupil: readonly [x: number, y: number]
  readonly headYaw: number
  readonly headPitch: number
}

export const restPose: FoxPose = Object.freeze({
  lidUpper: 0,
  lidLower: 0,
  cheekLift: 0,
  mouthCorner: 0,
  mouthDip: 1,
  mouthOpen: 0,
  breathRise: 0,
  breathSwell: 0,
  pupil: Object.freeze([0, 0] as const),
  headYaw: 0,
  headPitch: 0,
})

/**
 * The fox's pose for one set of face channel values, each clamped to its
 * range first. The eyes follow eye openness alone. A smile lifts the cheeks
 * and lower lids, a frown doesn't, and the mouth's "w" flattens into one arc
 * as its corners move either way. Gaze moves the pupils and turns the head.
 */
export function foxPose(values: FaceValues): FoxPose {
  const breath = channel(values, "face.breath")
  const curve = channel(values, "face.mouthCurve")
  const gazeX = channel(values, "face.gazeX")
  const gazeY = channel(values, "face.gazeY")
  const smile = Math.max(0, curve)
  return {
    lidUpper: 1 - channel(values, "face.eyeOpenness"),
    lidLower: smile,
    cheekLift: smile,
    mouthCorner: curve,
    mouthDip: 1 - Math.abs(curve),
    mouthOpen: channel(values, "face.mouthOpenness"),
    breathRise: breath * breathRise,
    breathSwell: breath * breathSwell,
    pupil: [gazeX, gazeY],
    headYaw: gazeX * fullGazeYaw,
    headPitch: gazeY * fullGazePitch,
  }
}

function channel(values: FaceValues, name: keyof FaceValues): number {
  const [min, max] = faceProfile.channels[name].range
  return Math.min(max, Math.max(min, values[name]))
}
