import type { Affect } from "./affect.ts"
import { feelLevels } from "./feel.ts"
import type { Fact } from "./moments.ts"
import { nextRandom, randomInt } from "./random.ts"
import { msToTicks } from "./time.ts"

/**
 * @experimental The reactions selection may play when a moment fires, by
 * behavior name, and the chance it stays silent once the pool has played
 * this session.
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
  /** Picked this tick, cued on the next. */
  readonly cue?: { readonly reaction: string; readonly size: number }
}

const clamp = (value: number, limit: number) =>
  Math.min(limit, Math.max(-limit, value))

/** From 0.5 to 1.5: how far the feel pulls along `toward`, against "strongly". */
function sizeOf(felt: Affect, toward: Affect): number {
  const length = Math.sqrt(
    toward.pleasantness * toward.pleasantness + toward.energy * toward.energy
  )
  const pull =
    (felt.pleasantness * toward.pleasantness + felt.energy * toward.energy) /
    length
  return 1 + 0.5 * clamp(pull / feelLevels.strongly, 1)
}

/**
 * For each moment fired this tick, in name order, plays one reaction from its
 * pool or none. A pool plays nothing while a reaction's pause is live, or
 * when none of the reactions it could draw is `eligible`, and then nothing
 * advances. Otherwise it plays on its first firing in a session, and after
 * that stays silent at its chance. It plays every reaction once before
 * repeating, and a new bag never starts with the last one played. A play
 * writes the pause to memory, so at most one reaction plays per tick.
 * `restarted` means a session.start this tick: every pool starts over.
 */
export function stepSelection(
  selection: SelectionState,
  memory: readonly Fact[],
  pools: Pools,
  fired: readonly string[],
  restarted: boolean,
  eligible: (reaction: string) => Affect | undefined,
  felt: Affect,
  now: number,
  tickHz: number,
  work: { count: number }
): { selection: SelectionState; memory: readonly Fact[] } {
  let { seed } = selection
  let played = restarted ? {} : selection.pools
  let facts = memory
  let cue: SelectionState["cue"]
  work.count += fired.length
  for (const name of [...fired].sort()) {
    work.count++
    if (!Object.hasOwn(pools, name)) continue
    work.count += facts.length
    if (facts.some(({ key }) => key.kind === "reaction")) continue
    const { reactions, silence = selectionDefaults.silence } = pools[name]!
    const bag = Object.hasOwn(played, name) ? played[name] : undefined
    const fresh = !bag?.left.length
    const drawable = fresh
      ? reactions.filter(
          (reaction) => reactions.length === 1 || reaction !== bag?.last
        )
      : bag.left
    work.count += reactions.length * 2
    const candidates = drawable.filter(
      (reaction) => eligible(reaction) !== undefined
    )
    if (candidates.length === 0) continue
    if (bag) {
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
    cue = { reaction: pick, size: sizeOf(felt, eligible(pick)!) }
  }
  return {
    selection: { seed, pools: played, ...(cue ? { cue } : {}) },
    memory: facts,
  }
}
