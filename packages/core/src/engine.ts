import {
  faceProfile,
  type BlendMode,
  type BodyProfile,
  type ChannelMeta,
  type Frame,
  type TimedEvent,
} from "@openpet/contract"
import {
  initialAffect,
  neutralCharacter,
  stepAffect,
  type Affect,
  type AffectState,
  type Appraisal,
  type Character,
} from "./affect.ts"
import { initialAgent, stepAgent, type AgentState } from "./agent.ts"
import {
  plannedBy,
  stepBabble,
  type Babble,
  type BabbleState,
  type ShownText,
} from "./babble.ts"
import {
  initialAttention,
  isAttentionTarget,
  stepAttention,
  type Attention,
  type AttentionState,
} from "./attention.ts"
import type { BlinkOptions } from "./blink.ts"
import type { BreathingOptions } from "./breathing.ts"
import {
  checkClip,
  clipEvent,
  cue,
  keysOf,
  sizeOf,
  stepDo,
  stepPlay,
  type Clip,
  type Clips,
  type Play,
  type Player,
} from "./clips.ts"
import type { LifecycleEvent } from "./events.ts"
import { emotions } from "./feel.ts"
import type { GazeOptions } from "./gaze.ts"
import type { Intent, Intents } from "./intents.ts"
import { stepMemory, type Fact, type Moments } from "./moments.ts"
import { streamSeed } from "./random.ts"
import { initialRhythms, stepRhythms, type RhythmsState } from "./rhythms.ts"
import {
  selectionDefaults,
  stepSelection,
  type Pools,
  type SelectionState,
} from "./selection.ts"
import { msToTicks } from "./time.ts"
import { noWork, stepWork, type WorkState } from "./work.ts"

/** @experimental */
export const claimDefaults = Object.freeze({
  /**
   * Provisional: Half-Life 2 allies keep 2.8 to 3.2 s of silence after a line
   * (game data, motion-and-feel knowledge), an analogy only. It lets the base
   * expressions a takeover froze, such as the smile, show between two
   * takeovers. No shipped claim freezes one today, since the yawn takes the
   * eyes and the mouth's openness, so the gap doesn't bind yet.
   */
  gapMs: 3000,
})

/**
 * @experimental One aspect of aliveness. `step` turns the behavior's state at
 * one tick into its state at the next tick and its channel values. The seed it
 * draws from lives in its state.
 */
export interface Behavior<State = unknown> {
  readonly name: string
  readonly channels: Readonly<Record<string, ChannelMeta>>
  /**
   * A reflex: no claim freezes it. On a held channel its proposal combines
   * with the holder's by the channel's blend mode.
   */
  readonly base?: true
  /** The channels it may take over, all among its own. */
  readonly claims?: readonly string[]
  init(seed: number, tickHz: number): State
  step(
    state: State,
    input: {
      readonly tickHz: number
      readonly holding: boolean
      /** What the previous frame showed, the same for every behavior. */
      readonly affect: Affect
      /** Where the creature looked on the previous tick, the same for every behavior. */
      readonly attention: Attention
      /** What babble had planned by the previous tick, the same for every behavior. */
      readonly babble: Babble
      /** This tick's breath, in the units of `face.breath`. */
      readonly breath: number
      /** This tick's blink, in the units of `face.eyeOpenness`. No yawn or sigh is in it. */
      readonly eyeOpenness: number
      /** Where the eyes point this tick, in the units of `face.gazeX` and `face.gazeY`. */
      readonly gaze: { readonly x: number; readonly y: number }
    }
  ): {
    readonly state: State
    readonly values: Readonly<Record<string, number>>
    /**
     * Asks to hold its claimed channels for this many whole ticks, from the
     * next tick. Granted only if nobody holds them, no claim released one of
     * them within `claimDefaults.gapMs` of lived time, and every behavior that
     * writes one of them and isn't a reflex, this one included, proposed the
     * rest value on every channel it writes this tick. It freezes every other
     * writer of them but reflexes. A refused request is dropped: ask again
     * next tick.
     */
    readonly claim?: number
  }
}

/**
 * @experimental Temporary until the creature manifest exists. With no
 * character the creature is neutral, with no appraisal no event moves it,
 * with no intents every intent is dropped, with no moments it remembers
 * nothing, and with no pools it never reacts.
 */
export interface Creature {
  readonly behaviors: readonly Behavior[]
  /** Tunes the breath, which runs whatever the behaviors. */
  readonly breathing?: Partial<BreathingOptions>
  /** Tunes the blink, which runs whatever the behaviors. */
  readonly blink?: Partial<BlinkOptions>
  /** Tunes the gaze, which runs whatever the behaviors. */
  readonly gaze?: Partial<GazeOptions>
  readonly character?: Character
  readonly appraisal?: Appraisal
  readonly intents?: Intents
  readonly moments?: Moments
  readonly clips?: Clips
  readonly pools?: Pools
  /** Babble punctuates the text the host shows. */
  readonly babble?: true
}

/** @experimental The host's report of the user's availability. */
export type Presence = "here" | "away" | "unsure"

/** @experimental */
export interface EngineState {
  readonly tick: number
  /**
   * The engine's time for anything that ages, in ticks. Unlike the frame's
   * tick, it counts the ticks the runtime skipped.
   */
  readonly lived: number
  readonly tickHz: number
  readonly rhythms: RhythmsState
  /** Each behavior's state, keyed by its name like its random stream. */
  readonly behaviors: Readonly<Record<string, unknown>>
  /** Ticks left on each claim, keyed by the name of the behavior holding it. */
  readonly claims: Readonly<Record<string, number>>
  /**
   * For each channel a claim released, the lived tick from which it may be
   * claimed again.
   */
  readonly released: Readonly<Record<string, number>>
  readonly affect: AffectState
  readonly memory: readonly Fact[]
  readonly selection: SelectionState
  readonly player: Player
  readonly attention: AttentionState
  readonly babble: BabbleState
  readonly presence: Presence
  readonly work: WorkState
  readonly agent: AgentState
}

/** @experimental What reaches the engine at one tick boundary. */
export interface StepInput {
  /** A change of availability, applied before this tick's events. */
  readonly presence?: Presence
  readonly events: readonly LifecycleEvent[]
  /** They apply after the events. */
  readonly intents: readonly Intent[]
  /** In the order the host reported it. */
  readonly shown: readonly ShownText[]
  /** Ticks the runtime skipped just before this one. They are never simulated. */
  readonly skippedTicks: number
  /**
   * The user stopped the agent just before this tick, a hard cut that applies
   * before the tick's events and text.
   */
  readonly interrupted?: true
}

const noInput: StepInput = Object.freeze({
  events: [],
  intents: [],
  shown: [],
  skippedTicks: 0,
})

interface Work {
  count: number
}

const noEvents: readonly TimedEvent[] = Object.freeze([])

const blends: Readonly<
  Record<
    BlendMode,
    {
      readonly combine: (a: number, b: number) => number
      readonly rest: (meta: ChannelMeta) => number
    }
  >
> = {
  add: { combine: (a, b) => a + b, rest: () => 0 },
  min: { combine: (a, b) => Math.min(a, b), rest: (meta) => meta.range[1] },
}

const restOf = (meta: ChannelMeta) => blends[meta.blend].rest(meta)

const characterOf = (creature: Creature) =>
  creature.character ?? neutralCharacter

/**
 * Float addition isn't associative, so proposals always combine in name order.
 * A sort counts one unit of work per element: engines call the comparator a
 * different number of times.
 */
function inNameOrder(behaviors: readonly Behavior[], work: Work): Behavior[] {
  const sorted = [...behaviors].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  )
  work.count += sorted.length
  sorted.forEach(({ name }, i) => {
    work.count++
    if (i > 0 && sorted[i - 1]!.name === name) {
      throw new Error(`Two behaviors are named ${name}.`)
    }
  })
  return sorted
}

const profiles: readonly BodyProfile[] = [faceProfile]

const profileOf = new Map(
  profiles.flatMap((profile) =>
    Object.entries(profile.channels).map(
      ([channel, meta]) => [channel, { profile: profile.name, meta }] as const
    )
  )
)

const sameMeta = (a: ChannelMeta, b: ChannelMeta) =>
  a.blend === b.blend &&
  a.interpolation === b.interpolation &&
  a.range[0] === b.range[0] &&
  a.range[1] === b.range[1]

/** Only the engine writes the channels under these. */
const sharedPrefixes = ["affect.", "agent.", "attention.", "reflex."]

/** Every channel a behavior or a clip writes, with its metadata. */
function channelsOf(
  behaviors: readonly Behavior[],
  clips: Clips,
  work: Work
): Map<string, ChannelMeta> {
  const metas = new Map<string, ChannelMeta>()
  const writers = new Map<string, string>()
  for (const { name, channels } of behaviors) {
    work.count++
    for (const [channel, meta] of Object.entries(channels)) {
      work.count++
      const shared = sharedPrefixes.find((prefix) => channel.startsWith(prefix))
      if (shared) {
        throw new Error(
          `${name} declares ${channel}, but only the engine writes ${shared}*.`
        )
      }
      const standard = profileOf.get(channel)
      if (standard && !sameMeta(standard.meta, meta)) {
        throw new Error(
          `${name} declares ${channel} with metadata other than the ${standard.profile} profile's.`
        )
      }
      if (!standard && !channel.startsWith("body.")) {
        throw new Error(
          `${name} declares ${channel}, which is neither under body.* nor in a body profile.`
        )
      }
      const known = metas.get(channel)
      if (known && !sameMeta(known, meta)) {
        throw new Error(
          `${writers.get(channel)} and ${name} disagree on the metadata of ${channel}.`
        )
      }
      metas.set(channel, meta)
      writers.set(channel, name)
    }
  }
  for (const [name, clip] of Object.entries(clips)) {
    work.count++
    for (const [channel] of keysOf(clip)) {
      work.count++
      const standard = profileOf.get(channel)
      if (!standard) {
        throw new Error(
          `The clip ${name} moves ${channel}, which is in no body profile.`
        )
      }
      metas.set(channel, standard.meta)
    }
  }
  return metas
}

/** The playing clip, as a writer under its own name. */
function clipWriter(
  play: Play,
  clip: Clip,
  work: Work
): Behavior<Play | undefined> {
  const channels = Object.fromEntries(
    keysOf(clip).map(([channel]) => [channel, profileOf.get(channel)!.meta])
  )
  return {
    name: play.clip,
    channels,
    init: () => play,
    step(current, { tickHz }) {
      const { next, offsets } = stepPlay(current!, clip, tickHz, work)
      return {
        state: next,
        values: Object.fromEntries(
          Object.entries(offsets).map(([channel, offset]) => [
            channel,
            restOf(channels[channel]!) + offset,
          ])
        ),
      }
    },
  }
}

/** @experimental */
export function createState(
  creature: Creature,
  options: { readonly seed: number; readonly tickHz: number }
): EngineState {
  if ((options.seed | 0) !== options.seed) {
    throw new RangeError(
      `The seed must be a 32-bit integer, not ${options.seed}.`
    )
  }
  const { baseline, expressiveness } = characterOf(creature)
  const outside = (value: number) => !(Math.abs(value) <= 1)
  if (outside(baseline.pleasantness) || outside(baseline.energy)) {
    throw new RangeError("The character's baseline must lie within -1 and 1.")
  }
  if (!(expressiveness >= 0 && Number.isFinite(expressiveness))) {
    throw new RangeError(
      `The character's expressiveness must be a finite number from 0, not ${expressiveness}.`
    )
  }
  for (const [type, entry] of Object.entries(creature.appraisal ?? {})) {
    const { pleasantness = 0, energy = 0, recoveryMs = 0 } = entry
    if (!Number.isFinite(pleasantness) || !Number.isFinite(energy)) {
      throw new RangeError(
        `The appraisal of ${type} must move the affect by finite amounts.`
      )
    }
    if (!(recoveryMs >= 0 && Number.isFinite(recoveryMs))) {
      throw new RangeError(
        `The appraisal of ${type} must recover in a finite time from 0, not ${recoveryMs}.`
      )
    }
    if ("holdCapMs" in entry && entry.holdCapMs !== undefined) {
      const { holdCapMs, holdsUntil } = entry
      if (!holdsUntil?.length) {
        throw new RangeError(
          `The appraisal of ${type} caps a hold, so it must name the event types that end it.`
        )
      }
      if (!(
        holdCapMs >= 0 && Number.isFinite(msToTicks(holdCapMs, options.tickHz))
      )) {
        throw new RangeError(
          `The appraisal of ${type} must cap its hold at a finite time from 0, not ${holdCapMs}.`
        )
      }
    }
  }
  for (const [name, moment] of Object.entries(creature.moments ?? {})) {
    if (!(Number.isInteger(moment.atLeast) && moment.atLeast >= 1)) {
      throw new RangeError(
        `The moment ${name} must count to a whole number from 1, not ${moment.atLeast}.`
      )
    }
    if (!(moment.cooldownMs >= 0 && Number.isFinite(moment.cooldownMs))) {
      throw new RangeError(
        `The moment ${name} must cool down for a finite time from 0, not ${moment.cooldownMs}.`
      )
    }
  }
  for (const emotion of creature.intents?.feel ?? []) {
    if (!Object.hasOwn(emotions, emotion)) {
      throw new RangeError(
        `The creature declares the emotion ${emotion}, which isn't in the feel vocabulary.`
      )
    }
  }
  for (const target of creature.intents?.look ?? []) {
    if (!isAttentionTarget(target)) {
      throw new RangeError(
        `The creature declares the look target ${target}, which isn't user, work or away.`
      )
    }
  }
  const work = { count: 0 }
  const behaviors = inNameOrder(creature.behaviors, work)
  const clips = creature.clips ?? {}
  channelsOf(behaviors, clips, work)
  for (const clip of creature.intents?.do ?? []) {
    if (typeof clip !== "string") {
      throw new RangeError("A do name must be a string.")
    }
    if (!/^[a-z][a-z0-9-]{0,31}$/.test(clip)) {
      throw new RangeError(
        `Invalid do name "${clip}". Use 1 to 32 lowercase letters, digits or hyphens, starting with a letter.`
      )
    }
    if (!Object.hasOwn(clips, clip)) {
      throw new RangeError(
        `The creature declares the do ${clip}, which isn't one of its clips.`
      )
    }
  }
  for (const { name, channels, claims = [] } of behaviors) {
    for (const channel of claims) {
      if (!Object.hasOwn(channels, channel)) {
        throw new Error(`${name} claims ${channel}, which it doesn't write.`)
      }
    }
  }
  const named = new Set(behaviors.map(({ name }) => name))
  const streams = ["selection", "attention", "player", "do", "babble"]
  for (const key of streams) {
    if (named.has(key)) {
      throw new Error(
        `No behavior may be named ${key}, the key of ${key}'s random stream.`
      )
    }
  }
  for (const [name, clip] of Object.entries(clips)) {
    if (named.has(name)) {
      throw new Error(`A clip and a behavior are both named ${name}.`)
    }
    if (streams.includes(name)) {
      throw new Error(
        `No clip may be named ${name}, the key of ${name}'s random stream.`
      )
    }
    checkClip(name, clip, options.tickHz)
  }
  const [fewest, most] = selectionDefaults.silenceBounds
  for (const [moment, pool] of Object.entries(creature.pools ?? {})) {
    if (!Object.hasOwn(creature.moments ?? {}, moment)) {
      throw new Error(
        `A pool opens on ${moment}, which isn't one of the creature's moments.`
      )
    }
    const { reactions, silence = selectionDefaults.silence } = pool
    if (reactions.length === 0) {
      throw new Error(`The pool of ${moment} has no reaction.`)
    }
    if (new Set(reactions).size !== reactions.length) {
      throw new Error(`The pool of ${moment} lists a reaction twice.`)
    }
    for (const reaction of reactions) {
      if (!Object.hasOwn(clips, reaction)) {
        throw new Error(
          `The pool of ${moment} lists ${reaction}, which isn't one of the creature's clips.`
        )
      }
    }
    if (!(silence >= fewest && silence <= most)) {
      throw new RangeError(
        `The pool of ${moment} must stay silent ${fewest} to ${most} of the time, not ${silence}.`
      )
    }
  }
  return {
    tick: 0,
    lived: 0,
    presence: "unsure",
    tickHz: options.tickHz,
    rhythms: initialRhythms(creature, options.seed, options.tickHz),
    behaviors: Object.fromEntries(
      behaviors.map((behavior) => [
        behavior.name,
        behavior.init(streamSeed(options.seed, behavior.name), options.tickHz),
      ])
    ),
    claims: {},
    released: {},
    affect: initialAffect(characterOf(creature)),
    memory: [],
    selection: { seed: streamSeed(options.seed, "selection"), pools: {} },
    player: {
      seed: streamSeed(options.seed, "player"),
      doSeed: streamSeed(options.seed, "do"),
      ids: 0,
    },
    attention: initialAttention(
      streamSeed(options.seed, "attention"),
      options.tickHz
    ),
    babble: {
      seed: streamSeed(options.seed, "babble"),
      ids: 0,
      spoken: false,
      syllables: [],
    },
    work: noWork,
    agent: initialAgent,
  }
}

/**
 * @experimental One pure, synchronous tick. The rhythms step before any
 * behavior, whatever holds their channels. The playing clip writes under its
 * own name, like a behavior. A writer of a channel another behavior holds
 * isn't stepped and keeps its state, unless it is a reflex. A held channel
 * combines its holder's value with every reflex's. Claim requests are granted
 * in name order. The tick's `do`s are judged after selection, against what it
 * left. A clip picked this tick plays from the next, unless that is a wake
 * tick. The frame lists channels in name order and is frozen, and so are the
 * tick's events. `work` counts the loop iterations the step ran, for the tick
 * budget.
 */
export function step(
  creature: Creature,
  state: EngineState,
  input: StepInput = noInput
): {
  state: EngineState
  frame: Frame
  events: readonly TimedEvent[]
  work: number
} {
  const { skippedTicks } = input
  if (!(Number.isSafeInteger(skippedTicks) && skippedTicks >= 0)) {
    throw new RangeError(
      `Skipped ticks must be a whole number from 0, not ${skippedTicks}.`
    )
  }
  const presence = input.presence ?? state.presence
  const away = presence === "away"
  const now = state.lived + skippedTicks
  const interrupted = input.interrupted === true
  const work = { count: 0 }
  const clips = creature.clips ?? {}
  const cued = state.player.play
  const play =
    (skippedTicks > 0 || interrupted) && cued?.tick === 0 ? undefined : cued
  const writers = inNameOrder(
    play
      ? [...creature.behaviors, clipWriter(play, clips[play.clip]!, work)]
      : creature.behaviors,
    work
  )
  const metas = channelsOf(writers, clips, work)
  const holders = new Map<string, string>()
  for (const { name, claims = [] } of writers) {
    work.count++
    if (Object.hasOwn(state.claims, name)) {
      for (const channel of claims) {
        work.count++
        holders.set(channel, name)
      }
    }
  }

  const shown: Affect = Object.freeze({ ...state.affect.shown })
  const { target, x, y } = state.attention.look
  const looking: Attention = Object.freeze(
    skippedTicks > 0 ? state.attention.given : { target, x, y }
  )
  const {
    state: rhythms,
    breath,
    eyeOpenness,
    eyes,
  } = stepRhythms(state.rhythms, creature, shown, looking, state.tickHz)
  const gaze = Object.freeze({ x: eyes.x, y: eyes.y })
  const opened = stepWork(state.work, input.events, now, work)
  const restarted = input.events.some(({ type }) => {
    work.count++
    return type === "session.start"
  })
  const planned = plannedBy(
    state.babble,
    now,
    { waking: skippedTicks > 0, restarted, interrupted },
    work
  )
  const proposals = new Map<string, number[]>()
  const resting = new Set<string>()
  const requests: [Behavior, number][] = []
  const states = writers.map((behavior) => {
    work.count++
    const { name } = behavior
    const playing = name === play?.clip
    if (!playing && !Object.hasOwn(state.behaviors, name)) {
      throw new Error(`The state has no entry for ${name}.`)
    }
    const before = playing ? play : state.behaviors[name]
    const holding = Object.hasOwn(state.claims, name)
    const writes = Object.keys(behavior.channels)
    const frozen =
      !holding &&
      !behavior.base &&
      writes.some((channel) => {
        work.count++
        return holders.has(channel)
      })
    if (frozen) return [name, before] as const
    const next = behavior.step(before, {
      tickHz: state.tickHz,
      holding,
      affect: shown,
      attention: looking,
      babble: planned,
      breath,
      eyeOpenness,
      gaze,
    })
    for (const channel of Object.keys(next.values)) {
      work.count++
      if (!Object.hasOwn(behavior.channels, channel)) {
        throw new Error(`${name} wrote ${channel}, which it doesn't declare.`)
      }
    }
    let atRest = true
    for (const channel of writes) {
      work.count++
      const value = next.values[channel]
      if (!Number.isFinite(value)) {
        throw new Error(`${name} wrote ${value} to ${channel}.`)
      }
      if (value !== restOf(metas.get(channel)!)) atRest = false
      const holder = holders.get(channel)
      if (holder !== undefined && holder !== name && !behavior.base) continue
      const list = proposals.get(channel)
      if (list) list.push(value as number)
      else proposals.set(channel, [value as number])
    }
    if (atRest) resting.add(name)
    if (next.claim !== undefined) {
      if (!behavior.claims?.length) {
        throw new Error(`${name} asked for a claim but claims nothing.`)
      }
      if (!(Number.isInteger(next.claim) && next.claim > 0)) {
        throw new Error(
          `${name} asked for ${next.claim} ticks. A claim lasts a whole number of ticks, at least one.`
        )
      }
      if (holding) {
        throw new Error(`${name} asked for a claim while holding one.`)
      }
      requests.push([behavior, next.claim])
    }
    return [name, next.state] as const
  })

  // Finds the play here, and leaves it out of the behaviors' states below.
  work.count += 2 * states.length
  const played = states.find(([name]) => name === play?.clip)?.[1] as
    Play | undefined

  const { memory, released, fired } = stepMemory(
    state.memory,
    creature.moments ?? {},
    opened.tracked,
    skippedTicks > 0,
    now,
    state.tickHz,
    work
  )
  const intents: { [V in Intent["verb"]]: Extract<Intent, { verb: V }>[] } = {
    feel: [],
    look: [],
    do: [],
  }
  for (const intent of input.intents) {
    work.count++
    if (!Object.hasOwn(intents, intent.verb)) continue
    const ofVerb: Intent[] = intents[intent.verb]
    ofVerb.push(intent)
  }
  const {
    state: affect,
    felt,
    observed,
  } = stepAffect(
    state.affect,
    characterOf(creature),
    creature.appraisal ?? {},
    creature.intents?.feel ?? [],
    released,
    memory,
    {
      tracked: opened.tracked,
      approvals: { before: state.work.approvals, after: opened.work.approvals },
      intents: intents.feel,
      skippedTicks,
    },
    now,
    state.tickHz,
    work
  )
  const attention = stepAttention(
    state.attention,
    opened.work,
    opened.tracked,
    intents.look,
    creature.intents?.look ?? [],
    {
      wake: skippedTicks > 0,
      interrupted,
      away,
      wasAway: state.presence === "away",
      entered: presence === "here" && state.presence !== "here",
      shown: input.shown,
    },
    now,
    state.tickHz,
    work
  )
  const agent = stepAgent(
    state.agent,
    opened.work,
    opened.tracked,
    {
      speaking: state.attention.speaking,
      speaks: attention.speaking,
      shown: input.shown,
      wake: skippedTicks > 0,
      interrupted,
    },
    now,
    state.tickHz,
    work
  )
  const mixed = new Map([
    ["affect.energy", affect.shown.energy],
    ["affect.pleasantness", affect.shown.pleasantness],
    ...Object.entries(agent.values),
    ["attention.x", gaze.x],
    ["attention.y", gaze.y],
    ["reflex.blink", 1 - eyeOpenness],
    ["reflex.breath", 2 * breath - 1],
  ])
  for (const [channel, meta] of metas) {
    work.count++
    const { combine } = blends[meta.blend]
    const values = proposals.get(channel)
    const value = values
      ? values.reduce((a, b) => {
          work.count++
          return combine(a, b)
        })
      : restOf(meta)
    mixed.set(channel, Math.min(meta.range[1], Math.max(meta.range[0], value)))
  }
  const channels: Record<string, number> = {}
  work.count += mixed.size
  for (const channel of [...mixed.keys()].sort()) {
    work.count++
    channels[channel] = mixed.get(channel)!
  }

  const gap = msToTicks(claimDefaults.gapMs, state.tickHz)
  const gaps = new Map<string, number>()
  for (const [channel, from] of Object.entries(state.released)) {
    work.count++
    if (from > now) gaps.set(channel, from)
  }
  const claims: [string, number][] = []
  const taken = new Set<string>()
  for (const { name, claims: group = [] } of writers) {
    work.count++
    const left = Object.hasOwn(state.claims, name)
      ? state.claims[name]
      : undefined
    if (left === undefined) continue
    if (left <= 1) {
      for (const channel of group) {
        work.count++
        gaps.set(channel, now + gap)
      }
      continue
    }
    claims.push([name, left - 1])
    for (const channel of group) {
      work.count++
      taken.add(channel)
    }
  }
  for (const [{ name, claims: group = [] }, ticks] of requests) {
    work.count++
    const free =
      group.every((channel) => {
        work.count++
        return !taken.has(channel) && (gaps.get(channel) ?? now) <= now
      }) &&
      writers.every((writer) => {
        work.count++
        return (
          writer.base ||
          resting.has(writer.name) ||
          !group.some((channel) => {
            work.count++
            return Object.hasOwn(writer.channels, channel)
          })
        )
      })
    if (!free) continue
    claims.push([name, ticks])
    for (const channel of group) {
      work.count++
      taken.add(channel)
    }
  }

  const free = (clip: string) =>
    keysOf(clips[clip]!).every(([channel]) => {
      work.count++
      return !taken.has(channel)
    })
  const selected = stepSelection(
    state.selection,
    memory,
    creature.pools ?? {},
    fired,
    restarted,
    away,
    (clip) => played === undefined && free(clip),
    now,
    state.tickHz,
    work
  )
  const starting = play?.tick === 0 ? play : undefined
  const { ids } = state.player
  const { pick } = selected
  const reacting =
    pick === undefined
      ? {
          seed: state.player.seed,
          ...(played === undefined ? {} : { play: played }),
        }
      : cue(state.player.seed, pick, sizeOf(felt, clips[pick]!.toward))
  const done = stepDo(
    {
      ...reacting,
      doSeed: state.player.doSeed,
      ids: starting ? ids + 1 : ids,
    },
    selected.memory,
    intents.do,
    creature.intents?.do ?? [],
    clips,
    free,
    { observed, felt },
    opened.work.unanswered.length > 0,
    characterOf(creature).expressiveness,
    now,
    state.tickHz,
    work
  )

  const mouth = "face.mouthOpenness"
  const { play: held } = done.player
  const babbled = creature.babble
    ? stepBabble(
        state.babble,
        done.memory,
        {
          now,
          skippedTicks,
          restarted,
          interrupted,
          away,
          shown: input.shown,
          mouthFree:
            !taken.has(mouth) &&
            !(held && Object.hasOwn(clips[held.clip]!.keys ?? {}, mouth)),
          lift: affect.shown.energy - characterOf(creature).baseline.energy,
        },
        state.tickHz,
        work
      )
    : { babble: state.babble, memory: done.memory, events: noEvents }

  const timeMs = (now * 1000) / state.tickHz
  return {
    state: {
      ...state,
      tick: state.tick + 1,
      lived: now + 1,
      presence,
      rhythms,
      behaviors: Object.fromEntries(
        states.filter(([name]) => name !== play?.clip)
      ),
      claims: Object.fromEntries(claims),
      released: Object.fromEntries(gaps),
      affect,
      memory: babbled.memory,
      selection: selected.selection,
      player: done.player,
      attention: { ...attention, given: looking },
      babble: babbled.babble,
      work: opened.work,
      agent: agent.state,
    },
    frame: Object.freeze({
      tick: state.tick,
      timeMs,
      channels: Object.freeze(channels),
    }),
    // In the order of their producers' names: babble, then player.
    events: starting
      ? Object.freeze([
          ...babbled.events,
          clipEvent(starting, clips[starting.clip]!, ids, timeMs),
        ])
      : babbled.events,
    work: work.count,
  }
}
