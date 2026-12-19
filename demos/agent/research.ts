import { readFileSync } from "node:fs"
import { query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk"
import { contractPrompt } from "@openpet/agent-kit"
import nunjucks from "nunjucks"
import { creature } from "../creature.ts"
import type { AgentMessage } from "./bridge.ts"

const systemPrompt = nunjucks.renderString(
  readFileSync(new URL("./research.njk", import.meta.url), "utf8"),
  { contract: contractPrompt(creature.intents) }
)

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

function forBrowser(message: SDKMessage): AgentMessage | undefined {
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

/** @experimental */
export async function* research(
  prompt: string,
  abortController: AbortController,
  anthropicKey: string,
  firecrawlKey: string
) {
  const messages = query({
    prompt,
    options: {
      model: "claude-sonnet-5-5",
      systemPrompt,
      verbatimPrompts: true,
      includePartialMessages: true,
      persistSession: false,
      settingSources: [],
      skills: [],
      tools: [],
      permissionMode: "dontAsk",
      strictMcpConfig: true,
      allowedTools: ["mcp__firecrawl__*"],
      mcpServers: {
        firecrawl: {
          type: "http",
          url: "https://mcp.firecrawl.dev/v2/mcp",
          headers: { Authorization: `Bearer ${firecrawlKey}` },
        },
      },
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        ANTHROPIC_API_KEY: anthropicKey,
        ENABLE_TOOL_SEARCH: "false",
      },
      abortController,
    },
  })
  for await (const message of messages) {
    if (
      message.type === "system" &&
      message.subtype === "init" &&
      message.mcp_servers.some(
        (server) => server.status === "failed" || server.status === "needs-auth"
      )
    ) {
      throw new Error("Firecrawl could not connect.")
    }
    const part = forBrowser(message)
    if (part) yield part
  }
}
