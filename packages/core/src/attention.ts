import { holdCapMsOf, type Appraisal } from "./affect.ts"
import type { LifecycleEvent } from "./events.ts"
import { nextRandom, randomInt } from "./random.ts"
import { msToTicks } from "./time.ts"

/** @experimental What the creature can look at. */
export type AttentionTarget = "user" | "work" | "away"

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
  /** Provisional: Half-Life 2 actors look at a target for 1 to 4 s (game data, motion-and-feel knowledge). */
  minGazeHoldMs: 1000,
  /** Provisional: Half-Life 2, as `minGazeHoldMs`. */
  maxGazeHoldMs: 4000,
  /** Provisional: people look away for 1.14 s while listening and 1.96 s while speaking (Andrist et al., verified, motion-and-feel knowledge). Using the two as bounds is an interpretation. */
  minBreakMs: 1140,
  /** Provisional: Andrist et al., as `minBreakMs`. */
  maxBreakMs: 1960,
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

/** Lower numbers win. 1: an approval, 3: a turn, 4: a turn just ended, 5: idle. */
type Rule = 1 | 3 | 4 | 5

interface Look extends Attention {
  /** On the lived clock. */
  readonly since: number
  /** On the lived clock. The look ends on its own at this tick. */
  readonly until: number
  readonly rule: Rule
}

/** An open turn or a pending approval, counted until its cap. */
interface Open {
  readonly id: string
  /** On the lived clock. */
  readonly until: number
}

/** @experimental */
export interface AttentionState {
  readonly seed: number
  readonly workSide: -1 | 1
  readonly turns: readonly Open[]
  readonly approvals: readonly Open[]
  readonly look: Look
  /** The last open turn ended, and its look at the user hasn't started. */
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
  return {
    seed: up.seed,
    x: dx * dx + dy * dy < minShift * minShift ? -x : x,
    y,
  }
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
    turns: [],
    approvals: [],
    look: first.look,
  }
}

const targetOf = { 1: "user", 3: "work", 4: "user" } as const

/** `wake`: a skipped gap came before this tick. */
export function stepAttention(
  attention: AttentionState,
  appraisal: Appraisal,
  events: readonly LifecycleEvent[],
  wake: boolean,
  now: number,
  tickHz: number,
  work: { count: number }
): AttentionState {
  const live = (open: readonly Open[]) =>
    open.filter(({ until }) => {
      work.count++
      return until > now
    })
  const opened = (
    open: readonly Open[],
    id: string,
    type: "turn.started" | "approval.requested"
  ) => [
    ...open.filter((entry) => {
      work.count++
      return entry.id !== id
    }),
    { id, until: now + msToTicks(holdCapMsOf(appraisal, type), tickHz) },
  ]
  const closed = (open: readonly Open[], id: string) =>
    open.filter((entry) => {
      work.count++
      return entry.id !== id
    })
  let turns = live(attention.turns)
  let approvals = live(attention.approvals)
  let owed = wake ? undefined : attention.owed
  for (const event of events) {
    work.count++
    switch (event.type) {
      case "session.start":
        turns = []
        approvals = []
        owed = undefined
        break
      case "turn.started":
        turns = opened(turns, event.id, event.type)
        owed = undefined
        break
      case "turn.ended":
        turns = closed(turns, event.id)
        if (turns.length === 0 && !wake) owed = true
        break
      case "approval.requested":
        approvals = opened(approvals, event.id, event.type)
        break
      case "approval.resolved":
        approvals = closed(approvals, event.id)
        break
    }
  }

  const applies = (rule: Rule) =>
    rule === 1
      ? approvals.length > 0
      : rule === 3
        ? turns.length > 0
        : rule === 4
          ? owed === true
          : true
  const picked = ([1, 3, 4, 5] as const).find(applies)!
  const { look } = attention
  const held =
    now - look.since >= msToTicks(attentionDefaults.minGazeHoldMs, tickHz)
  const ends =
    now >= look.until ||
    (held &&
      (picked < look.rule ||
        ((look.rule === 1 || look.rule === 3) && !applies(look.rule))))
  const kept = {
    seed: attention.seed,
    workSide: attention.workSide,
    turns,
    approvals,
  }
  if (!ends) return { ...kept, look, ...(owed ? { owed } : {}) }

  let rule: Rule = picked
  if (rule === 4) {
    owed = undefined
    if (look.target === "user") rule = 5
  }
  const target = rule === 5 ? "away" : targetOf[rule]
  const pause = rule !== 4 && rule !== 5 && look.target === target
  const next = startLook(
    attention.seed,
    rule,
    pause ? "away" : target,
    pause ? breakMs : holdMs,
    look,
    attention.workSide,
    now,
    tickHz
  )
  return {
    ...kept,
    seed: next.seed,
    look: next.look,
    ...(owed ? { owed } : {}),
  }
}
