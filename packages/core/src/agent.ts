import type { agentChannels } from "@openpet/contract"
import type { ShownText } from "./babble.ts"
import { smoothstep } from "./ease.ts"
import { msToTicks } from "./time.ts"
import type { OpenWork, Tracked } from "./work.ts"

export const agentDefaults = Object.freeze({
  /** Provisional: perception-bound, like an impulse's attack, which must land within frames (PF.Magic, motion-and-feel knowledge). */
  riseMs: 250,
  /** Provisional: Live2D's default fade is 1 s for any size of change, perception-bound (motion-and-feel knowledge). */
  fallMs: 1000,
})

/** What an agent is doing, one at a time: the lowest rank that fits. */
const rankOf = Object.freeze({
  waiting: 0,
  speaking: 1,
  working: 2,
  thinking: 3,
})
type Standing = keyof typeof rankOf

interface Held {
  readonly standing: Standing
  /** It holds it with work or text that is new on this tick. */
  readonly fresh: boolean
}
type Holders = Map<string | undefined, Held>

/** A channel on its way to 0 or 1, or there. */
interface Ease {
  /** The value it leaves from. */
  readonly from: number
  readonly to: 0 | 1
  /** The lived tick of its first step. */
  readonly since: number
  /** On a rise: its standing is over, so it falls once it has risen. */
  readonly over?: true
}

/** @experimental How each `agent.*` channel moves. */
export interface AgentState {
  readonly eases: Readonly<Record<Standing, Ease>>
  /** The user stopped the agent and nothing has started since, so no channel starts a rise. */
  readonly stopped?: true
}

const down: Ease = Object.freeze({ from: 0, to: 0, since: 0 })

export const initialAgent: AgentState = Object.freeze({
  eases: Object.freeze({
    waiting: down,
    speaking: down,
    working: down,
    thinking: down,
  }),
})

/** Keeps the higher of `held` and what `agent` already holds. */
function hold(holders: Holders, agent: string | undefined, held: Held): void {
  const kept = holders.get(agent)
  const above = kept ? rankOf[kept.standing] - rankOf[held.standing] : 1
  if (above > 0 || (above === 0 && held.fresh)) holders.set(agent, held)
}

const starts: ReadonlySet<string> = new Set([
  "turn.started",
  "tool.started",
  "approval.requested",
])
const cuts: ReadonlySet<string> = new Set([
  "session.start",
  "turn.cancelled",
  "tool.cancelled",
])

/**
 * Moves each `agent.*` channel toward 1 while an agent has its standing, and
 * toward 0 otherwise. A rise finishes before the fall, unless a cancel, a
 * `session.start` or, for speaking, an interrupt ended the standing. It reads
 * the tick in order: the interrupt, the events, the text. A standing that began
 * and ended on this tick still gives one rise if it was the highest its agent
 * had and came with something new: not after a skipped gap, and not if a cancel
 * ended it. An approval that short doesn't count at all: nobody was asked.
 */
export function stepAgent(
  state: AgentState,
  open: OpenWork,
  tracked: readonly Tracked[],
  tick: {
    /** Whether a text was open before the tick. */
    readonly speaking: boolean
    /** Whether a text is open after it. */
    readonly speaks: boolean
    readonly shown: readonly ShownText[]
    readonly wake: boolean
    readonly interrupted: boolean
  },
  now: number,
  tickHz: number,
  work: { count: number }
): {
  readonly state: AgentState
  readonly values: Readonly<Record<keyof typeof agentChannels, number>>
} {
  const rise = msToTicks(agentDefaults.riseMs, tickHz)
  const fall = msToTicks(agentDefaults.fallMs, tickHz)
  const valueAt = ({ from, to, since }: Ease, at: number) => {
    const length = to === 1 ? rise : fall
    const taken = at - since + 1
    return taken < length ? from + (to - from) * smoothstep(taken / length) : to
  }

  const pending = new Set(open.approvals)
  let standings = new Set<Standing>(
    (Object.keys(rankOf) as Standing[]).filter(
      (each) => state.eases[each].to === 1 && !state.eases[each].over
    )
  )
  /** The standings whose last end on this tick was a cancel or an interrupt. */
  const cut = new Set<Standing>()
  /** The highest standing each agent had on this tick. */
  const highest: Holders = new Map()
  const read = (
    { turns, tools, approvals }: OpenWork,
    text: Held | undefined,
    cutting: boolean
  ) => {
    work.count += 1 + turns.length + tools.length + approvals.length
    const holders: Holders = new Map()
    for (const approval of approvals) {
      if (approval.at < now || pending.has(approval)) {
        hold(holders, approval.agent, { standing: "waiting", fresh: false })
      }
    }
    // The shown text is the root's, the agent with no id.
    if (text) hold(holders, undefined, text)
    for (const { agent, at, inTurn } of tools) {
      if (inTurn)
        hold(holders, agent, { standing: "working", fresh: at === now })
    }
    for (const { agent, at } of turns) {
      hold(holders, agent, { standing: "thinking", fresh: at === now })
    }
    const before = standings
    standings = new Set()
    for (const [agent, held] of holders) {
      work.count++
      standings.add(held.standing)
      hold(highest, agent, held)
    }
    for (const each of before) {
      if (standings.has(each)) continue
      if (cutting) cut.add(each)
      else cut.delete(each)
    }
  }

  let text: Held | undefined =
    tick.speaking && !tick.interrupted
      ? { standing: "speaking", fresh: false }
      : undefined
  if (tick.interrupted && state.eases.speaking.to === 1) {
    standings.delete("speaking")
    cut.add("speaking")
  }
  let started = false
  for (const { event, duplicate, open: left } of tracked) {
    if (starts.has(event.type) && !duplicate) started = true
    if (event.type === "session.start") text = undefined
    read(left, text, cuts.has(event.type))
  }
  work.count += tick.shown.length
  if (tick.shown.some(({ units }) => units > 0)) {
    started = true
    read(open, { standing: "speaking", fresh: true }, false)
  }
  read(
    open,
    tick.speaks ? { standing: "speaking", fresh: false } : undefined,
    false
  )
  const stopped = !started && (tick.interrupted || state.stopped === true)
  const brief = new Set<Standing>()
  if (!tick.wake) {
    for (const { standing, fresh } of highest.values()) {
      work.count++
      if (fresh) brief.add(standing)
    }
  }

  const next = (standing: Standing): Ease => {
    work.count++
    const before = state.eases[standing]
    const rising = before.to === 1 && now - before.since < rise
    const ease: Ease =
      before.over && !rising
        ? { from: 1, to: 0, since: before.since + rise }
        : before
    const from = valueAt(ease, now - 1)
    if (standings.has(standing)) {
      if (ease.to === 1 && !ease.over) return ease
      if (stopped) return ease
      return ease.over
        ? { from: ease.from, to: 1, since: ease.since }
        : { from, to: 1, since: now }
    }
    if (ease.to === 1) {
      if (standing === "speaking" && tick.interrupted && cut.has(standing)) {
        return { from, to: 0, since: now + 1 }
      }
      if (ease.over) return ease
      return rising && !cut.has(standing)
        ? { ...ease, over: true }
        : { from, to: 0, since: now }
    }
    return brief.has(standing) && !cut.has(standing)
      ? { from, to: 1, since: now, over: true }
      : ease
  }
  const eases = {
    waiting: next("waiting"),
    speaking: next("speaking"),
    working: next("working"),
    thinking: next("thinking"),
  }
  return {
    state: { eases, ...(stopped ? { stopped } : {}) },
    values: {
      "agent.waiting": valueAt(eases.waiting, now),
      "agent.speaking": valueAt(eases.speaking, now),
      "agent.working": valueAt(eases.working, now),
      "agent.thinking": valueAt(eases.thinking, now),
    },
  }
}
