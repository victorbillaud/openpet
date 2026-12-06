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
