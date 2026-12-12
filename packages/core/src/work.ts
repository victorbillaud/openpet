import type { LifecycleEvent } from "./events.ts"

type Kind = "turn" | "tool" | "approval"

/** @experimental A turn, a tool or an approval the agent stack has open. */
export interface Open {
  /** Missing for the root agent. */
  readonly agent?: string
  readonly id: string
  /** The lived tick it started on. */
  readonly at: number
}

/**
 * @experimental What the agent stack has open, from events alone and with no
 * timer. An agent has at most one open turn.
 */
export interface WorkState {
  readonly turns: readonly Open[]
  readonly tools: readonly Open[]
  readonly approvals: readonly Open[]
}

/** An open entry that closed with no end event of its own. */
export interface Closed extends Open {
  readonly kind: Kind
}

/** One event, as the open work read it. */
export interface Tracked {
  readonly event: LifecycleEvent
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
  const tracked: Tracked[] = []
  for (const event of events) {
    work.count++
    if (event.type === "session.start") {
      lists.turn = []
      lists.tool = []
      lists.approval = []
      tracked.push({ event, duplicate: false, closed: [], turns: 0 })
      continue
    }
    // send rejects unknown types, but step takes its input straight.
    if (!Object.hasOwn(roles, event.type)) continue
    const { agent, id } = event
    const [kind, start] = roles[event.type]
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
    const isOpen = lists[kind].some(matches)
    if (start) {
      if (isOpen) {
        tracked.push({
          event,
          duplicate: true,
          closed,
          turns: lists.turn.length,
        })
        continue
      }
      if (kind === "turn" && lists.turn.some(ofAgent)) {
        drop("turn", ofAgent)
        dropTheAgentsWork()
      }
      lists[kind] = [
        ...lists[kind],
        agent === undefined ? { id, at: now } : { agent, id, at: now },
      ]
    } else if (isOpen) {
      lists[kind] = lists[kind].filter((open) => !matches(open))
      if (kind === "turn") dropTheAgentsWork()
    }
    tracked.push({ event, duplicate: false, closed, turns: lists.turn.length })
  }
  return {
    work: { turns: lists.turn, tools: lists.tool, approvals: lists.approval },
    tracked,
  }
}
