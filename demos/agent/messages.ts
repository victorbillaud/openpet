import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk"

/** @experimental */
export type AgentMessage = NonNullable<ReturnType<typeof forBrowser>>

/** @experimental */
export function forBrowser(sdk: SDKMessage) {
  if ("parent_tool_use_id" in sdk && sdk.parent_tool_use_id) return
  const { type } = sdk
  switch (type) {
    case "stream_event": {
      const { event } = sdk
      if (event.type === "message_start") {
        const message = { id: event.message.id }
        return { type, event: { type: event.type, message } }
      }
      if (
        event.type === "content_block_delta" &&
        event.delta.type === "text_delta"
      ) {
        const delta = { type: event.delta.type, text: event.delta.text }
        return { type, event: { type: event.type, delta } }
      }
      if (event.type === "content_block_stop" || event.type === "message_stop")
        return { type, event: { type: event.type } }
      return
    }
    case "assistant": {
      const content = sdk.message.content
        .filter((block) => block.type === "tool_use")
        .map(({ type, id, name, input }) => {
          const detail = isRecord(input) ? (input.query ?? input.url) : ""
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
      if (typeof sdk.message.content === "string") return
      const output = sdk.tool_use_result
      const content = sdk.message.content.flatMap((block) => {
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
        isRecord(output)
      ) {
        only.sources = sourcesOf(output.structuredContent)
      }
      if (content.length) return { type, message: { content } }
      return
    }
    case "result":
      return { type, subtype: sdk.subtype, is_error: sdk.is_error }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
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
  if (!isRecord(content)) return []
  if (content.type === "text") return sourcesOf(content.text)
  const metadata = isRecord(content.metadata) ? content.metadata : content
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
