import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk"
import { createLifecyclePort, type CloseReason } from "@openpet/agent-kit"
import type { LifecycleEvent, Runtime } from "@openpet/core"
import type { AgentMessage } from "../messages.ts"
import { creature } from "./creature.ts"

type Message = AgentMessage | SDKMessage

function fromChild(message: Message) {
  return "parent_tool_use_id" in message && message.parent_tool_use_id !== null
}

/** @experimental */
export function startTurn(
  runtime: Runtime,
  turnId: string,
  appendText: (messageId: string, text: string) => void
) {
  const port = createLifecyclePort(
    runtime,
    creature.intents,
    (id, { text }) => {
      if (text) appendText(id, text)
    }
  )
  port.send({ type: "turn.started", id: turnId })

  let closed = false
  let messageId: string | undefined

  function endText() {
    if (messageId !== undefined) port.endText(messageId)
    messageId = undefined
  }

  return {
    receive(message: Message) {
      if (closed) return
      if (message.type === "stream_event") {
        if (fromChild(message)) return
        const { event } = message
        if (event.type === "message_start") {
          messageId = event.message.id
        } else if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta" &&
          messageId !== undefined
        ) {
          port.startText(messageId)
          port.pushText(messageId, event.delta.text)
        } else if (
          event.type === "content_block_stop" &&
          messageId !== undefined
        ) {
          port.endText(messageId)
        } else if (event.type === "message_stop") {
          endText()
        }
        return
      }
      if (message.type === "result") {
        closed = true
        endText()
      }
      for (const event of eventsOf(message, turnId)) port.send(event)
    },

    close(reason: CloseReason) {
      closed = true
      port.close(reason)
    },
  }
}

/** @experimental */
export function eventsOf(message: Message, turnId: string): LifecycleEvent[] {
  if (fromChild(message)) return []
  if (message.type === "result") {
    const failed = message.subtype !== "success" || message.is_error
    return [{ type: failed ? "turn.failed" : "turn.ended", id: turnId }]
  }
  const events: LifecycleEvent[] = []
  if (message.type === "assistant") {
    for (const block of message.message.content) {
      if (block.type === "tool_use")
        events.push({ type: "tool.started", id: block.id })
    }
  } else if (
    message.type === "user" &&
    typeof message.message.content !== "string"
  ) {
    for (const block of message.message.content) {
      if (block.type !== "tool_result") continue
      events.push({
        type: block.is_error ? "tool.failed" : "tool.succeeded",
        id: block.tool_use_id,
      })
    }
  }
  return events
}
