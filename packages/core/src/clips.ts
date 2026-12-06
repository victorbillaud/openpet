import type { Affect } from "./affect.ts"
import { smoothstep } from "./ease.ts"
import { feelLevels } from "./feel.ts"
import { nextRandom } from "./random.ts"
import { msToTicks } from "./time.ts"

/**
 * @experimental A key of one channel: at `atMs` from the cue, the channel
 * sits `offset` from its rest, at size 1.
 */
export type ClipKey = readonly [atMs: number, offset: number]

/**
 * @experimental An authored motion, data only. `keys` holds each channel's
 * keys, by the channel's id, in time order. Every channel is at rest at time
 * 0, moves to each key with smoothstep, and its last key returns it to rest.
 * `toward` is the direction on the affect it expresses.
 */
export interface Clip {
  readonly toward: Affect
  readonly keys: Readonly<Record<string, readonly ClipKey[]>>
}

/** @experimental A creature's clips, by name. */
export type Clips = Readonly<Record<string, Clip>>

/** @experimental */
export const clipDefaults = Object.freeze({
  /** Provisional, no source: at any size, a clip never takes the eyes below this, so it never reads as a blink. */
  eyeFloor: 0.25,
  /** Provisional, no source: each play scales its size by a factor drawn within these bounds, so no two plays look the same. */
  factorBounds: Object.freeze([0.85, 1.15] as const),
})

/** A clip the engine plays. `tick` counts the ticks of it shown: 0 means cued this tick. */
export interface Play {
  readonly clip: string
  readonly size: number
  /** Scales the size, drawn once per play within `clipDefaults.factorBounds`. */
  readonly factor: number
  readonly tick: number
}

/** Cues `clip` at `size`, with a factor drawn from `seed`. */
export function cue(
  seed: number,
  clip: string,
  size: number
): { readonly seed: number; readonly play: Play } {
  const [low, high] = clipDefaults.factorBounds
  const draw = nextRandom(seed)
  return {
    seed: draw.seed,
    play: { clip, size, factor: low + (high - low) * draw.value, tick: 0 },
  }
}

const eyes = "face.eyeOpenness"
const gaze = ["face.gazeX", "face.gazeY"]

/** Throws unless `clip` can play. */
export function checkClip(name: string, clip: Clip, tickHz: number): void {
  const channels = Object.entries(clip.keys)
  if (channels.length === 0) {
    throw new Error(`The clip ${name} moves no channel.`)
  }
  for (const [channel, keys] of channels) {
    if (gaze.includes(channel)) {
      throw new Error(
        `The clip ${name} moves ${channel}, but no clip may move the gaze.`
      )
    }
    if (keys.length === 0) {
      throw new Error(`The clip ${name} has no key on ${channel}.`)
    }
    let previous = 0
    for (const [atMs, offset] of keys) {
      if (!Number.isFinite(atMs) || !Number.isFinite(offset)) {
        throw new RangeError(
          `The clip ${name} keys ${channel} at ${atMs} ms to ${offset}. Both must be finite.`
        )
      }
      if (!(atMs > 0)) {
        throw new RangeError(
          `The clip ${name} keys ${channel} at ${atMs} ms. A key comes after the cue.`
        )
      }
      const tick = msToTicks(atMs, tickHz)
      if (tick <= previous) {
        throw new RangeError(
          `The clip ${name} keys ${channel} at ${atMs} ms, on no later tick than the key before.`
        )
      }
      previous = tick
    }
    if (keys.at(-1)![1] !== 0) {
      throw new RangeError(
        `The clip ${name} must end ${channel} at rest, with an offset of 0.`
      )
    }
  }
  const { pleasantness, energy } = clip.toward
  const length = Math.sqrt(pleasantness * pleasantness + energy * energy)
  if (!(length > 0 && Number.isFinite(length))) {
    throw new RangeError(
      `The clip ${name} must express a finite direction, not ${pleasantness}, ${energy}.`
    )
  }
}

const clamp = (value: number, limit: number) =>
  Math.min(limit, Math.max(-limit, value))

/** From 0.5 to 1.5: how far the feel pulls along `toward`, against "strongly". */
export function sizeOf(felt: Affect, toward: Affect): number {
  const length = Math.sqrt(
    toward.pleasantness * toward.pleasantness + toward.energy * toward.energy
  )
  const pull =
    (felt.pleasantness * toward.pleasantness + felt.energy * toward.energy) /
    length
  return 1 + 0.5 * clamp(pull / feelLevels.strongly, 1)
}

function offsetAt(
  keys: readonly ClipKey[],
  tick: number,
  tickHz: number
): number {
  let from = 0
  let start = 0
  for (const [atMs, to] of keys) {
    const end = msToTicks(atMs, tickHz)
    if (tick < end) {
      return from + (to - from) * smoothstep((tick - start + 1) / (end - start))
    }
    start = end
    from = to
  }
  return from
}

/**
 * Shows one tick of `play`: each channel's offset from its rest, at the
 * play's size times its factor, and the play on the next tick, if any is left.
 */
export function stepPlay(
  play: Play,
  clip: Clip,
  tickHz: number
): { readonly next?: Play; readonly offsets: Record<string, number> } {
  const channels = Object.entries(clip.keys)
  const length = Math.max(
    ...channels.map(([, keys]) => msToTicks(keys.at(-1)![0], tickHz))
  )
  const sized = play.size * play.factor
  const offsets = Object.fromEntries(
    channels.map(([channel, keys]) => {
      const eyePeak = Math.max(0, ...keys.map(([, offset]) => -offset))
      const scale =
        channel === eyes
          ? Math.min(sized, (1 - clipDefaults.eyeFloor) / eyePeak)
          : sized
      return [channel, scale * offsetAt(keys, play.tick, tickHz)]
    })
  )
  return play.tick + 1 < length
    ? { next: { ...play, tick: play.tick + 1 }, offsets }
    : { offsets }
}
