import { readFileSync } from "node:fs"
import { query } from "@anthropic-ai/claude-agent-sdk"
import { contractPrompt } from "@openpet/agent-kit"
import nunjucks from "nunjucks"
import { creature } from "../openpet/creature.ts"
import { forBrowser } from "../messages.ts"

const systemPrompt = nunjucks.renderString(
  readFileSync(new URL("./research.njk", import.meta.url), "utf8"),
  { contract: contractPrompt(creature.intents) }
)

/** @experimental */
export async function* research(
  prompt: string,
  abortController: AbortController,
  keys: { anthropic: string; firecrawl: string }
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
          headers: { Authorization: `Bearer ${keys.firecrawl}` },
        },
      },
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        ANTHROPIC_API_KEY: keys.anthropic,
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
