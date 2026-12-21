import type {
  SDKMessage,
  SDKResultMessage,
} from "@anthropic-ai/claude-agent-sdk"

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

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function sourcesOf(content: unknown): { url: string; title: string }[] {
  if (Array.isArray(content)) return content.flatMap(sourcesOf)
  if (typeof content === "string") {
    let result: unknown
    try {
      result = JSON.parse(content)
    } catch {
      return []
    }
    return sourcesOf(result)
  }
  if (!record(content)) return []
  if (content.type === "text") return sourcesOf(content.text)
  const metadata = record(content.metadata) ? content.metadata : content
  const address = content.url ?? metadata.sourceURL ?? metadata.url
  const url = typeof address === "string" && URL.parse(address)
  if (
    url &&
    ["http:", "https:"].includes(url.protocol) &&
    !url.username &&
    !url.password
  ) {
    const title = content.title ?? metadata.title
    return [
      {
        url: url.href,
        title: typeof title === "string" && title.trim() ? title : url.hostname,
      },
    ]
  }
  return [content.data, content.web, content.news, content.links].flatMap(
    sourcesOf
  )
}

/** @experimental */
export function forBrowser(message: SDKMessage): AgentMessage | undefined {
  if ("parent_tool_use_id" in message && message.parent_tool_use_id) return
  const { type } = message
  switch (type) {
    case "stream_event": {
      const { event } = message
      if (event.type === "message_start")
        return {
          type,
          event: { type: event.type, message: { id: event.message.id } },
        }
      if (
        event.type === "content_block_delta" &&
        event.delta.type === "text_delta"
      )
        return {
          type,
          event: {
            type: event.type,
            delta: { type: "text_delta", text: event.delta.text },
          },
        }
      if (event.type === "message_stop")
        return { type, event: { type: event.type } }
      return
    }
    case "assistant": {
      const content = message.message.content
        .filter((block) => block.type === "tool_use")
        .map(({ type, id, name, input }) => {
          const detail = record(input) ? (input.query ?? input.url) : undefined
          return {
            type,
            id,
            name,
            detail: typeof detail === "string" ? detail : "",
          }
        })
      if (content.length) return { type, message: { content } }
      return
    }
    case "user": {
      if (typeof message.message.content === "string") return
      const output = message.tool_use_result
      const content = message.message.content.flatMap((block) => {
        if (block.type !== "tool_result") return []
        const { type, tool_use_id, is_error } = block
        const sources = is_error ? [] : sourcesOf(block.content)
        return [{ type, tool_use_id, is_error, sources }]
      })
      const only = content[0]
      if (
        content.length === 1 &&
        only &&
        !only.is_error &&
        !only.sources.length &&
        record(output)
      ) {
        only.sources = sourcesOf(output.structuredContent)
      }
      if (content.length) return { type, message: { content } }
      return
    }
    case "result":
      return { type, subtype: message.subtype, is_error: message.is_error }
  }
}
