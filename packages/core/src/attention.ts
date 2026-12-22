import type { ShownText } from "./babble.ts"
import { nextRandom, randomInt } from "./random.ts"
import { msToTicks } from "./time.ts"
import type { Tracked, WorkState } from "./work.ts"

/** @experimental What the creature can look at, the words of a look intent. */
export const lookTargets = Object.freeze({
  user: true,
  work: true,
  away: true,
} as const)

/** @experimental One of the look targets. */
export type AttentionTarget = keyof typeof lookTargets

export function isAttentionTarget(word: string): word is AttentionTarget {
  return Object.hasOwn(lookTargets, word)
}

/** @experimental The mind asks for one look at a target. It carries no timing. */
export interface LookIntent {
  readonly verb: "look"
  readonly target: AttentionTarget
}

/**
 * @experimental Where the creature looks, in the units of `face.gazeX` and
 * `face.gazeY`: 0, 0 is straight ahead, +x the viewer's right, +y up.
 */
export interface Attention {
  readonly target: AttentionTarget
  readonly x: number
  readonly y: number
}

/** @experimental */
export const attentionDefaults = Object.freeze({
  /** Provisional: Vector loses a face after 15 s without eye contact (game data, motion-and-feel knowledge). */
  noContactTimeoutMs: 15_000,
  /** Provisional: Half-Life 2 actors look at a target for 1 to 4 s (game data, motion-and-feel knowledge). */
  minGazeHoldMs: 1000,
  /** Provisional: Half-Life 2, as `minGazeHoldMs`. */
  maxGazeHoldMs: 4000,
  /**
   * Provisional: people look away for 1.14 s while listening and 1.96 s while
   * speaking (Andrist et al., verified, motion-and-feel knowledge). Using the
   * two as bounds is an interpretation. So is applying them to breaks from
   * the work: Andrist measured looks away from a person. His cadence, a look
   * away every 4.75 s speaking and 7.21 s listening, is not used.
   */
  minBreakMs: 1140,
  /** Provisional: Andrist et al., as `minBreakMs`. */
  maxBreakMs: 1960,
  /**
   * Provisional: how long a look at the user lasts while an approval waits.
   * A listener looks away every 7.21 s and a speaker every 4.75 s (Andrist et
   * al., verified, motion-and-feel knowledge). Looks from 3 s, with a break,
   * look away about 12 times a minute, inside that range. A listener's rate
   * would need looks longer than `maxGazeHoldMs`, which ends this range too,
   * since the stare check bounds every look by it. The 3 s has no source of
   * its own.
   */
  approvalLookMs: Object.freeze([3000, 4000] as const),
  /** Provisional: no source. Straight ahead. */
  user: Object.freeze({ x: 0, y: 0 }),
  /** Provisional: no source. Below and to one side, the side drawn once for the creature's life. */
  work: Object.freeze({ x: 0.5, y: -0.5 }),
  /** Provisional: no source. On either side, the side and the spot drawn for each look. `x` bounds the distance from the middle. */
  away: Object.freeze({
    x: Object.freeze([0.5, 0.9] as const),
    y: Object.freeze([-0.2, 0.3] as const),
  }),
  /** Provisional: no source. A new away spot lands at least this far from the last spot, so two looks never read as one hold. */
  minShift: 0.2,
})

/** Approval, intent, speaking, open turn, owed look, idle. */
const priority = [1, 2, 6, 3, 4, 5] as const
type Rule = (typeof priority)[number]
const focus: Partial<Record<Rule, AttentionTarget>> = {
  1: "user",
  6: "user",
  3: "work",
}

interface Look extends Attention {
  /** On the lived clock. */
  readonly since: number
  /** On the lived clock. The look ends on its own at this tick. */
  readonly until: number
  readonly rule: Rule
}

/** @experimental */
export interface AttentionState {
  readonly seed: number
  readonly workSide: -1 | 1
  readonly look: Look
  readonly speaking: boolean
  /** Ticks of looking at the user left before a user intent needs another connection. */
  readonly engagement: number
  /**
   * The look behaviors were handed on the last step. A wake tick hands them
   * this one again, since no frame showed a look that started just before the
   * gap.
   */
  readonly given: Attention
  /** A declared look intent whose look hasn't started. */
  readonly asked?: AttentionTarget
  /** A turn or text ended and its look at the user is still due. */
  readonly owed?: true
}

/** Draws three values. */
function awaySpot(
  seed: number,
  from: { readonly x: number; readonly y: number }
) {
  const [nearest, farthest] = attentionDefaults.away.x
  const [lowest, highest] = attentionDefaults.away.y
  const side = nextRandom(seed)
  const across = nextRandom(side.seed)
  const up = nextRandom(across.seed)
  const x =
    (side.value < 0.5 ? -1 : 1) *
    (nearest + (farthest - nearest) * across.value)
  const y = lowest + (highest - lowest) * up.value
  const dx = x - from.x
  const dy = y - from.y
  const { minShift } = attentionDefaults
  if (dx * dx + dy * dy >= minShift * minShift) return { seed: up.seed, x, y }
  // Too close: only a spot away on the same side gets here. Move minShift
  // from it along x, the way the draw lay, or the other way at a bound.
  const sign = from.x < 0 ? -1 : 1
  const outward = sign * from.x + minShift
  const inward = sign * from.x - minShift
  const out = sign * x > sign * from.x ? outward <= farthest : inward < nearest
  return { seed: up.seed, x: sign * (out ? outward : inward), y }
}

/** Draws one value for the length, and three more for a spot away. */
function startLook(
  seed: number,
  rule: Rule,
  target: AttentionTarget,
  lengthMs: readonly [number, number],
  from: Attention,
  workSide: -1 | 1,
  now: number,
  tickHz: number
): { seed: number; look: Look } {
  const length = randomInt(
    seed,
    msToTicks(lengthMs[0], tickHz),
    msToTicks(lengthMs[1], tickHz)
  )
  const place =
    target === "away"
      ? awaySpot(length.seed, from)
      : target === "work"
        ? {
            seed: length.seed,
            x: workSide * attentionDefaults.work.x,
            y: attentionDefaults.work.y,
          }
        : { seed: length.seed, ...attentionDefaults.user }
  return {
    seed: place.seed,
    look: {
      target,
      x: place.x,
      y: place.y,
      since: now,
      until: now + length.value,
      rule,
    },
  }
}

const holdMs = [
  attentionDefaults.minGazeHoldMs,
  attentionDefaults.maxGazeHoldMs,
] as const
const breakMs = [
  attentionDefaults.minBreakMs,
  attentionDefaults.maxBreakMs,
] as const

/** Draws the work side, then a first look away. */
export function initialAttention(seed: number, tickHz: number): AttentionState {
  const side = nextRandom(seed)
  const workSide = side.value < 0.5 ? -1 : 1
  const first = startLook(
    side.seed,
    5,
    "away",
    holdMs,
    { target: "user", ...attentionDefaults.user },
    workSide,
    0,
    tickHz
  )
  return {
    seed: first.seed,
    workSide,
    look: first.look,
    speaking: false,
    engagement: msToTicks(attentionDefaults.noContactTimeoutMs, tickHz),
    given: { target: first.look.target, x: first.look.x, y: first.look.y },
  }
}

export function stepAttention(
  attention: AttentionState,
  open: WorkState,
  tracked: readonly Tracked[],
  looks: readonly LookIntent[],
  declared: readonly AttentionTarget[],
  tick: {
    readonly wake: boolean
    readonly interrupted: boolean
    readonly away: boolean
    readonly wasAway: boolean
    readonly entered: boolean
    readonly shown: readonly ShownText[]
  },
  now: number,
  tickHz: number,
  work: { count: number }
): AttentionState {
  const { turns, approvals } = open
  const { wake, away } = tick
  let speaking = !tick.interrupted && attention.speaking
  let connected = tick.entered || tick.interrupted
  let owed = wake && !tick.wasAway ? undefined : attention.owed
  let asked = wake || tick.interrupted ? undefined : attention.asked
  for (const { event, start, duplicate, open } of tracked) {
    work.count++
    switch (event.type) {
      case "turn.started":
        if (!duplicate && event.agent === undefined) connected = true
        break
      case "session.start":
        speaking = false
        owed = undefined
        asked = undefined
        break
      case "turn.ended":
      case "turn.failed":
      case "turn.cancelled":
        if (start && open.turns.length === 0 && !wake) owed = true
        break
      case "approval.requested":
        asked = undefined
        break
    }
  }

  for (const { units, ended } of tick.shown) {
    work.count++
    if (units > 0) speaking = true
    if (ended && speaking) {
      if (!wake) owed = true
      speaking = false
    }
  }

  const engagement = connected
    ? msToTicks(attentionDefaults.noContactTimeoutMs, tickHz)
    : attention.engagement
  const { look } = attention
  for (const { target } of looks) {
    work.count++
    if (approvals.length > 0 || !declared.includes(target)) continue
    const repeats = target === look.target || target === focus[look.rule]
    asked = repeats ? undefined : target
  }

  const blocked = away || engagement === 0
  if (asked === "user" && blocked) asked = undefined

  const applies: Record<Rule, boolean> = {
    1: approvals.length > 0 && !away,
    2: asked !== undefined,
    6: speaking && !away,
    3: turns.length > 0,
    4: owed === true && !away,
    5: true,
  }
  const rules = priority.filter((rule) => applies[rule])
  const expired =
    look.rule === 2
      ? look.target === "user" && blocked
      : look.rule === 4
        ? away
        : !applies[look.rule]
  const held =
    now - look.since >= msToTicks(attentionDefaults.minGazeHoldMs, tickHz)
  const ends =
    now >= look.until ||
    (held &&
      (asked !== undefined ||
        priority.indexOf(rules[0]!) < priority.indexOf(look.rule) ||
        expired))
  const result = ({
    seed,
    look,
  }: Pick<AttentionState, "seed" | "look">): AttentionState => ({
    seed,
    look,
    speaking,
    engagement:
      look.target === "user" && !speaking && approvals.length === 0
        ? Math.max(0, engagement - 1)
        : engagement,
    workSide: attention.workSide,
    given: attention.given,
    ...(asked ? { asked } : {}),
    ...(owed ? { owed } : {}),
  })
  if (!ends) return result(attention)

  let next: [Rule, AttentionTarget, readonly [number, number]] = [
    5,
    "away",
    holdMs,
  ]
  const from = wake ? attention.given : look
  const atUser = look.target === "user" && (!wake || now < look.until)
  for (const rule of rules) {
    if (rule === 2) {
      if (rules[1] === 4 && atUser) owed = undefined
      next = [rule, asked!, holdMs]
      asked = undefined
      break
    }
    if (rule === 4) {
      owed = undefined
      if (!atUser) {
        next = [rule, "user", holdMs]
        break
      }
    } else if (rule !== 5) {
      const target = focus[rule]!
      next =
        from.target === target
          ? [rule, "away", breakMs]
          : [
              rule,
              target,
              rule === 1 ? attentionDefaults.approvalLookMs : holdMs,
            ]
      break
    }
  }
  return result(
    startLook(attention.seed, ...next, from, attention.workSide, now, tickHz)
  )
}
