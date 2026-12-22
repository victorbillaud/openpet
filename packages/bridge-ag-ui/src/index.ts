import type { CloseReason, LifecyclePort } from "@openpet/agent-kit"
import { transitions, type Phase } from "./table.ts"

/** A returned call may still fail once. A retired one says nothing more. */
type Calls = Map<string, "open" | "returned" | "retired">
type Fields = Record<string, unknown>
const object = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null
const id = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0
const records = (value: unknown): Fields[] =>
  Array.isArray(value) ? value.filter(object) : []
const denied = (payload: unknown) =>
  object(payload) && payload.approved === false

function column({ type, outcome }: Fields): keyof typeof transitions {
  if (type === "RUN_FINISHED" && outcome !== undefined) {
    if (!object(outcome)) return "other"
    if (outcome.type === "interrupt") return "interrupt"
    if (outcome.type !== "success") return "other"
  }
  if (!id(type) || type === "interrupt" || !Object.hasOwn(transitions, type))
    return "other"
  return type as keyof typeof transitions
}

/**
 * @experimental Feed an ordered stream for one thread, including resumed runs.
 * Supply the actual RunAgentInput on RUN_STARTED if the producer omits it.
 */
export async function bridgeAgUi(
  port: LifecyclePort,
  stream: Iterable<unknown> | AsyncIterable<unknown>,
  {
    isDenied = denied,
  }: { readonly isDenied?: (payload: unknown) => boolean } = {}
): Promise<void> {
  let phase: Phase = "idle"
  let thread: string | undefined
  let foreign = false
  let turn = ""
  let run = ""
  let message: string | undefined
  const runs = new Set<string>()
  const children = new Map<string, "open" | "closed">()
  const assistants = new Map<string, string | undefined>()
  const pending = new Map<string, string | undefined>()
  const tools = new Map<string | undefined, Calls>()
  /** Every agent that ever had each call id, earlier turns included. */
  const callers = new Map<string, Set<string | undefined>>()

  const finishText = () => {
    if (message !== undefined) port.endText(message)
    message = undefined
  }
  const retire = (agent: string) => {
    const calls = tools.get(agent)
    calls?.forEach((_, key) => calls.set(key, "retired"))
  }
  const remember = (messageId: string, agent: string | undefined) => {
    if (assistants.has(messageId)) return assistants.get(messageId) === agent
    assistants.set(messageId, agent)
    return true
  }
  /**
   * Reports that a call returned or failed. `agent` says who ran the tool,
   * which may not be who called it. So the call is that agent's if it ever had
   * the id, or else the only agent's that did. An earlier turn's call says
   * nothing, and still counts, so its error never moves to another agent.
   */
  const settle = (
    key: string,
    agent: string | undefined,
    type: "tool.ended" | "tool.failed"
  ) => {
    const had = callers.get(key)
    if (!had || (had.size > 1 && !had.has(agent))) return
    const owner = had.has(agent) ? agent : [...had][0]
    const calls = tools.get(owner)
    const state = calls?.get(key)
    if (state !== "open" && !(state === "returned" && type === "tool.failed"))
      return
    calls?.set(key, type === "tool.ended" ? "returned" : "retired")
    port.send({ type, id: key, ...(owner ? { agent: owner } : {}) })
  }
  const messages = (value: unknown) => {
    for (const result of records(value)) {
      const { role, toolCallId, error, subagentRunId: agent } = result
      if (agent !== undefined && !id(agent)) continue
      if (role === "assistant" && id(result.id)) remember(result.id, agent)
      if (role !== "tool" || !id(toolCallId)) continue
      settle(
        toolCallId,
        agent,
        typeof error === "string" ? "tool.failed" : "tool.ended"
      )
    }
  }

  const answer = (resume: unknown) => {
    for (const { interruptId, status, payload } of records(resume)) {
      if (!id(interruptId) || !pending.has(interruptId)) continue
      if (status !== "resolved" && status !== "cancelled") continue
      const owner = pending.get(interruptId)
      pending.delete(interruptId)
      port.send({
        type:
          status === "cancelled" || isDenied(payload)
            ? "approval.denied"
            : "approval.granted",
        id: interruptId,
        ...(owner ? { agent: owner } : {}),
      })
    }
  }

  let reason: CloseReason = "disconnect"
  try {
    for await (const event of stream) {
      if (!object(event)) continue
      const {
        type,
        threadId,
        runId,
        subagentRunId: agent,
        messageId,
        toolCallId,
        input,
        outcome,
      } = event
      if (type === "RUN_STARTED") {
        if (!id(threadId) || !id(runId)) continue
        thread ??= threadId
        foreign = threadId !== thread
      } else if (foreign && (type === "RUN_FINISHED" || type === "RUN_ERROR")) {
        foreign = false
        continue
      }
      if (foreign || (threadId !== undefined && threadId !== thread)) continue
      if (type === "RUN_FINISHED" && (threadId !== thread || runId !== run))
        continue
      if (agent !== undefined && !id(agent)) continue
      const action = transitions[column(event)][phase]
      switch (action) {
        case "ignore":
          break
        case "start":
        case "resume": {
          if (!id(runId) || runs.has(runId)) break
          run = runId
          phase = "running"
          if (action === "start") {
            runs.clear()
            turn = run
            pending.clear()
            tools.clear()
            assistants.clear()
            children.clear()
            port.send({ type: "turn.started", id: turn })
          }
          runs.add(run)
          if (
            object(input) &&
            (input.threadId === undefined || input.threadId === thread) &&
            (input.runId === undefined || input.runId === run)
          ) {
            if (action === "resume") answer(input.resume)
            messages(input.messages)
          }
          break
        }
        case "pause": {
          if (!object(outcome)) break
          const interrupts = records(outcome.interrupts)
          if (!interrupts.some((each) => id(each.id))) break
          finishText()
          phase = "waiting"
          for (const { id: key, subagentRunId } of interrupts) {
            if (!id(key) || pending.has(key)) continue
            const owner =
              id(subagentRunId) && children.get(subagentRunId) === "open"
                ? subagentRunId
                : undefined
            pending.set(key, owner)
            port.send({
              type: "approval.requested",
              id: key,
              ...(owner ? { agent: owner } : {}),
            })
          }
          break
        }
        case "fail":
          port.close("error")
          children.clear()
          message = undefined
          phase = "idle"
          break
        case "end":
          finishText()
          port.send({ type: "turn.ended", id: turn })
          phase = "idle"
          break
        case "turn.started":
        case "turn.ended":
        case "turn.failed": {
          if (!agent) break
          const previous = children.get(agent)
          if (action === "turn.started") {
            if (previous === "open") break
            if (previous === "closed") retire(agent)
            children.set(agent, "open")
          } else {
            retire(agent)
            children.set(agent, "closed")
            if (previous !== "open") break
          }
          port.send({ type: action, id: agent, agent })
          break
        }
        case "tool": {
          if (!id(toolCallId)) break
          const parent = event.parentMessageId
          let owner = agent
          if (id(parent) && assistants.has(parent)) {
            owner = assistants.get(parent)
            if (agent !== undefined && owner !== agent) break
          }
          const calls: Calls = tools.get(owner) ?? new Map()
          if (calls.has(toolCallId)) break
          calls.set(toolCallId, "open")
          tools.set(owner, calls)
          callers.set(
            toolCallId,
            (callers.get(toolCallId) ?? new Set()).add(owner)
          )
          port.send({
            type: "tool.started",
            id: toolCallId,
            ...(owner ? { agent: owner } : {}),
          })
          break
        }
        case "result":
          if (id(toolCallId)) settle(toolCallId, agent, "tool.ended")
          break
        case "messages":
          messages(event.messages)
          break
        case "startText":
          if (
            id(messageId) &&
            (event.role === "assistant" || event.role === undefined) &&
            remember(messageId, agent) &&
            !agent
          ) {
            message = messageId
            port.startText(message)
          }
          break
        case "pushText":
          if (!agent && id(messageId) && typeof event.delta === "string")
            port.pushText(messageId, event.delta)
          break
        case "endText":
          if (!agent && messageId === message) finishText()
          break
      }
    }
  } catch (error) {
    reason = object(error) && error.name === "AbortError" ? "abort" : "error"
    throw error
  } finally {
    try {
      port.close(reason)
    } catch (closeError) {
      // A transport or processing error is already on its way to the caller.
      if (reason === "disconnect") throw closeError
    }
  }
}
