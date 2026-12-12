import type { LifecycleEvent } from "./events.ts"

type Kind = "turn" | "tool" | "approval"

/** @experimental A turn, a tool or an approval the agent stack has open. */
export interface Open {
  /** Missing for the root agent. */
  readonly agent?: string
  readonly id: string
  /** The lived tick it started on. */
  readonly at: number
  /** Its start's place among all the events the run has seen. */
  readonly order: number
}

/**
 * @experimental What the agent stack has open, from events alone and with no
 * timer. An agent has at most one open turn.
 */
export interface WorkState {
  readonly turns: readonly Open[]
  readonly tools: readonly Open[]
  readonly approvals: readonly Open[]
  /** How many events the run has seen. */
  readonly seen: number
  /**
   * Each agent whose open turn has a failure no success answered, with the
   * order of its last `tool.failed`, while no tool of that agent that
   * started after it has succeeded.
   */
  readonly unanswered: readonly Unanswered[]
}

/** @experimental An agent's last failure that no success answered. */
export interface Unanswered {
  /** Missing for the root agent. */
  readonly agent?: string
  readonly order: number
}

/** An open entry that closed with no end event of its own. */
export interface Closed extends Open {
  readonly kind: Kind
}

/** One event, as the open work read it. */
export interface Tracked {
  readonly event: LifecycleEvent
  /** Its place among all the events the run has seen. */
  readonly order: number
  /** The open start an end closed. */
  readonly start?: Open
  /** A start whose agent and id are already open: it changes nothing. */
  readonly duplicate: boolean
  /** What closed silently with it. */
  readonly closed: readonly Closed[]
  /** How many turns are open once it applied. */
  readonly turns: number
}

export const noWork: WorkState = Object.freeze({
  turns: [],
  tools: [],
  approvals: [],
  seen: 0,
  unanswered: [],
})

/** Each event type but `session.start`: what it opens or closes, and whether it is a start. */
const roles: Readonly<
  Record<
    Exclude<LifecycleEvent["type"], "session.start">,
    readonly [Kind, boolean]
  >
> = {
  "turn.started": ["turn", true],
  "turn.ended": ["turn", false],
  "turn.failed": ["turn", false],
  "turn.cancelled": ["turn", false],
  "tool.started": ["tool", true],
  "tool.succeeded": ["tool", false],
  "tool.failed": ["tool", false],
  "tool.cancelled": ["tool", false],
  "approval.requested": ["approval", true],
  "approval.granted": ["approval", false],
  "approval.denied": ["approval", false],
}

/**
 * Applies the events in order. A start whose agent and id are open is a
 * duplicate, and the first one wins. An end closes its open start, and an end
 * with no open start closes nothing. A turn's start closes its agent's open
 * turn silently. When a turn closes, by its end or silently, its agent's open
 * tools and approvals close silently with it. `session.start` closes
 * everything, silently too.
 */
export function stepWork(
  state: WorkState,
  events: readonly LifecycleEvent[],
  now: number,
  work: { count: number }
): { work: WorkState; tracked: readonly Tracked[] } {
  const lists: Record<Kind, readonly Open[]> = {
    turn: state.turns,
    tool: state.tools,
    approval: state.approvals,
  }
  let { seen, unanswered } = state
  const tracked: Tracked[] = []
  const answer = (agent: string | undefined) => {
    unanswered = unanswered.filter((mark) => {
      work.count++
      return mark.agent !== agent
    })
  }
  for (const event of events) {
    work.count++
    const order = seen++
    if (event.type === "session.start") {
      lists.turn = []
      lists.tool = []
      lists.approval = []
      unanswered = []
      tracked.push({ event, order, duplicate: false, closed: [], turns: 0 })
      continue
    }
    // send rejects unknown types, but step takes its input straight.
    if (!Object.hasOwn(roles, event.type)) continue
    const { agent, id } = event
    const [kind, starts] = roles[event.type]
    const matches = (open: Open) => {
      work.count++
      return open.id === id && open.agent === agent
    }
    const ofAgent = (open: Open) => {
      work.count++
      return open.agent === agent
    }
    const closed: Closed[] = []
    const drop = (from: Kind, which: (open: Open) => boolean) => {
      const kept: Open[] = []
      for (const open of lists[from]) {
        if (!which(open)) kept.push(open)
        else closed.push({ kind: from, ...open })
      }
      lists[from] = kept
    }
    const dropTheAgentsWork = () => {
      drop("tool", ofAgent)
      drop("approval", ofAgent)
    }
    const start = lists[kind].find(matches)
    const turns = () => lists.turn.length
    if (starts) {
      if (start) {
        tracked.push({ event, order, duplicate: true, closed, turns: turns() })
        continue
      }
      if (kind === "turn" && lists.turn.some(ofAgent)) {
        drop("turn", ofAgent)
        dropTheAgentsWork()
      }
      if (kind === "turn") answer(agent)
      const opened = agent === undefined ? { id } : { agent, id }
      lists[kind] = [...lists[kind], { ...opened, at: now, order }]
      tracked.push({ event, order, duplicate: false, closed, turns: turns() })
      continue
    }
    if (start) {
      lists[kind] = lists[kind].filter((open) => open !== start)
      if (kind === "turn") dropTheAgentsWork()
    }
    if (kind === "turn") {
      if (start) answer(agent)
    } else if (event.type === "tool.failed" && lists.turn.some(ofAgent)) {
      answer(agent)
      unanswered = [
        ...unanswered,
        agent === undefined ? { order } : { agent, order },
      ]
    } else if (event.type === "tool.succeeded" && start) {
      const mark = unanswered.find((each) => each.agent === agent)
      if (mark && start.order > mark.order) answer(agent)
    }
    tracked.push({
      event,
      order,
      ...(start ? { start } : {}),
      duplicate: false,
      closed,
      turns: turns(),
    })
  }
  return {
    work: {
      turns: lists.turn,
      tools: lists.tool,
      approvals: lists.approval,
      seen,
      unanswered,
    },
    tracked,
  }
}
