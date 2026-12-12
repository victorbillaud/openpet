import type { Fact } from "./moments.ts"
import { nextRandom, randomInt } from "./random.ts"
import { msToTicks } from "./time.ts"

/**
 * @experimental The reactions selection may play when a moment fires, by
 * clip name, and the chance it stays silent once the pool has played this
 * session.
 */
export interface Pool {
  readonly reactions: readonly string[]
  readonly silence?: number
}

/** @experimental A creature's pools, keyed by the moment that opens each. */
export type Pools = Readonly<Record<string, Pool>>

/** @experimental */
export const selectionDefaults = Object.freeze({
  /** Provisional: Hades replays a bark group after its first hearing with a chance of 0.33 most often (motion-and-feel knowledge). */
  silence: 0.67,
  /** Provisional: Half-Life 2's allies stay silent on 50% of idle-chatter rolls while still and 95% while moving (motion-and-feel knowledge). */
  silenceBounds: Object.freeze([0.5, 0.95] as const),
  /** Provisional: Valve's "just said" facts last a median 20 s in L4D2 (motion-and-feel knowledge). Not per creature yet; when it is, bound it within 10 and 120 s. */
  pauseMs: 20_000,
})

interface PoolState {
  /** The reactions the current bag hasn't played yet. */
  readonly left: readonly string[]
  readonly last: string
}

/** @experimental */
export interface SelectionState {
  readonly seed: number
  /** A pool has an entry once it has played this session. */
  readonly pools: Readonly<Record<string, PoolState>>
}

/**
 * For each moment fired this tick, in name order, plays one reaction from its
 * pool or none. A pool plays nothing while a reaction's pause is live, or
 * when none of the reactions it could draw is `eligible`, and then nothing
 * advances. Unless the user is away it plays on its first firing, and after
 * that stays silent at its chance. It plays every reaction once before
 * repeating, and a new bag never starts with the last one played. A play
 * writes the pause to memory, so at most one reaction plays per tick, and
 * returns it as `pick`, for the engine to play. `restarted` means a
 * session.start this tick: every pool starts over.
 */
export function stepSelection(
  selection: SelectionState,
  memory: readonly Fact[],
  pools: Pools,
  fired: readonly string[],
  restarted: boolean,
  away: boolean,
  eligible: (reaction: string) => boolean,
  now: number,
  tickHz: number,
  work: { count: number }
): { selection: SelectionState; memory: readonly Fact[]; pick?: string } {
  let { seed } = selection
  let played = restarted ? {} : selection.pools
  let facts = memory
  let picked: string | undefined
  work.count += fired.length
  for (const name of [...fired].sort()) {
    work.count++
    if (!Object.hasOwn(pools, name)) continue
    work.count += facts.length
    if (facts.some(({ key }) => key.kind === "reaction")) continue
    const { reactions, silence: chance = selectionDefaults.silence } =
      pools[name]!
    const silence = away ? selectionDefaults.silenceBounds[1] : chance
    const bag = Object.hasOwn(played, name) ? played[name] : undefined
    const fresh = !bag?.left.length
    const drawable = fresh
      ? reactions.filter(
          (reaction) => reactions.length === 1 || reaction !== bag?.last
        )
      : bag.left
    work.count += reactions.length * 2
    const candidates = drawable.filter(eligible)
    if (candidates.length === 0) continue
    if (bag || away) {
      const roll = nextRandom(seed)
      seed = roll.seed
      if (roll.value < silence) continue
    }
    const draw = randomInt(seed, 0, candidates.length - 1)
    seed = draw.seed
    const pick = candidates[draw.value]!
    played = {
      ...played,
      [name]: {
        left: (fresh ? reactions : bag.left).filter((r) => r !== pick),
        last: pick,
      },
    }
    const { cause } =
      facts.find(({ key }) => key.kind === "moment" && key.name === name) ?? {}
    facts = [
      ...facts,
      {
        key: { kind: "reaction", name: pick },
        ...(cause === undefined ? {} : { cause }),
        until: now + msToTicks(selectionDefaults.pauseMs, tickHz),
      },
    ]
    picked = pick
  }
  return {
    selection: { seed, pools: played },
    memory: facts,
    ...(picked === undefined ? {} : { pick: picked }),
  }
}
