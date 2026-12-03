import type { LifecycleEvent } from "./events.ts"
import { msToTicks } from "./time.ts"

/** @experimental A point in the affect's two dimensions. 0 is neutral. */
export interface Affect {
  readonly pleasantness: number
  readonly energy: number
}

/** @experimental The creature's fixed parameters. They never change at run time. */
export interface Character {
  readonly baseline: Affect
  /** Scales every appraisal impulse. */
  readonly expressiveness: number
}

type EventType = LifecycleEvent["type"]
type IdEventType = Extract<LifecycleEvent, { readonly id: string }>["type"]

interface Appraise {
  readonly pleasantness?: number
  readonly energy?: number
  /** A repeat of the same type within this time counts for less. */
  readonly recoveryMs?: number
}

interface HeldAppraise extends Appraise {
  readonly holdsUntil?: readonly IdEventType[]
  /** How long a hold lasts at most when no end event arrives. */
  readonly holdCapMs?: number
}

/**
 * @experimental How each lifecycle event type moves the affect. A type with no
 * entry does nothing. An event with an id may hold its impulse until an end
 * event of a type in `holdsUntil` with the same id arrives.
 */
export type Appraisal = {
  readonly [T in EventType]?: T extends IdEventType ? HeldAppraise : Appraise
}

interface Impulse {
  readonly pleasantness: number
  readonly energy: number
  /** On the lived clock. */
  readonly bornAt: number
  /** On the lived clock. */
  readonly fallsFrom: number
  readonly hold?: {
    readonly id: string
    readonly until: readonly IdEventType[]
  }
}

/** @experimental */
export interface AffectState {
  /**
   * The engine's time for anything that ages, in ticks. Unlike the frame's
   * tick, it counts the ticks the runtime skipped.
   */
  readonly lived: number
  readonly mood: Affect
  /** What the last frame showed, which the rate cap moves from. */
  readonly shown: Affect
  readonly impulses: readonly Impulse[]
  /** When each appraised event type last arrived, on the lived clock. */
  readonly lastSeen: Readonly<Partial<Record<EventType, number>>>
}

export const affectDefaults = Object.freeze({
  /** Provisional: perception-bound; reactions must land within frames (PF.Magic, motion-and-feel knowledge). */
  attackMs: 250,
  /** Provisional: Vector's default curve holds 10 s, ÷ 10 for agent speed (agent-integration rates). */
  holdMs: 1000,
  /** Provisional: Vector's default curve reaches zero at 150 s, ÷ 10. */
  zeroAtMs: 15_000,
  /** Provisional: Vector's repetition penalty is full again by 10 s, ÷ 10. */
  recoveryMs: 1000,
  /** Provisional: ALMA's mood takes about 10 min to change. This rate crosses the whole range in 5 min at worst. */
  moodPerMinute: 0.2,
  /** Provisional: a guard so affect never jumps. A full swing takes 2 s. */
  shownPerSecond: 1,
  /** Provisional: the reaction clock's upper end, about 2 min, and agents pause over 2 min 3.1 times per busy hour (agent-integration rates). */
  holdCapMs: 120_000,
})

export const neutralCharacter: Character = Object.freeze({
  baseline: Object.freeze({ pleasantness: 0, energy: 0 }),
  expressiveness: 1,
})

const neutral: Affect = Object.freeze({ pleasantness: 0, energy: 0 })

const both = (value: (dimension: keyof Affect) => number): Affect => ({
  pleasantness: value("pleasantness"),
  energy: value("energy"),
})

const clamp = (value: number, limit: number) =>
  Math.min(limit, Math.max(-limit, value))

/** Falls from 1 to 0 as `u` goes from 0 to 1, flat at both ends. */
const fall = (u: number) => 1 - u * u * (3 - 2 * u)

/**
 * The reaction sums every live impulse. The mood follows only the impulses
 * that aren't held, so a long wait doesn't become a mood that outlasts it.
 */
function reactionAt(
  impulses: readonly Impulse[],
  now: number,
  clocks: { attackTicks: number; fallTicks: number },
  work: { count: number }
): { live: Impulse[]; reaction: Affect; followed: Affect } {
  const { attackTicks, fallTicks } = clocks
  const live: Impulse[] = []
  const reaction = { pleasantness: 0, energy: 0 }
  const followed = { pleasantness: 0, energy: 0 }
  for (const impulse of impulses) {
    work.count++
    const u = (now - impulse.fallsFrom) / fallTicks
    if (u >= 1) continue
    live.push(impulse)
    const a = (now - impulse.bornAt) / attackTicks
    const left = (u <= 0 ? 1 : fall(u)) * (a >= 1 ? 1 : 1 - fall(a))
    reaction.pleasantness += impulse.pleasantness * left
    reaction.energy += impulse.energy * left
    if (impulse.hold && u < 0) continue
    followed.pleasantness += impulse.pleasantness * left
    followed.energy += impulse.energy * left
  }
  return { live, reaction, followed }
}

function moveMood(
  mood: Affect,
  reaction: Affect,
  step: number,
  work: { count: number }
): Affect {
  return both((d) => {
    work.count++
    return mood[d] + clamp(clamp(reaction[d], 1) - mood[d], step)
  })
}

const size = (value: number) => (value < 0 ? -value : value)

/**
 * A mood and a reaction of the same sign show whichever is further from 0, so
 * a lasting cause never grows past its own size. Opposite signs sum.
 */
function combine(mood: number, reaction: number): number {
  const sameSign = (mood >= 0 && reaction >= 0) || (mood <= 0 && reaction <= 0)
  if (!sameSign) return mood + reaction
  return size(reaction) >= size(mood) ? reaction : mood
}

export function initialAffect(character: Character): AffectState {
  return {
    lived: 0,
    mood: neutral,
    shown: both((d) => clamp(character.baseline[d], 1)),
    impulses: [],
    lastSeen: {},
  }
}

/**
 * Ages every clock by the ticks skipped before this one in closed form, moving
 * the mood toward the aged reaction by the whole gap's rate, then applies the
 * events in order, takes one tick of mood, and moves the shown affect toward
 * the baseline plus the combined mood and reaction at a capped rate per frame.
 */
export function stepAffect(
  affect: AffectState,
  character: Character,
  appraisal: Appraisal,
  input: {
    readonly events: readonly LifecycleEvent[]
    readonly skippedTicks: number
  },
  tickHz: number,
  work: { count: number }
): AffectState {
  const now = affect.lived + input.skippedTicks
  const clocks = {
    attackTicks: Math.max(1, msToTicks(affectDefaults.attackMs, tickHz)),
    fallTicks:
      msToTicks(affectDefaults.zeroAtMs, tickHz) -
      msToTicks(affectDefaults.holdMs, tickHz),
  }
  const moodPerTick = affectDefaults.moodPerMinute / (60 * tickHz)
  let { mood, impulses, lastSeen } = affect
  if (input.skippedTicks > 0) {
    const aged = reactionAt(impulses, now, clocks, work).followed
    mood = moveMood(mood, aged, moodPerTick * input.skippedTicks, work)
  }

  for (const event of input.events) {
    work.count++
    if (event.type === "session.start") {
      mood = neutral
      impulses = []
      lastSeen = {}
    }
    if ("id" in event) {
      impulses = impulses.map((impulse) => {
        work.count++
        const { hold } = impulse
        if (!hold || hold.id !== event.id || !hold.until.includes(event.type)) {
          return impulse
        }
        return {
          pleasantness: impulse.pleasantness,
          energy: impulse.energy,
          bornAt: impulse.bornAt,
          fallsFrom: Math.min(impulse.fallsFrom, now),
        }
      })
    }
    const entry: HeldAppraise | undefined = Object.hasOwn(appraisal, event.type)
      ? appraisal[event.type]
      : undefined
    if (!entry) continue
    const last = lastSeen[event.type]
    lastSeen = { ...lastSeen, [event.type]: now }
    const recovery = msToTicks(
      entry.recoveryMs ?? affectDefaults.recoveryMs,
      tickHz
    )
    const scale = last === undefined ? 1 : Math.min(1, (now - last) / recovery)
    if (scale === 0) continue
    const strength = scale * character.expressiveness
    const hold =
      "id" in event && entry.holdsUntil?.length
        ? { id: event.id, until: entry.holdsUntil }
        : undefined
    const holdMs = hold
      ? (entry.holdCapMs ?? affectDefaults.holdCapMs)
      : affectDefaults.holdMs
    impulses = [
      ...impulses,
      {
        pleasantness: (entry.pleasantness ?? 0) * strength,
        energy: (entry.energy ?? 0) * strength,
        bornAt: now,
        fallsFrom: now + msToTicks(holdMs, tickHz),
        ...(hold ? { hold } : {}),
      },
    ]
  }

  const { live, reaction, followed } = reactionAt(impulses, now, clocks, work)
  const shownStep = affectDefaults.shownPerSecond / tickHz
  const nextMood = moveMood(mood, followed, moodPerTick, work)
  return {
    lived: now + 1,
    mood: nextMood,
    shown: both((d) => {
      work.count++
      const target = clamp(
        character.baseline[d] + combine(nextMood[d], clamp(reaction[d], 1)),
        1
      )
      return affect.shown[d] + clamp(target - affect.shown[d], shownStep)
    }),
    impulses: live,
    lastSeen,
  }
}
