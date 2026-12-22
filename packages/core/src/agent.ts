import type { agentChannels } from "@openpet/contract"
import type { ShownText } from "./babble.ts"
import { smoothstep } from "./ease.ts"
import { msToTicks } from "./time.ts"
import type { Closed, Open, OpenTool, Tracked, WorkState } from "./work.ts"

export const agentDefaults = Object.freeze({
  /** Provisional: perception-bound, like an impulse's attack, which must land within frames (PF.Magic, motion-and-feel knowledge). */
  riseMs: 250,
  /** Provisional: Live2D's default fade is 1 s for any size of change, perception-bound (motion-and-feel knowledge). */
  fallMs: 1000,
})

/** What an agent is doing, one at a time. */
type Standing = "waiting" | "speaking" | "working" | "thinking"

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

/** The standings at least one agent has. Each agent has the first it qualifies for. */
function standingsOf(
  turns: readonly Open[],
  tools: readonly OpenTool[],
  approvals: readonly Open[],
  text: boolean,
  work: { count: number }
): Record<Standing, boolean> {
  const placed = new Set<string | undefined>()
  /** Whether one of `agents` has no standing yet. */
  const place = (agents: readonly { readonly agent?: string }[]) => {
    const before = placed.size
    for (const { agent } of agents) {
      work.count++
      placed.add(agent)
    }
    return placed.size > before
  }
  work.count += tools.length
  return {
    waiting: place(approvals),
    // The shown text is the root's, the agent with no id.
    speaking: place(text ? [{}] : []),
    working: place(tools.filter(({ inTurn }) => inTurn)),
    thinking: place(turns),
  }
}

const starts: ReadonlySet<string> = new Set([
  "turn.started",
  "tool.started",
  "approval.requested",
])
const cancels: ReadonlySet<string> = new Set([
  "turn.cancelled",
  "tool.cancelled",
])

/**
 * Moves each `agent.*` channel toward 1 while an agent has its standing, and
 * toward 0 otherwise. A rise finishes before the fall, unless a cancel, a
 * `session.start` or, for speaking, an interrupt ended the standing. A tool, a
 * text or a turn that opened and closed on this tick gives one rise if it
 * would have been its agent's standing: not after a skipped gap, and not if a
 * cancel closed it. An approval that short gives none, since nobody was asked.
 */
export function stepAgent(
  state: AgentState,
  open: WorkState,
  tracked: readonly Tracked[],
  tick: {
    /** Whether a text is open once the tick's text applied. */
    readonly text: boolean
    readonly shown: readonly ShownText[]
    readonly wake: boolean
    readonly interrupted: boolean
    readonly restarted: boolean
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

  work.count += tick.shown.length
  const said = tick.shown.some(({ units }) => units > 0)
  let started = said
  const cancelled = new Set<Closed["kind"]>()
  const brief: Closed[] = []
  for (const { event, start, closed, duplicate } of tracked) {
    work.count++
    if (starts.has(event.type) && !duplicate) started = true
    for (const each of start ? [start, ...closed] : closed) {
      work.count++
      if (cancels.has(event.type)) cancelled.add(each.kind)
      else if (each.at === now && !tick.wake) brief.push(each)
    }
  }
  const stopped = !started && (tick.interrupted || state.stopped === true)

  const { turns, tools, approvals } = open
  const standings = standingsOf(turns, tools, approvals, tick.text, work)
  const briefly = standingsOf(
    [...turns, ...brief.filter(({ kind }) => kind === "turn")],
    [...tools, ...brief.filter(({ kind }) => kind === "tool")],
    approvals,
    tick.text || (said && !tick.wake),
    work
  )

  const next = (standing: Standing, kind?: Closed["kind"]): Ease => {
    work.count++
    const before = state.eases[standing]
    const rising = before.to === 1 && now - before.since < rise
    const ease: Ease =
      before.over && !rising
        ? { from: 1, to: 0, since: before.since + rise }
        : before
    const from = valueAt(ease, now - 1)
    if (standings[standing]) {
      if (ease.to === 1 && !ease.over) return ease
      if (stopped) return ease
      return ease.over
        ? { from: ease.from, to: 1, since: ease.since }
        : { from, to: 1, since: now }
    }
    if (ease.to === 1) {
      if (standing === "speaking" && tick.interrupted) {
        return { from, to: 0, since: now + 1 }
      }
      if (ease.over) return ease
      const turnsAround = tick.restarted || (kind && cancelled.has(kind))
      return rising && !turnsAround
        ? { ...ease, over: true }
        : { from, to: 0, since: now }
    }
    return briefly[standing] ? { from, to: 1, since: now, over: true } : ease
  }
  const eases = {
    waiting: next("waiting", "approval"),
    speaking: next("speaking"),
    working: next("working", "tool"),
    thinking: next("thinking", "turn"),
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
