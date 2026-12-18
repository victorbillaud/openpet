import { faceProfile, type Behavior } from "@openpet/core"

/** @experimental */
export interface SmileOptions {
  readonly pleasantnessGain: number
  /** How far the curve goes either way, short of the channel's edge. */
  readonly limit: number
}

/**
 * @experimental Provisional: a maintainer's choice, sized by the motion
 * knowledge's "exaggeration has to be large" (Bates, verified). Real sessions
 * keep pleasantness within 0 and 0.16, so 4 turns the demo's resting 0.1 into
 * a clear smile and a failure's drop to 0 into a flat mouth.
 */
export const smileDefaults: SmileOptions = {
  pleasantnessGain: 4,
  /**
   * Provisional, a maintainer's choice to judge by watching, with no source:
   * room for a wince's largest offset, 0.275, on a frown at its limit.
   */
  limit: 0.7,
}

/**
 * @experimental `face.mouthCurve` follows the shown pleasantness times its
 * gain, a smile when pleasant and a frown when not, then eases into its
 * `limit` either way. The ease starts at twice the limit less the channel's
 * edge and ends at the limit where the gain alone would reach the edge, with
 * no sudden change of slope. It reads the absolute pleasantness, so a creature
 * content at rest smiles slightly. It inherits the affect's rate cap through
 * the gain, so it never jumps.
 */
export function smile(options: Partial<SmileOptions> = {}): Behavior<null> {
  const { pleasantnessGain, limit } = { ...smileDefaults, ...options }
  if (!(pleasantnessGain > 0 && Number.isFinite(pleasantnessGain))) {
    throw new RangeError("Smile needs a finite pleasantnessGain > 0.")
  }
  const channel = faceProfile.channels["face.mouthCurve"]
  const edge = channel.range[1]
  if (!(limit >= edge / 2 && limit < edge)) {
    throw new RangeError(
      "Smile needs a limit within half the edge and the edge."
    )
  }
  const knee = 2 * limit - edge
  return {
    name: "smile",
    channels: { "face.mouthCurve": channel },
    init: () => null,
    step: (state, { affect }) => {
      const pulled = pleasantnessGain * affect.pleasantness
      const size = Math.abs(pulled)
      const left = 1 - (size - knee) / (2 * (limit - knee))
      const eased =
        size <= knee
          ? size
          : size >= edge
            ? limit
            : limit - (limit - knee) * left * left
      return {
        state,
        values: { "face.mouthCurve": pulled < 0 ? -eased : eased },
      }
    },
  }
}
