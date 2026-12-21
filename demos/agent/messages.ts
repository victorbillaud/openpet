import type { SDKResultMessage } from "@anthropic-ai/claude-agent-sdk"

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
