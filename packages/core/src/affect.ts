import type { LifecycleEvent } from "./events.ts"
import { emotions, feelLevels, type Emotion, type FeelIntent } from "./feel.ts"
import type { Fact } from "./moments.ts"
import { msToTicks } from "./time.ts"
import type { Open, Tracked } from "./work.ts"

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
  /**
   * The end events that end the hold. Each also names a kind of work, a turn,
   * a tool or an approval: when such work with the hold's agent and id closes,
   * the hold ends, whichever end closed it. So a hold that lists only
   * `approval.granted` also ends on a denial. An end that closes no open work
   * ends only a hold that lists it.
   */
  readonly holdsUntil?: readonly IdEventType[]
  /** How long a hold lasts at most when no end event arrives. */
  readonly holdCapMs?: number
}

/**
 * @experimental How each lifecycle event type moves the affect. A type with no
 * entry does nothing. An event with an id may hold its impulse until the work
 * `holdsUntil` names closes.
 */
export type Appraisal = {
  readonly [T in EventType]?: T extends IdEventType ? HeldAppraise : Appraise
}

interface Impulse {
  readonly pleasantness: number
  readonly energy: number
  readonly cause: {
    readonly type: EventType
    readonly agent?: string
    readonly id?: string
  }
  /** On the lived clock. */
  readonly bornAt: number
  /** On the lived clock. */
  readonly fallsFrom: number
  /** On the lived clock. From here it falls to zero over `releaseMs`. */
  readonly releasedAt?: number
  readonly hold?: {
    readonly agent?: string
    readonly id: string
    readonly until: readonly IdEventType[]
    /**
     * Set on a turn's hold once a pending approval of its agent passes its
     * cap: the impulse falls from that cap, stays once fallen, and holds
     * again when the last such approval ends.
     */
    readonly calmed?: true
  }
}

interface Feeling {
  readonly pleasantness: number
  readonly energy: number
  /** On the lived clock. */
  readonly bornAt: number
  /** On the lived clock. */
  readonly fallsFrom: number
}

/** @experimental */
export interface AffectState {
  readonly mood: Affect
  /** What the last frame showed, which the rate cap moves from. */
  readonly shown: Affect
  readonly impulses: readonly Impulse[]
  /** What feel intents asked for. Unlike impulses, they never feed the mood. */
  readonly feelings: readonly Feeling[]
  /** When each appraised event type last arrived, on the lived clock. */
  readonly lastSeen: Readonly<Partial<Record<EventType, number>>>
}

export const affectDefaults = Object.freeze({
  /** Provisional: perception-bound; an impulse must land within frames (PF.Magic, motion-and-feel knowledge). */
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
  /** Provisional: the upper end of the impulses' clock, about 2 min, and agents pause over 2 min 3.1 times per busy hour (agent-integration rates). */
  holdCapMs: 120_000,
  /** Provisional: Live2D's default fade is 1 s for any size of change, perception-bound (motion-and-feel knowledge). */
  releaseMs: 1000,
  /** Provisional: no source. The strongest part of the observed affect against a feel, if at least feelLevels.slightly times expressiveness, keeps at least this share of its own size. */
  observedKeeps: 0.5,
  /** Provisional, from the slice 8a grill (decision 8): a flood cap. The affect keeps its newest 64 impulses. */
  maxImpulses: 64,
  /** Provisional, from the slice 8a grill (decision 8): a flood cap. The affect keeps its newest 64 feelings. */
  maxFeelings: 64,
})

export const neutralCharacter: Character = Object.freeze({
  baseline: Object.freeze({ pleasantness: 0, energy: 0 }),
  expressiveness: 1,
})

const neutral: Affect = Object.freeze({ pleasantness: 0, energy: 0 })

const dimensions = Object.freeze(["pleasantness", "energy"] as const)

const both = (value: (dimension: keyof Affect) => number): Affect => ({
  pleasantness: value("pleasantness"),
  energy: value("energy"),
})

const clamp = (value: number, limit: number) =>
  Math.min(limit, Math.max(-limit, value))

/** Falls from 1 to 0 as `u` goes from 0 to 1, flat at both ends. */
const fall = (u: number) => 1 - u * u * (3 - 2 * u)

interface Clocks {
  readonly attackTicks: number
  readonly fallTicks: number
  readonly releaseTicks: number
}

/** How much of an impulse is left at `now`. It is gone once `u` reaches 1. */
function envelope(
  timed: { readonly bornAt: number; readonly fallsFrom: number },
  now: number,
  { attackTicks, fallTicks }: Clocks
): { u: number; left: number } {
  const u = (now - timed.fallsFrom) / fallTicks
  const a = (now - timed.bornAt) / attackTicks
  return { u, left: (u <= 0 ? 1 : fall(u)) * (a >= 1 ? 1 : 1 - fall(a)) }
}

/**
 * `net` sums every live impulse. The mood follows only the impulses that
 * aren't held, so a long wait doesn't become a mood that outlasts it.
 * `up` and `down` keep the strongest live impulse each way, for the bound.
 */
const newest = <T>(list: readonly T[], most: number): readonly T[] =>
  list.length > most ? list.slice(list.length - most) : list

function impulsesAt(
  impulses: readonly Impulse[],
  now: number,
  clocks: Clocks,
  work: { count: number }
): {
  live: Impulse[]
  net: Affect
  followed: Affect
  up: Affect
  down: Affect
} {
  const live: Impulse[] = []
  const net = { pleasantness: 0, energy: 0 }
  const followed = { pleasantness: 0, energy: 0 }
  const up = { pleasantness: 0, energy: 0 }
  const down = { pleasantness: 0, energy: 0 }
  for (const impulse of impulses) {
    work.count++
    const { u, left: unreleased } = envelope(impulse, now, clocks)
    if (u >= 1) {
      if (impulse.hold?.calmed) live.push(impulse)
      continue
    }
    let left = unreleased
    if (impulse.releasedAt !== undefined) {
      const r = (now - impulse.releasedAt) / clocks.releaseTicks
      if (r >= 1) continue
      left *= fall(r)
    }
    live.push(impulse)
    net.pleasantness += impulse.pleasantness * left
    net.energy += impulse.energy * left
    up.pleasantness = Math.max(up.pleasantness, impulse.pleasantness * left)
    down.pleasantness = Math.min(down.pleasantness, impulse.pleasantness * left)
    up.energy = Math.max(up.energy, impulse.energy * left)
    down.energy = Math.min(down.energy, impulse.energy * left)
    if (impulse.hold && u < 0) continue
    followed.pleasantness += impulse.pleasantness * left
    followed.energy += impulse.energy * left
  }
  return { live, net, followed, up, down }
}

/**
 * Feelings show the strongest pull each way, so a repeated feel refreshes its
 * hold instead of adding up. Where they pull both ways on a dimension, the
 * way the newest pulls wins. Born on the same tick, the two pulls sum, so the
 * order of a tick's intents never matters.
 */
function feelingsAt(
  feelings: readonly Feeling[],
  now: number,
  clocks: Clocks,
  work: { count: number }
): { live: Feeling[]; felt: Affect } {
  const live: Feeling[] = []
  const up = { pleasantness: 0, energy: 0 }
  const down = { pleasantness: 0, energy: 0 }
  const upBorn = { pleasantness: -1, energy: -1 }
  const downBorn = { pleasantness: -1, energy: -1 }
  for (const feeling of feelings) {
    work.count++
    const { u, left } = envelope(feeling, now, clocks)
    if (u >= 1) continue
    live.push(feeling)
    for (const d of dimensions) {
      if (feeling[d] > 0) {
        up[d] = Math.max(up[d], feeling[d] * left)
        upBorn[d] = Math.max(upBorn[d], feeling.bornAt)
      } else if (feeling[d] < 0) {
        down[d] = Math.min(down[d], feeling[d] * left)
        downBorn[d] = Math.max(downBorn[d], feeling.bornAt)
      }
    }
  }
  const felt = both((d) => {
    if (upBorn[d] > downBorn[d]) return up[d]
    if (downBorn[d] > upBorn[d]) return down[d]
    return up[d] + down[d]
  })
  return { live, felt }
}

function moveMood(
  mood: Affect,
  net: Affect,
  step: number,
  work: { count: number }
): Affect {
  return both((d) => {
    work.count++
    return mood[d] + clamp(clamp(net[d], 1) - mood[d], step)
  })
}

const size = (value: number) => (value < 0 ? -value : value)

/**
 * A mood and a `net` of the same sign show whichever is further from 0, so a
 * lasting cause never grows past its own size. Opposite signs sum.
 */
function combine(mood: number, net: number): number {
  const sameSign = (mood >= 0 && net >= 0) || (mood <= 0 && net <= 0)
  if (!sameSign) return mood + net
  return size(net) >= size(mood) ? net : mood
}

/**
 * A feel adds to the observed affect. Against `opposed`, its strongest part
 * the other way, a live impulse, a remembered event, the mood or the net of
 * them all, of at least `least`, it can take the result no further than a
 * share of that part's own size, and never past what the observed affect
 * shows without it.
 */
function bound(
  observed: number,
  feel: number,
  opposed: number,
  least: number
): number {
  // Keeps the observed affect's bits, -0 included, when nothing is felt.
  if (feel === 0) return observed
  if (size(opposed) < least) return observed + feel
  const kept = affectDefaults.observedKeeps * opposed
  return feel > 0
    ? Math.min(observed + feel, Math.max(observed, kept))
    : Math.max(observed + feel, Math.min(observed, kept))
}

export function holdCapMsOf(appraisal: Appraisal, type: EventType): number {
  const entry: HeldAppraise | undefined = Object.hasOwn(appraisal, type)
    ? appraisal[type]
    : undefined
  return entry?.holdCapMs ?? affectDefaults.holdCapMs
}

export function initialAffect(character: Character): AffectState {
  return {
    mood: neutral,
    shown: both((d) => clamp(character.baseline[d], 1)),
    impulses: [],
    lastSeen: {},
    feelings: [],
  }
}

/**
 * Ages every clock to `now`, the lived tick, in closed form. A turn's hold
 * whose own cap hadn't passed when a pending approval of its agent passed its
 * hold cap falls from that cap, and stays once fallen, so a long wait calms
 * down. Then it moves the mood toward the aged impulses by the whole gap's
 * rate and applies the events in order, as the open work read them: a
 * duplicate start does nothing, and an end, or a silent close, lets the holds
 * on its agent and id fall from now. A repeat of a type on the same tick gives
 * no impulse, so on a wake tick only the first event of each type does. Once
 * no approval of its agent past its cap is open after the events, however the
 * last one closed, the calmed turn holds again with a fresh cap, and a turn
 * that fell all the way rises again from a fresh attack. Then it releases
 * the impulses of the events in `released`, takes one tick of mood, and moves
 * the shown affect toward the baseline plus the combined mood and impulses at
 * a capped rate per frame. The declared intents apply after the events. What
 * they ask for moves the shown affect too, bounded by the observed affect,
 * which includes the events still `remembered`: each pulls by its appraisal,
 * at least the creature's "slightly", until its fact expires or a moment
 * releases it.
 * `felt` is what they added to this tick's target, and `observed` the offset
 * from the baseline the mood and impulses give, both before the rate cap.
 */
export function stepAffect(
  affect: AffectState,
  character: Character,
  appraisal: Appraisal,
  declared: readonly Emotion[],
  released: readonly Fact[],
  remembered: readonly Fact[],
  input: {
    readonly tracked: readonly Tracked[]
    /** The approvals open before the tick's events and after them. */
    readonly approvals: {
      readonly before: readonly Open[]
      readonly after: readonly Open[]
    }
    readonly intents: readonly FeelIntent[]
    readonly skippedTicks: number
  },
  now: number,
  tickHz: number,
  work: { count: number }
): { state: AffectState; felt: Affect; observed: Affect } {
  const clocks = {
    attackTicks: Math.max(1, msToTicks(affectDefaults.attackMs, tickHz)),
    fallTicks:
      msToTicks(affectDefaults.zeroAtMs, tickHz) -
      msToTicks(affectDefaults.holdMs, tickHz),
    releaseTicks: msToTicks(affectDefaults.releaseMs, tickHz),
  }
  const moodPerTick = affectDefaults.moodPerMinute / (60 * tickHz)
  let { mood, impulses, lastSeen, feelings } = affect
  const approvalCap = msToTicks(
    holdCapMsOf(appraisal, "approval.requested"),
    tickHz
  )
  /** For each agent, the earliest cap one of its pending approvals passed. */
  const calmFrom = new Map<string | undefined, number>()
  for (const { agent, at } of input.approvals.before) {
    work.count++
    const cap = at + approvalCap
    if (cap <= now) {
      calmFrom.set(agent, Math.min(cap, calmFrom.get(agent) ?? cap))
    }
  }
  if (calmFrom.size > 0) {
    impulses = impulses.map((impulse) => {
      work.count++
      const hold =
        impulse.cause.type === "turn.started" ? impulse.hold : undefined
      if (!hold) return impulse
      const from = calmFrom.get(hold.agent)
      if (from === undefined || from > impulse.fallsFrom) return impulse
      return { ...impulse, fallsFrom: from, hold: { ...hold, calmed: true } }
    })
  }
  if (input.skippedTicks > 0) {
    const aged = impulsesAt(impulses, now, clocks, work).followed
    mood = moveMood(mood, aged, moodPerTick * input.skippedTicks, work)
  }

  const letFall = (
    ends: (hold: NonNullable<Impulse["hold"]>) => boolean
  ): Impulse[] =>
    impulses.map((impulse) => {
      work.count++
      const { hold } = impulse
      if (!hold || !ends(hold)) return impulse
      return {
        pleasantness: impulse.pleasantness,
        energy: impulse.energy,
        cause: impulse.cause,
        bornAt: impulse.bornAt,
        fallsFrom: Math.min(impulse.fallsFrom, now),
      }
    })
  for (const { event, start, duplicate, closed } of input.tracked) {
    work.count++
    if (duplicate) continue
    if (event.type === "session.start") {
      mood = neutral
      impulses = []
      lastSeen = {}
      feelings = []
    }
    for (const { kind, agent, id } of closed) {
      impulses = letFall(
        (hold) =>
          hold.id === id &&
          hold.agent === agent &&
          hold.until.some((type) => type.startsWith(`${kind}.`))
      )
    }
    if ("id" in event) {
      const kind = event.type.slice(0, event.type.indexOf(".") + 1)
      impulses = letFall(
        (hold) =>
          hold.id === event.id &&
          hold.agent === event.agent &&
          hold.until.some(
            (type) => type === event.type || (start && type.startsWith(kind))
          )
      )
    }
    const entry: HeldAppraise | undefined = appraisal[event.type]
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
    const { agent } = "id" in event ? event : { agent: undefined }
    const hold =
      "id" in event && entry.holdsUntil?.length
        ? {
            ...(agent === undefined ? {} : { agent }),
            id: event.id,
            until: entry.holdsUntil,
          }
        : undefined
    const holdMs = hold
      ? holdCapMsOf(appraisal, event.type)
      : affectDefaults.holdMs
    impulses = [
      ...impulses,
      {
        pleasantness: (entry.pleasantness ?? 0) * strength,
        energy: (entry.energy ?? 0) * strength,
        cause:
          "id" in event
            ? {
                type: event.type,
                ...(agent === undefined ? {} : { agent }),
                id: event.id,
              }
            : { type: event.type },
        bornAt: now,
        fallsFrom: now + msToTicks(holdMs, tickHz),
        ...(hold ? { hold } : {}),
      },
    ]
  }

  const turnCap = msToTicks(holdCapMsOf(appraisal, "turn.started"), tickHz)
  if (calmFrom.size > 0) {
    const waiting = new Set<string | undefined>()
    for (const { agent, at } of input.approvals.after) {
      work.count++
      if (at + approvalCap <= now) waiting.add(agent)
    }
    impulses = impulses.map((impulse) => {
      work.count++
      const { hold } = impulse
      if (!hold?.calmed || waiting.has(hold.agent)) return impulse
      const { agent, id, until } = hold
      const fallen = now - impulse.fallsFrom >= clocks.fallTicks
      return {
        ...impulse,
        bornAt: fallen ? now : impulse.bornAt,
        fallsFrom: now + turnCap,
        hold: { ...(agent === undefined ? {} : { agent }), id, until },
      }
    })
  }

  if (released.length > 0) {
    impulses = impulses.map((impulse) => {
      if (impulse.releasedAt !== undefined) return impulse
      const ends = released.some((fact) => {
        work.count++
        return (
          fact.key.kind === "event" &&
          fact.key.name === impulse.cause.type &&
          fact.agent === impulse.cause.agent &&
          fact.cause === impulse.cause.id
        )
      })
      if (!ends) return impulse
      return {
        pleasantness: impulse.pleasantness,
        energy: impulse.energy,
        cause: impulse.cause,
        bornAt: impulse.bornAt,
        fallsFrom: impulse.fallsFrom,
        releasedAt: now,
      }
    })
  }

  const born: Feeling[] = []
  for (const { emotion, level } of input.intents) {
    work.count++
    if (!declared.includes(emotion) || !Object.hasOwn(feelLevels, level)) {
      continue
    }
    const point = emotions[emotion]
    born.push({
      pleasantness:
        point.pleasantness * feelLevels[level] * character.expressiveness,
      energy: point.energy * feelLevels[level] * character.expressiveness,
      bornAt: now,
      fallsFrom: now + msToTicks(affectDefaults.holdMs, tickHz),
    })
  }
  if (born.length > 0) feelings = [...feelings, ...born]
  impulses = newest(impulses, affectDefaults.maxImpulses)
  feelings = newest(feelings, affectDefaults.maxFeelings)

  const { live, net, followed, up, down } = impulsesAt(
    impulses,
    now,
    clocks,
    work
  )
  const { live: stillFelt, felt } = feelingsAt(feelings, now, clocks, work)
  const shownStep = affectDefaults.shownPerSecond / tickHz
  const least = feelLevels.slightly * character.expressiveness
  const recalled = { up: { ...neutral }, down: { ...neutral } }
  for (const { key } of remembered) {
    work.count++
    if (key.kind !== "event") continue
    const entry: Appraise | undefined = appraisal[key.name]
    for (const d of ["pleasantness", "energy"] as const) {
      const pull = (entry?.[d] ?? 0) * character.expressiveness
      if (pull > 0) recalled.up[d] = Math.max(recalled.up[d], pull, least)
      if (pull < 0) recalled.down[d] = Math.min(recalled.down[d], pull, -least)
    }
  }
  const nextMood = moveMood(mood, followed, moodPerTick, work)
  const offset = { pleasantness: 0, energy: 0 }
  const added = { pleasantness: 0, energy: 0 }
  const shown = both((d) => {
    work.count++
    const observed = combine(nextMood[d], clamp(net[d], 1))
    offset[d] = observed
    const feel = clamp(felt[d], 1)
    const opposed =
      feel > 0
        ? Math.min(down[d], recalled.down[d], nextMood[d], observed)
        : Math.max(up[d], recalled.up[d], nextMood[d], observed)
    const bounded = bound(observed, feel, opposed, least)
    added[d] = bounded - observed
    const target = clamp(character.baseline[d] + bounded, 1)
    return affect.shown[d] + clamp(target - affect.shown[d], shownStep)
  })
  return {
    state: {
      mood: nextMood,
      shown,
      impulses: live,
      lastSeen,
      feelings: stillFelt,
    },
    felt: added,
    observed: offset,
  }
}
