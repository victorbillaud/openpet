import {
  faceProfile,
  msToTicks,
  type Affect,
  type Behavior,
} from "@openpet/core"
import { smoothstep } from "./ease.ts"

/** Eased moves from 0, each to `to` over `ms`. The last returns to 0. */
type Track = readonly (readonly [ms: number, to: number])[]

/**
 * How a reaction moves each face channel at size 1. `eyes` is how far the
 * lids close, so 0 is open.
 */
interface Tracks {
  readonly breath?: Track
  readonly eyes?: Track
  readonly mouthCurve?: Track
  readonly mouthOpenness?: Track
}

type ReactionState = { readonly tick: number; readonly size: number } | null

/** Provisional, no source: at any size, a reaction never takes the eyes below this, so it never reads as a blink. */
const eyeFloor = 0.25

function at(track: Track, tick: number, tickHz: number): number {
  let from = 0
  let start = 0
  for (const [ms, to] of track) {
    const length = msToTicks(ms, tickHz)
    if (tick < start + length) {
      return from + (to - from) * smoothstep((tick - start + 1) / length)
    }
    start += length
    from = to
  }
  return from
}

const channelOf = {
  breath: "face.breath",
  eyes: "face.eyeOpenness",
  mouthCurve: "face.mouthCurve",
  mouthOpenness: "face.mouthOpenness",
} as const

/**
 * An overlay that rests until selection cues it, plays its tracks from the
 * cue tick, scaled by the cue's size, then rests again. A cue that arrives
 * while it plays is ignored.
 */
export function reaction(
  name: string,
  toward: Affect,
  tracks: Tracks
): Behavior<ReactionState> {
  const used = (Object.keys(tracks) as (keyof Tracks)[]).sort()
  const eyePeak = Math.max(0, ...(tracks.eyes ?? []).map(([, to]) => to))
  const valuesAt = (tick: number, size: number, tickHz: number) =>
    Object.fromEntries(
      used.map((part) => {
        if (part === "eyes") {
          const scale = Math.min(size, (1 - eyeFloor) / eyePeak)
          return [channelOf.eyes, 1 - scale * at(tracks.eyes!, tick, tickHz)]
        }
        return [channelOf[part], size * at(tracks[part]!, tick, tickHz)]
      })
    )
  const rest = Object.fromEntries(
    used.map((part) => [channelOf[part], part === "eyes" ? 1 : 0])
  )
  const lengthOf = (tickHz: number) =>
    Math.max(
      ...used.map((part) =>
        tracks[part]!.reduce((sum, [ms]) => sum + msToTicks(ms, tickHz), 0)
      )
    )
  return {
    name,
    channels: Object.fromEntries(
      used.map((part) => [
        channelOf[part],
        faceProfile.channels[channelOf[part]],
      ])
    ),
    reaction: { toward },
    init: () => null,
    step(state, { tickHz, cue }) {
      const playing = state ?? (cue ? { tick: 0, size: cue.size } : null)
      if (!playing) return { state: null, values: rest }
      return {
        state:
          playing.tick + 1 < lengthOf(tickHz)
            ? { ...playing, tick: playing.tick + 1 }
            : null,
        values: valuesAt(playing.tick, playing.size, tickHz),
      }
    },
  }
}
