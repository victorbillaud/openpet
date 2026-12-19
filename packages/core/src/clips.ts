import type { Affect } from "./affect.ts"
import { smoothstep } from "./ease.ts"
import { feelLevels } from "./feel.ts"
import type { Fact } from "./moments.ts"
import { nextRandom } from "./random.ts"
import { selectionDefaults } from "./selection.ts"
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
  /** Provisional, no source: the size a feel gives a play, from strongly against its direction to strongly along it. Narrow enough that the smallest relief still reads apart from a sigh and the largest brighten from a yawn. */
  sizeBounds: Object.freeze([0.75, 1.25] as const),
  /** Provisional, no source: each play scales its size by a factor drawn within these bounds, so no two plays look the same. */
  factorBounds: Object.freeze([0.9, 1.1] as const),
})

/** A clip the engine plays. `tick` counts the ticks of it shown: 0 means cued this tick. */
export interface Play {
  readonly clip: string
  readonly size: number
  /** Scales the size, drawn once per play within `clipDefaults.factorBounds`. */
  readonly factor: number
  readonly tick: number
}

/**
 * The clip the engine plays, if any, and the seeds its factors draw from: a
 * reaction's from `seed`, a `do`'s from `doSeed`, so a `do` never shifts a
 * reaction's factor.
 */
export interface Player {
  readonly seed: number
  readonly doSeed: number
  readonly play?: Play
}

/**
 * @experimental The mind asks to play a clip the creature declares for `do`.
 * It carries no timing.
 */
export interface DoIntent {
  readonly verb: "do"
  readonly clip: string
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

/** How far `affect` reaches along the unit direction of `toward`. */
function pull(affect: Affect, toward: Affect): number {
  const length = Math.sqrt(
    toward.pleasantness * toward.pleasantness + toward.energy * toward.energy
  )
  return (
    (affect.pleasantness * toward.pleasantness +
      affect.energy * toward.energy) /
    length
  )
}

/** Within `clipDefaults.sizeBounds`: how far the feel pulls along `toward`, against "strongly". */
export function sizeOf(felt: Affect, toward: Affect): number {
  const [smallest, largest] = clipDefaults.sizeBounds
  const reach = clamp(pull(felt, toward) / feelLevels.strongly, 1)
  return (smallest + largest + (largest - smallest) * reach) / 2
}

/**
 * Plays the last of one tick's `do`s that passes every drop, each judged
 * against `player` and `memory` as selection left them. A `do` is ignored
 * unless the creature declares its clip, and dropped while a clip plays or is
 * cued, while a reaction's or a `do`'s pause holds, when `free` says a claim
 * holds one of its channels, when the observed affect pulls against its
 * direction by more than the creature's "slightly", or, for a clip toward
 * pleasant, while `failing`: an agent's open turn has a failure with no success
 * since. The one that plays is sized by the live feel, like a reaction,
 * draws its factor from `doSeed`, and writes a pause that holds every later
 * `do`, never selection.
 */
export function stepDo(
  player: Player,
  memory: readonly Fact[],
  dos: readonly DoIntent[],
  declared: readonly string[],
  clips: Clips,
  free: (clip: string) => boolean,
  affect: { readonly observed: Affect; readonly felt: Affect },
  failing: boolean,
  expressiveness: number,
  now: number,
  tickHz: number,
  work: { count: number }
): { readonly player: Player; readonly memory: readonly Fact[] } {
  const least = feelLevels.slightly * expressiveness
  const done = dos
    .filter(({ clip }) => {
      work.count += 1 + memory.length + declared.length
      return (
        declared.includes(clip) &&
        player.play === undefined &&
        !memory.some(
          ({ key }) => key.kind === "reaction" || key.kind === "do"
        ) &&
        free(clip) &&
        pull(affect.observed, clips[clip]!.toward) >= -least &&
        !(failing && clips[clip]!.toward.pleasantness > 0)
      )
    })
    .at(-1)
  if (done === undefined) return { player, memory }
  const { clip } = done
  const drawn = cue(
    player.doSeed,
    clip,
    sizeOf(affect.felt, clips[clip]!.toward)
  )
  return {
    player: { seed: player.seed, doSeed: drawn.seed, play: drawn.play },
    memory: [
      ...memory,
      {
        key: { kind: "do", name: clip },
        until: now + msToTicks(selectionDefaults.pauseMs, tickHz),
      },
    ],
  }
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
  tickHz: number,
  work: { count: number }
): { readonly next?: Play; readonly offsets: Record<string, number> } {
  const channels = Object.entries(clip.keys)
  for (const [, keys] of channels) work.count += 1 + keys.length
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
