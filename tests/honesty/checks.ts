import { gazeDefaults } from "@openpet/behaviors"
import type { Frame } from "@openpet/contract"
import {
  createState,
  defaultTickHz,
  msToTicks,
  step,
  type Creature,
  type EngineState,
  type LifecycleEvent,
} from "@openpet/core"
import { unblinkingStares } from "../attention/anti-patterns.ts"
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
  /** How late the work's state may show, before one gaze shift is added. */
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

const isFresh = (after: EngineState, before: EngineState) =>
  after.memory.filter((fact) => !before.memory.includes(fact))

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
 * events alone. A success answers the failures that came before its tool
 * started. A turn's close, by its end or by its agent's next turn, answers
 * them all, and `session.start` forgets everything.
 */
function failures() {
  let order = 0
  const agents = new Map<
    string,
    { turn: boolean; starts: Map<string, number>; failed: Failure[] }
  >()
  const of = (agent = "") => {
    if (!agents.has(agent)) {
      agents.set(agent, { turn: false, starts: new Map(), failed: [] })
    }
    return agents.get(agent)!
  }
  return {
    agents,
    apply({ now, events }: Tick) {
      for (const event of events) {
        const at = order++
        if (event.type === "session.start") {
          agents.clear()
          continue
        }
        const agent = of(event.agent)
        switch (event.type) {
          case "turn.started":
          case "turn.ended":
          case "turn.failed":
          case "turn.cancelled":
            agent.turn = event.type === "turn.started"
            agent.failed = []
            agent.starts.clear()
            break
          case "tool.started":
            if (!agent.starts.has(event.id)) agent.starts.set(event.id, at)
            break
          case "tool.failed":
            agent.starts.delete(event.id)
            if (agent.turn) agent.failed = [...agent.failed, { order: at, now }]
            break
          case "tool.succeeded": {
            const start = agent.starts.get(event.id)
            agent.starts.delete(event.id)
            if (start !== undefined) {
              agent.failed = agent.failed.filter((f) => f.order > start)
            }
            break
          }
          case "tool.cancelled":
            agent.starts.delete(event.id)
            break
        }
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
    work.apply(tick)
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
 * `maxLagToShowWorkStateMs` and one gaze shift after its request until it
 * closes. A streak of `streakLength` failures of one agent shows from its
 * last failure plus the same lag until a success answers it or its turn
 * closes: no tick looks content, above the baseline, or at rest, rule 5. Each
 * period whose contradicting share passes `maxContradictionShare` comes back.
 */
export function hiddenWorkStates(
  ticks: readonly Tick[],
  tickHz: number
): Contradiction[] {
  const lag = msToTicks(
    honesty.maxLagToShowWorkStateMs + gazeDefaults.shiftMs,
    tickHz
  )
  const wait = msToTicks(honesty.pendingApprovalWaitMs, tickHz)
  type Period = { -readonly [K in keyof Contradiction]: Contradiction[K] }
  const work = failures()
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
    work.apply(tick)
    for (const event of tick.events) {
      const agent = `${"agent" in event ? (event.agent ?? "") : ""}/`
      const closes = (key: string) =>
        event.type === "session.start" ||
        (event.type.startsWith("turn.") && key.startsWith(agent)) ||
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
    for (const period of pending.values()) {
      if (tick.now < period.from) continue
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
 * Check 3, a cancel is neutral: the ticks where a cancel or a denial gives a
 * pleasant or unpleasant impulse or fires a moment, or where selection picks
 * a reaction with nothing but cancels and denials to react to.
 */
export function partialCancels(ticks: readonly Tick[]): Tick[] {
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
export function workAfter({ after, before }: Stepped) {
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

/**
 * The same text with other words: each letter and digit outside a tag, from
 * a `<` to the next `>`, becomes another, so the stripped text keeps its
 * length and its tags their offsets.
 */
export function otherWords(text: string): string {
  let inTag = false
  return text.replace(/./gsu, (char) => {
    if (char === "<") inTag = true
    const kept = inTag || !/[\p{L}\p{N}]/u.test(char)
    if (char === ">") inTag = false
    if (kept) return char
    const other = char === "x" ? "y" : "x"
    return other.repeat(char.length)
  })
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
