import { faceProfile, type Behavior } from "@openpet/core"

/** @experimental */
export interface SmileOptions {
  readonly pleasantnessGain: number
}

/**
 * @experimental Provisional: a maintainer's choice, sized by the motion
 * knowledge's "exaggeration has to be large" (Bates, verified). Real sessions
 * keep pleasantness within 0 and 0.16, so 4 turns the demo's resting 0.1 into
 * a clear smile and a failure's drop to 0 into a flat mouth.
 */
export const smileDefaults: SmileOptions = {
  pleasantnessGain: 4,
}

/**
 * @experimental `face.mouthCurve` follows the shown pleasantness times its
 * gain, clamped to the channel's range: a smile when pleasant, a frown when
 * not. It reads the absolute pleasantness, so a creature content at rest
 * smiles slightly. It inherits the affect's rate cap through the gain, so it
 * never jumps.
 */
export function smile(options: Partial<SmileOptions> = {}): Behavior<null> {
  const { pleasantnessGain } = { ...smileDefaults, ...options }
  if (!(pleasantnessGain > 0 && Number.isFinite(pleasantnessGain))) {
    throw new RangeError("Smile needs a finite pleasantnessGain > 0.")
  }
  const channel = faceProfile.channels["face.mouthCurve"]
  const [lowest, highest] = channel.range
  return {
    name: "smile",
    channels: { "face.mouthCurve": channel },
    init: () => null,
    step: (state, { affect }) => ({
      state,
      values: {
        "face.mouthCurve": Math.min(
          highest,
          Math.max(lowest, pleasantnessGain * affect.pleasantness)
        ),
      },
    }),
  }
}
