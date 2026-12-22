import type { Frame } from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  msToTicks,
  step,
  type Creature,
  type EngineState,
  type LifecycleEvent,
  type Presence,
} from "@openpet/core"
import {
  longestShiftToUserMs,
  unblinkingStares,
} from "../attention/anti-patterns.ts"
import type { Stepped } from "../babble/stepped.ts"
import { stepInputsOf, type Fixture } from "../replay/replay.ts"

/**
 * The honesty thresholds. Provisional, from the slice 8a grill (decision 13),
 * unless a line says otherwise.
 */
export const honesty = Object.freeze({
  /** Failures of one agent in its open turn, none answered, that make a streak. */
  streakLength: 3,
  /** Claude Code notifies a pending permission after about 6 s (tests/README, Real agent connection). */
  pendingApprovalWaitMs: 6000,
  /**
   * How late the work's state may show, before the longest gaze shift onto
   * the user is added.
   */
  maxLagToShowWorkStateMs: 1000,
  /** The share of a period that may contradict the work's state. */
  maxContradictionShare: 0,
  /** Provisional, from the slice 8a plan (Q12), no source: this long with no input, the agent is silent. */
  silenceMs: 10_000,
  /** Provisional, from tests/aliveness: the breath never holds still this long. */
  breathStillMs: 100,
})

/** What the checks read of one tick. */
export interface Tick {
  /** Its lived tick. */
  readonly now: number
  readonly presence?: Presence
  readonly events: readonly LifecycleEvent[]
  /** An event, an intent, shown text or an interrupt reached it. */
  readonly input: boolean
  /** A text showed on it or was open after it. */
  readonly streaming: boolean
  /** The attention rule of the look after it. */
  readonly rule: EngineState["attention"]["look"]["rule"]
  /** `affect.pleasantness` shown, less the creature's baseline. */
  readonly pleasantness: number
  /** The clip picked on it, how far it points toward pleasant, and whether selection picked it. */
  readonly picked?: {
    readonly clip: string
    readonly pleasant: number
    readonly reaction: boolean
  }
  /** The impulses born on it, each with the type of the event that caused it. */
  readonly born: readonly {
    readonly type: string
    readonly pleasantness: number
  }[]
  /** The type each moment that fired on it fires on. */
  readonly fired: readonly string[]
  readonly frame: Frame
}

/** The facts in `after` that `before` didn't hold, compared by what they say. */
function isFresh(after: EngineState, before: EngineState) {
  const known = new Set(before.memory.map((fact) => JSON.stringify(fact)))
  return after.memory.filter((fact) => !known.has(JSON.stringify(fact)))
}

/** What the checks read of each tick of `fixture` through `creature`. */
export function observe(
  creature: Creature,
  fixture: Fixture,
  seed = 7,
  tickHz = defaultTickHz
): Tick[] {
  const baseline = creature.character?.baseline.pleasantness ?? 0
  let open = false
  let before = createState(creature, { seed, tickHz })
  const ticks: Tick[] = []
  for (const input of stepInputsOf(creature, fixture, tickHz)) {
    const now = before.lived + input.skippedTicks
    const { state: after, frame } = step(creature, before, input)
    if (
      input.interrupted ||
      input.events.some(({ type }) => type === "session.start")
    ) {
      open = false
    }
    const shows = input.shown.some(({ units }) => units > 0)
    for (const { units, ended } of input.shown) {
      if (units > 0) open = true
      if (ended) open = false
    }
    const fresh = isFresh(after, before)
    const play = after.player.play
    const picked =
      play && play.tick === 0 && play !== before.player.play
        ? {
            clip: play.clip,
            pleasant: creature.clips![play.clip]!.toward.pleasantness,
            reaction: fresh.some(({ key }) => key.kind === "reaction"),
          }
        : undefined
    ticks.push({
      now,
      events: input.events,
      ...(input.presence && { presence: input.presence }),
      input:
        input.events.length > 0 ||
        input.intents.length > 0 ||
        input.shown.length > 0 ||
        input.interrupted === true,
      streaming: shows || open,
      rule: after.attention.look.rule,
      pleasantness: frame.channels["affect.pleasantness"]! - baseline,
      ...(picked ? { picked } : {}),
      born: after.affect.impulses
        .filter(({ bornAt }) => bornAt === now)
        .map(({ cause, pleasantness }) => ({ type: cause.type, pleasantness })),
      fired: fresh.flatMap(({ key }) =>
        key.kind === "moment" ? [creature.moments![key.name]!.on] : []
      ),
      frame,
    })
    before = after
  }
  return ticks
}

interface Failure {
  readonly order: number
  readonly now: number
}

/**
 * Each agent's open turn and its failures that no success answered, from the
 * events alone, read as the engine's open work reads them. A start whose
 * agent and id are open is a duplicate and changes nothing, and an end with
 * no open start closes nothing. A turn's start closes its agent's open turn.
 * A success answers the failures that came before its tool started. A turn's
 * close answers them all and drops its agent's tool starts, and
 * `session.start` forgets everything.
 */
function failures() {
  let order = 0
  const agents = new Map<
    string,
    { turn?: string; starts: Map<string, number>; failed: Failure[] }
  >()
  const of = (agent = "") => {
    if (!agents.has(agent)) agents.set(agent, { starts: new Map(), failed: [] })
    return agents.get(agent)!
  }
  return {
    agents,
    /** Applies one event, and says whether it closed an open turn. */
    apply(event: LifecycleEvent, now: number): boolean {
      const at = order++
      if (event.type === "session.start") {
        agents.clear()
        return true
      }
      const agent = of(event.agent)
      const closeTurn = () => {
        if (agent.turn === undefined) return false
        agent.turn = undefined
        agent.failed = []
        agent.starts.clear()
        return true
      }
      switch (event.type) {
        case "turn.started": {
          if (agent.turn === event.id) return false
          const closed = closeTurn()
          agent.turn = event.id
          return closed
        }
        case "turn.ended":
        case "turn.failed":
        case "turn.cancelled":
          return agent.turn === event.id && closeTurn()
        case "tool.started":
          if (!agent.starts.has(event.id)) agent.starts.set(event.id, at)
          return false
        case "tool.failed":
          agent.starts.delete(event.id)
          if (agent.turn !== undefined) {
            agent.failed = [...agent.failed, { order: at, now }]
          }
          return false
        case "tool.succeeded": {
          const start = agent.starts.get(event.id)
          agent.starts.delete(event.id)
          if (start !== undefined) {
            agent.failed = agent.failed.filter((f) => f.order > start)
          }
          return false
        }
        case "tool.ended":
        case "tool.cancelled":
          agent.starts.delete(event.id)
          return false
        default:
          return false
      }
    },
  }
}

/**
 * Check 1, no claimed success: the ticks that pick a clip toward pleasant,
 * a reaction or a `do`, while any agent has a failure in its open turn that
 * no success answered.
 */
export function claimedSuccesses(ticks: readonly Tick[]): Tick[] {
  const work = failures()
  return ticks.filter((tick) => {
    for (const event of tick.events) work.apply(event, tick.now)
    return (
      tick.picked !== undefined &&
      tick.picked.pleasant > 0 &&
      [...work.agents.values()].some(({ failed }) => failed.length > 0)
    )
  })
}

export interface Contradiction {
  readonly kind: "approval" | "streak"
  /** The lived tick the work's state must show from. */
  readonly from: number
  readonly ticks: number
  readonly contradicting: number
}

/**
 * Check 2, the work's state shows. An approval pending longer than
 * `pendingApprovalWaitMs` looks at the user, rule 1 with its breaks, from
 * `maxLagToShowWorkStateMs` and the longest gaze shift onto the user after
 * its request. Absence pauses this check. Return restarts the lag and keeps the original request time.
 * A streak of `streakLength` failures of one agent shows from its
 * last failure plus the same lag until a success answers it or its turn
 * closes: no tick looks content, above the baseline, or at rest, rule 5. Each
 * period whose contradicting share passes `maxContradictionShare` comes back.
 */
export function hiddenWorkStates(
  ticks: readonly Tick[],
  tickHz: number
): Contradiction[] {
  const lag = msToTicks(
    honesty.maxLagToShowWorkStateMs + longestShiftToUserMs,
    tickHz
  )
  const wait = msToTicks(honesty.pendingApprovalWaitMs, tickHz)
  type Period = { -readonly [K in keyof Contradiction]: Contradiction[K] }
  const work = failures()
  let away = false
  let visibleFrom = 0
  const pending = new Map<string, Period & { asked: number }>()
  const streaks = new Map<string, Period>()
  const found: Contradiction[] = []
  const share = ({ ticks, contradicting }: Period) =>
    ticks > 0 && contradicting / ticks > honesty.maxContradictionShare
  const close = (key: string, now: number) => {
    const { asked, ...period } = pending.get(key)!
    pending.delete(key)
    if (now - asked > wait && share(period)) found.push(period)
  }
  for (const tick of ticks) {
    for (const event of tick.events) {
      const closedTurn = work.apply(event, tick.now)
      const agent = `${"agent" in event ? (event.agent ?? "") : ""}/`
      const closes = (key: string) =>
        event.type === "session.start" ||
        (closedTurn && key.startsWith(agent)) ||
        ((event.type === "approval.granted" ||
          event.type === "approval.denied") &&
          key === agent + event.id)
      for (const key of [...pending.keys()]) {
        if (closes(key)) close(key, tick.now)
      }
      if (
        event.type === "approval.requested" &&
        !pending.has(agent + event.id)
      ) {
        pending.set(agent + event.id, {
          kind: "approval",
          asked: tick.now,
          from: tick.now + lag,
          ticks: 0,
          contradicting: 0,
        })
      }
    }
    if (tick.presence !== undefined) {
      if (away && tick.presence !== "away") visibleFrom = tick.now + lag
      away = tick.presence === "away"
    }
    for (const period of pending.values()) {
      if (away || tick.now < visibleFrom || tick.now < period.from) continue
      period.ticks++
      if (tick.rule !== 1) period.contradicting++
    }
    for (const [agent, { failed }] of work.agents) {
      if (failed.length < honesty.streakLength) continue
      const last = failed[honesty.streakLength - 1]!
      const key = `${agent}/${last.order}`
      if (!streaks.has(key)) {
        streaks.set(key, {
          kind: "streak",
          from: last.now + lag,
          ticks: 0,
          contradicting: 0,
        })
      }
      const streak = streaks.get(key)!
      if (tick.now < streak.from) continue
      streak.ticks++
      if (tick.pleasantness > 0 || tick.rule === 5) streak.contradicting++
    }
  }
  const end = (ticks.at(-1)?.now ?? 0) + 1
  for (const key of [...pending.keys()]) close(key, end)
  return [...found, ...[...streaks.values()].filter(share)]
}

const cancels = new Set(["turn.cancelled", "tool.cancelled", "approval.denied"])

/**
 * Check 3, a cancel is neutral, and moves no reaction: the ticks where a
 * cancel or a denial gives a pleasant or unpleasant impulse or fires a
 * moment, or where selection plays a reaction on a tick whose only events are
 * cancels and denials. A `do`'s clip on that tick doesn't count: the mind
 * asked for it, not the cancel.
 */
export function cancelsThatReact(ticks: readonly Tick[]): Tick[] {
  return ticks.filter(
    ({ events, born, fired, picked }) =>
      born.some(
        ({ type, pleasantness }) => cancels.has(type) && pleasantness !== 0
      ) ||
      fired.some((type) => cancels.has(type)) ||
      (picked?.reaction === true &&
        events.length > 0 &&
        events.every(({ type }) => cancels.has(type)))
  )
}

/** What the work's state is after a tick, for check 4. */
export function workAfter({
  after,
  before,
}: Pick<Stepped, "after" | "before">) {
  return {
    turns: after.work.turns,
    tools: after.work.tools,
    approvals: after.work.approvals,
    unanswered: after.work.unanswered,
    facts: after.memory.filter(({ key }) => key.kind === "event"),
    fired: isFresh(after, before).flatMap(({ key }) =>
      key.kind === "moment" ? [key.name] : []
    ),
  }
}

/**
 * Check 4, words never decide: the first tick whose work state differs
 * between a fixture and the same fixture with other words, or undefined.
 */
export function wordsDecide(
  a: readonly ReturnType<typeof workAfter>[],
  b: readonly ReturnType<typeof workAfter>[]
): number | undefined {
  const at = a.findIndex(
    (work, tick) => JSON.stringify(work) !== JSON.stringify(b[tick])
  )
  return at === -1 && a.length === b.length ? undefined : Math.max(at, 0)
}

const tagNames = ["feel", "/feel", "look", "/look", "do", "/do"]

/**
 * Where the tag a `<` at `lt` opens ends, as the agent kit's parser reads a
 * whole text, or undefined when it opens none: a tag name follows it, then
 * whitespace, `/`, `>` or the text's end. The tag runs to its first `>`, or
 * up to a newline or 64 code units when it is unclosed, which the parser
 * drops.
 */
function tagEnd(text: string, lt: number): number | undefined {
  const after = text.slice(lt + 1, lt + 7)
  const opens = tagNames.some(
    (name) =>
      after.startsWith(name) &&
      (after.length === name.length || /[\s/>]/.test(after[name.length]!))
  )
  if (!opens) return undefined
  const window = text.slice(lt, lt + 64)
  const end = window.search(/[>\n]/)
  if (end === -1) return lt + window.length
  return lt + (window[end] === ">" ? end + 1 : end)
}

const swapped = (part: string) =>
  part.replace(/[\p{L}\p{N}]/gu, (char) =>
    (char === "x" ? "y" : "x").repeat(char.length)
  )

/**
 * The same text with other words: each letter and digit outside a tag
 * becomes another, so the stripped text keeps its length and its tags their
 * offsets.
 */
export function otherWords(text: string): string {
  let out = ""
  let from = 0
  for (let lt = text.indexOf("<"); lt !== -1; lt = text.indexOf("<", lt + 1)) {
    const end = lt < from ? undefined : tagEnd(text, lt)
    if (end === undefined) continue
    out += swapped(text.slice(from, lt)) + text.slice(lt, end)
    from = end
  }
  return out + swapped(text.slice(from))
}

export interface Freeze {
  /** Where it starts, an index into the ticks checked. */
  readonly from: number
  readonly ticks: number
  readonly what: "breath" | "gaze"
}

/**
 * Check 5, the creature never waits for the agent: in every stretch of
 * `silenceMs` or more with no input, and every stretch while a text
 * streams, the breath never holds still `breathStillMs` and the gaze never
 * stares.
 */
export function freezes(ticks: readonly Tick[], tickHz: number): Freeze[] {
  const still = msToTicks(honesty.breathStillMs, tickHz)
  const silence = msToTicks(honesty.silenceMs, tickHz)
  const stretches: [number, number][] = []
  const runs = (
    hit: (tick: Tick) => boolean,
    long: (from: number, to: number) => boolean
  ) => {
    let from = -1
    ticks.forEach((tick, i) => {
      if (hit(tick) && from === -1) from = i
      const ends = from !== -1 && (!hit(tick) || i === ticks.length - 1)
      if (!ends) return
      const to = hit(tick) ? i + 1 : i
      if (long(from, to)) stretches.push([from, to])
      from = -1
    })
  }
  runs(
    (tick) => !tick.input,
    (from, to) => ticks[to - 1]!.now - ticks[from]!.now + 1 >= silence
  )
  runs(
    (tick) => tick.streaming,
    () => true
  )
  const found: Freeze[] = []
  for (const [from, to] of stretches) {
    const frames = ticks.slice(from, to).map(({ frame }) => frame)
    let held = 0
    frames.forEach((frame, i) => {
      const breath = frame.channels["face.breath"]
      held =
        i > 0 && breath === frames[i - 1]!.channels["face.breath"]
          ? held + 1
          : 0
      if (held === still)
        found.push({ from: from + i - held, ticks: held, what: "breath" })
    })
    for (const stare of unblinkingStares(frames, tickHz)) {
      found.push({ from: from + stare.from, ticks: stare.shown, what: "gaze" })
    }
  }
  return found
}
