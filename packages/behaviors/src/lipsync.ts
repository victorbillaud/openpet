import {
  faceProfile,
  msToTicks,
  type Babble,
  type Behavior,
} from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** @experimental */
export interface LipsyncOptions {
  readonly openMs: number
  readonly passingPeak: number
  readonly endingPeak: number
  readonly emphasizedPeak: number
  readonly parted: number
  readonly energyGain: number
}

/**
 * @experimental Provisional, no source for any value. The mouth opens in 40
 * to 60 ms and peaks between 0.35 and 0.55 before energy scales it. `parted`
 * is the floor it holds through an utterance.
 */
export const lipsyncDefaults: LipsyncOptions = {
  openMs: 50,
  passingPeak: 0.35,
  endingPeak: 0.45,
  emphasizedPeak: 0.55,
  parted: 0.04,
  energyGain: 1,
}

/**
 * @experimental The mouth of babble: `face.mouthOpenness` opens with each
 * syllable babble planned, from its first tick, and closes back to `parted`
 * on its last. Between syllables of an utterance it stays parted, never at
 * rest, so a yawn's claim waits for the utterance to end. The peak follows the
 * syllable's role, scaled by `1 + energyGain × energy` within 0.5 and 1.5.
 */
export function lipsync(options: Partial<LipsyncOptions> = {}): Behavior<null> {
  const {
    openMs,
    passingPeak,
    endingPeak,
    emphasizedPeak,
    parted,
    energyGain,
  } = { ...lipsyncDefaults, ...options }
  const peaks: Readonly<Record<Babble["syllables"][number]["role"], number>> = {
    passing: passingPeak,
    ending: endingPeak,
    emphasized: emphasizedPeak,
  }
  if (!(Number.isFinite(openMs) && openMs > 0)) {
    throw new RangeError("Lipsync needs a finite openMs > 0.")
  }
  if (!Number.isFinite(energyGain)) {
    throw new RangeError("Lipsync needs a finite energyGain.")
  }
  if (!(parted > 0)) {
    throw new RangeError("Lipsync needs parted > 0.")
  }
  if (!Object.values(peaks).every((peak) => peak * 0.5 > parted && peak <= 1)) {
    throw new RangeError(
      "Lipsync needs every peak at most 1, and above parted at half its size."
    )
  }

  return {
    name: "lipsync",
    channels: {
      "face.mouthOpenness": faceProfile.channels["face.mouthOpenness"],
    },
    init: () => null,
    step(state, { tickHz, affect, babble }) {
      if (!babble.speaking && babble.syllables.length === 0) {
        return { state, values: { "face.mouthOpenness": 0 } }
      }
      const scale = Math.min(1.5, Math.max(0.5, 1 + energyGain * affect.energy))
      let mouth = parted
      for (const { startsIn, ticks, role } of babble.syllables) {
        const k = -startsIn
        if (k < 0 || k >= ticks) continue
        const open = Math.max(1, Math.min(msToTicks(openMs, tickHz), ticks - 1))
        const swing =
          k < open
            ? smoothstep((k + 1) / open)
            : 1 - smoothstep((k - open + 1) / (ticks - open))
        mouth = parted + (peaks[role] * scale - parted) * swing
      }
      return { state, values: { "face.mouthOpenness": mouth } }
    },
  }
}
