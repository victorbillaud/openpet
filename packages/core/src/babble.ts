import type {
  CancelEvent,
  SyllableEvent,
  SyllableRole,
  TimedEvent,
} from "@openpet/contract"
import type { Fact } from "./moments.ts"
import { nextRandom, randomInt } from "./random.ts"
import { msToTicks, planningHorizonMs } from "./time.ts"

/** @experimental */
export const babbleDefaults = Object.freeze({
  /** Provisional: Reigns sets its babble's length to the characters ÷ 55 s (Disasterpeace, verified, motion-and-feel knowledge). Shown characters earn voice time at this rate. */
  charactersPerSecond: 55,
  /** Provisional: Reigns keeps its babble under a couple of seconds (same source). The most voice time one text's opening spends. */
  capMs: 2000,
  /** Provisional: the source of `selectionDefaults.silenceBounds`, Half-Life 2's allies (motion-and-feel knowledge). A text's chance of silence, from `energySpan` above the baseline energy to the baseline. */
  silenceBounds: Object.freeze([0.5, 0.95] as const),
  /** Provisional, no source. */
  energySpan: 0.3,
  /** Provisional: Half-Life 2's allies keep 2.8 to 3.2 s of silence after speaking (Source SDK, game data, motion-and-feel knowledge). No opening starts until this long after the last syllable ends. */
  pauseMs: 3000,
  /** Provisional: Switchboard's syllables last 107.5 ms at the 20th percentile and 190 ms on average (Greenberg et al. 1996, https://www1.icsi.berkeley.edu/ftp/pub/speech/papers/icslp96-stp.pdf). A passing syllable's length, before energy shortens it. */
  passingMs: Object.freeze([110, 190] as const),
  /** Provisional: the same corpus, 260 ms at the 80th percentile, and Reigns puts the longest fragment last. An emphasized or ending syllable's length, before energy shortens it. */
  accentedMs: Object.freeze([190, 260] as const),
  /** Provisional, no source: no syllable is shorter. Energy above the baseline divides a syllable's length by 1 plus the difference, capped at its role's shortest length divided by this, so a role's lengths keep their spread. */
  minMs: 90,
  /** Provisional: the 7-semitone span of the three roles is Springbound's (verified, motion-and-feel knowledge), an analogy only. The contour per role has no source. */
  passingSteps: Object.freeze([-2, 2] as const),
  emphasizedSteps: Object.freeze([2, 4] as const),
  endingSteps: Object.freeze([-3, -1] as const),
  /** Provisional, no source: the chance an opening's syllable is emphasized. Celeste makes emphasis less likely (Regamey, verified). */
  emphasis: 0.2,
})

/**
 * @experimental A stretch of the text the host shows: the UTF-16 code units of
 * the stripped text shown, and whether the text ended after them.
 */
export interface ShownText {
  readonly units: number
  readonly ended: boolean
}

/** A syllable drawn and not published yet. */
interface Drawn {
  readonly ticks: number
  readonly role: SyllableRole
  readonly pitchStep: number
}

/** What the syllable after it must not repeat. */
type Pitched = Pick<Drawn, "role" | "pitchStep">

/** A published syllable that is not over. */
interface Planned {
  readonly id: string
  /** The lived tick it starts on. */
  readonly at: number
  readonly ticks: number
  readonly role: SyllableRole
  /**
   * The expiry of the "just spoke" fact before it, left by the syllables
   * before it that were not cancelled.
   */
  readonly replaced?: number
  /** The syllable published before it and not cancelled. */
  readonly before?: Pitched
}

/** @experimental */
export interface BabbleState {
  readonly seed: number
  /** The number of the next id. Never reset. */
  readonly ids: number
  /** The last syllable published and not cancelled. `session.start` keeps it. */
  readonly last?: Pitched
  /** Whether an opening has started this session. */
  readonly spoken: boolean
  /** The open text. `speaks` once its opening has started. */
  readonly text?: { readonly shown: number; readonly speaks: boolean }
  /**
   * The utterance still being planned. `from` is the lived tick its next
   * syllable may start on: the end of its previous one.
   */
  readonly utterance?:
    | {
        readonly kind: "opening"
        readonly spent: number
        readonly next: Drawn
        readonly from: number
      }
    | {
        readonly kind: "closing"
        readonly left: readonly [Drawn, ...Drawn[]]
        readonly from: number
      }
  /** In publication order. */
  readonly syllables: readonly Planned[]
}

/** @experimental What babble had planned by the previous tick, as seen from this tick. */
export interface Babble {
  /** An utterance is being planned. */
  readonly speaking: boolean
  /**
   * The published syllables that are not over, in order. `startsIn` is in
   * ticks from this tick's frame: 0 starts on it, negative has started.
   */
  readonly syllables: readonly {
    readonly startsIn: number
    readonly ticks: number
    readonly role: SyllableRole
  }[]
}

const silent: Babble = Object.freeze({
  speaking: false,
  syllables: Object.freeze([]),
})

const lengthsMs: Readonly<Record<SyllableRole, readonly [number, number]>> = {
  passing: babbleDefaults.passingMs,
  emphasized: babbleDefaults.accentedMs,
  ending: babbleDefaults.accentedMs,
}

const pitchSteps: Readonly<Record<SyllableRole, readonly [number, number]>> = {
  passing: babbleDefaults.passingSteps,
  emphasized: babbleDefaults.emphasizedSteps,
  ending: babbleDefaults.endingSteps,
}

/**
 * On a wake tick nothing is planned: the gap cut the utterance. On a
 * `session.start` or interrupt tick only the syllables that already started
 * are, since the tick cancels the rest.
 */
export function plannedBy(
  babble: BabbleState,
  now: number,
  cut: {
    readonly waking: boolean
    readonly restarted: boolean
    readonly interrupted: boolean
  },
  work: { count: number }
): Babble {
  if (cut.waking) return silent
  const atNow = cut.restarted || cut.interrupted
  const syllables: Babble["syllables"][number][] = []
  for (const { at, ticks, role } of babble.syllables) {
    work.count++
    if (at + ticks > now && !(atNow && at >= now)) {
      syllables.push(Object.freeze({ startsIn: at - now, ticks, role }))
    }
  }
  return Object.freeze({
    speaking: !atNow && babble.utterance !== undefined,
    syllables: Object.freeze(syllables),
  })
}

/**
 * One tick of babble, in order: it cancels on a hard cut, forgets the syllables
 * over by `now`, reads the shown text, then publishes at most one syllable a
 * planning horizon ahead, so the tick's cancels come first. A wake tick cancels
 * the syllables timed inside the gap, over or not, since a renderer whose clock
 * stopped with the host still holds them. `session.start` and an interrupt
 * cancel those timed at their tick or later, and all three end the utterance.
 * An interrupt also ends the open text, with no closing figure. A wake tick's
 * or an interrupt's cancels take the pause back to the last syllable not
 * cancelled, before the shown text is read. A text's opening needs no utterance
 * being planned, no pause and a free mouth, then rolls once if the session has
 * spoken. Its closing figure needs the mouth alone. No utterance starts before
 * the last syllable planned ends, and no syllable has the role and the pitch
 * step of the last one published and not cancelled.
 */
export function stepBabble(
  babble: BabbleState,
  memory: readonly Fact[],
  tick: {
    readonly now: number
    readonly skippedTicks: number
    readonly restarted: boolean
    readonly interrupted: boolean
    readonly away: boolean
    readonly shown: readonly ShownText[]
    /** No claim holds the mouth and no clip that writes it plays on the next tick. */
    readonly mouthFree: boolean
    /** This tick's energy less the character's baseline energy. */
    readonly lift: number
  },
  tickHz: number,
  work: { count: number }
): {
  babble: BabbleState
  memory: readonly Fact[]
  events: readonly TimedEvent[]
} {
  const { now, skippedTicks, restarted, interrupted, shown, mouthFree, lift } =
    tick
  const atNow = restarted || interrupted
  const start = now + msToTicks(planningHorizonMs, tickHz)
  let { seed, ids, last, spoken, text, utterance } = babble
  let facts = memory
  const events: TimedEvent[] = []
  const syllables: Planned[] = []

  let cancelling = false
  let replaced: number | undefined
  let before: Pitched | undefined
  for (const syllable of babble.syllables) {
    work.count++
    const { at, ticks } = syllable
    const inGap = skippedTicks > 0 && now - skippedTicks <= at && at < now
    if (!inGap && !(atNow && at >= now)) {
      if (at + ticks > now) {
        syllables.push(
          cancelling ? { ...syllable, replaced, before } : syllable
        )
      }
      cancelling = false
      continue
    }
    if (!cancelling) ({ replaced, before } = syllable)
    cancelling = true
    const cancel: CancelEvent = {
      kind: "cancel",
      id: `babble:${ids}`,
      timeMs: (now * 1000) / tickHz,
      payload: Object.freeze({ target: syllable.id }),
    }
    ids++
    events.push(Object.freeze(cancel))
  }
  if (cancelling) last = before
  if (cancelling && !restarted) {
    work.count += facts.length
    const others = facts.filter(({ key }) => key.kind !== "spoke")
    facts =
      replaced !== undefined && replaced > now
        ? [...others, { key: { kind: "spoke" }, until: replaced }]
        : others
  }
  if (skippedTicks > 0) {
    utterance = undefined
    if (text) text = { shown: text.shown, speaks: false }
  }
  if (interrupted) {
    utterance = undefined
    text = undefined
  }
  if (restarted) {
    utterance = undefined
    text = undefined
    spoken = false
  }

  const planned = syllables.at(-1)
  /** The first lived tick a new utterance may start on. */
  const free = planned ? Math.max(start, planned.at + planned.ticks) : start

  const draw = (role: SyllableRole, previous: Pitched | undefined): Drawn => {
    const [shortest, longest] = lengthsMs[role]
    const base = randomInt(
      seed,
      msToTicks(shortest, tickHz),
      msToTicks(longest, tickHz)
    )
    const [low, high] = pitchSteps[role]
    const repeat = previous?.role === role ? previous.pitchStep : undefined
    // One draw over the steps left: a step at or above the repeat moves up one.
    const pitch = randomInt(
      base.seed,
      low,
      repeat === undefined ? high : high - 1
    )
    seed = pitch.seed
    const divisor = Math.min(
      1 + Math.max(0, lift),
      shortest / babbleDefaults.minMs
    )
    const ticks = Math.max(
      Math.ceil((babbleDefaults.minMs * tickHz) / 1000),
      Math.round(base.value / divisor)
    )
    const pitchStep =
      repeat !== undefined && pitch.value >= repeat
        ? pitch.value + 1
        : pitch.value
    return { ticks, role, pitchStep }
  }
  const drawOpening = (previous: Pitched | undefined) => {
    const roll = nextRandom(seed)
    seed = roll.seed
    return draw(
      roll.value < babbleDefaults.emphasis ? "emphasized" : "passing",
      previous
    )
  }

  work.count += facts.length
  const paused = facts.some(({ key }) => key.kind === "spoke")
  const opens = () => {
    if (utterance !== undefined || paused || !mouthFree) return false
    if (!spoken && !tick.away) return true
    const [low, high] = babbleDefaults.silenceBounds
    const reach = Math.min(1, Math.max(0, lift / babbleDefaults.energySpan))
    const roll = nextRandom(seed)
    seed = roll.seed
    return roll.value >= (tick.away ? high : high - (high - low) * reach)
  }

  for (const { units, ended } of shown) {
    work.count++
    if (units > 0 && text) {
      text = { shown: text.shown + units, speaks: text.speaks }
    } else if (units > 0) {
      const speaks = opens()
      text = { shown: units, speaks }
      if (speaks) {
        spoken = true
        utterance = {
          kind: "opening",
          spent: 0,
          next: drawOpening(last),
          from: free,
        }
      }
    }
    if (!ended || !text) continue
    if (text.speaks) {
      if (mouthFree) {
        const passing = draw("passing", last)
        utterance = {
          kind: "closing",
          left: [passing, draw("ending", passing)],
          from: free,
        }
      } else utterance = undefined
    }
    text = undefined
  }

  let published: Drawn | undefined
  if (utterance?.kind === "opening") {
    const { spent, next, from } = utterance
    const cap = msToTicks(babbleDefaults.capMs, tickHz)
    const earned = Math.floor(
      (text!.shown * tickHz) / babbleDefaults.charactersPerSecond
    )
    if (spent + next.ticks > cap) utterance = undefined
    else if (start >= from && Math.min(earned, cap) - spent >= next.ticks) {
      published = next
      utterance = {
        kind: "opening",
        spent: spent + next.ticks,
        next: drawOpening(next),
        from: start + next.ticks,
      }
    }
  } else if (utterance?.kind === "closing" && start >= utterance.from) {
    const [next, following, ...rest] = utterance.left
    published = next
    utterance = following
      ? {
          kind: "closing",
          left: [following, ...rest],
          from: start + next.ticks,
        }
      : undefined
  }

  if (published) {
    const { ticks, role, pitchStep } = published
    const syllable: SyllableEvent = {
      kind: "syllable",
      id: `babble:${ids}`,
      timeMs: (start * 1000) / tickHz,
      payload: Object.freeze({
        lengthMs: (ticks * 1000) / tickHz,
        role,
        pitchStep,
      }),
    }
    ids++
    events.push(Object.freeze(syllable))
    work.count += facts.length
    const spoke = facts.find(({ key }) => key.kind === "spoke")
    syllables.push({
      id: syllable.id,
      at: start,
      ticks,
      role,
      ...(spoke && { replaced: spoke.until }),
      ...(last && { before: last }),
    })
    last = { role, pitchStep }
    work.count += facts.length
    facts = [
      ...facts.filter(({ key }) => key.kind !== "spoke"),
      {
        key: { kind: "spoke" },
        until: start + ticks + msToTicks(babbleDefaults.pauseMs, tickHz),
      },
    ]
  }

  return {
    babble: {
      seed,
      ids,
      ...(last && { last }),
      spoken,
      ...(text && { text }),
      ...(utterance && { utterance }),
      syllables,
    },
    memory: facts,
    events: Object.freeze(events),
  }
}
