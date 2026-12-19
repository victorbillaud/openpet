import type {
  SDKMessage,
  SDKResultMessage,
} from "@anthropic-ai/claude-agent-sdk"
import type { LifecyclePort } from "@openpet/agent-kit"
import type { LifecycleEvent } from "@openpet/core"

interface ToolUse {
  type: "tool_use"
  id: string
  name: string
  detail: string
}

interface ToolResult {
  type: "tool_result"
  tool_use_id: string
  is_error?: boolean
  sources: readonly { url: string; title: string }[]
}

/** @experimental */
export type AgentMessage =
  | { type: "assistant"; message: { content: readonly ToolUse[] } }
  | { type: "user"; message: { content: readonly ToolResult[] } }
  | {
      type: "stream_event"
      event:
        | { type: "message_start"; message: { id: string } }
        | {
            type: "content_block_delta"
            delta: { type: "text_delta"; text: string }
          }
        | { type: "message_stop" }
    }
  | Pick<SDKResultMessage, "type" | "subtype" | "is_error">

type Message = AgentMessage | SDKMessage

function fromChild(message: Message) {
  return "parent_tool_use_id" in message && message.parent_tool_use_id !== null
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

/** @experimental */
export function startTurn(port: LifecyclePort, turnId: string) {
  port.send({ type: "turn.started", id: turnId })
  let closed = false
  let messageId: string | undefined
  const endText = () => {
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
          port.startText(messageId)
        } else if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta" &&
          messageId !== undefined
        ) {
          port.pushText(messageId, event.delta.text)
        } else if (event.type === "message_stop") {
          endText()
        }
        return
      }
      if (message.type === "result") {
        closed = true
        endText()
      }
      for (const event of eventsOf(message, turnId)) {
        if (event.type === "tool.started") endText()
        port.send(event)
      }
    },
    stop() {
      if (closed) return
      closed = true
      port.close("abort")
    },
  }
}
