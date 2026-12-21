import { createIntentParser } from "@openpet/agent-kit"
import type { AgentMessage } from "../server/messages.ts"

/** @experimental */
export type ToolCall = {
  readonly type: "tool"
  readonly id: string
  readonly name: string
  readonly detail: string
  readonly state: "running" | "succeeded" | "failed" | "cancelled"
}

/** @experimental */
export type Turn = {
  readonly id: string
  readonly question: string
  readonly parts: readonly (
    | { readonly type: "text"; readonly id: string; readonly text: string }
    | ToolCall
  )[]
  readonly sources: readonly { readonly url: string; readonly title: string }[]
  readonly status: "running" | "done" | "failed" | "stopped"
  readonly error?: string
}

/** @experimental */
export function createReply(question: string, update: (turn: Turn) => void) {
  const sources = new Map<string, Turn["sources"][number]>()
  let turn: Turn = {
    id: crypto.randomUUID(),
    question,
    status: "running",
    parts: [],
    sources: [],
  }
  update(turn)

  function finish(status: Exclude<Turn["status"], "running">, error?: string) {
    const parts = turn.parts.map((part) =>
      part.type === "tool" && part.state === "running"
        ? { ...part, state: "cancelled" as const }
        : part
    )
    turn = { ...turn, parts, status, error }
    update(turn)
  }

  return {
    id: turn.id,
    get running() {
      return turn.status === "running"
    },

    appendText(id: string, text: string) {
      const parts = [...turn.parts]
      const last = parts.at(-1)
      if (last?.type === "text" && last.id === id)
        parts[parts.length - 1] = { ...last, text: last.text + text }
      else parts.push({ type: "text", id, text })
      turn = { ...turn, parts }
      update(turn)
    },

    receive(message: Exclude<AgentMessage, { type: "stream_event" }>) {
      if (message.type === "result") {
        const last = turn.parts.at(-1)
        if (message.subtype !== "success" || message.is_error) finish("failed")
        else if (last?.type !== "text" || !last.text.trim())
          finish("failed", "No answer came through. Please try again.")
        else finish("done")
        return
      }
      let parts = [...turn.parts]
      if (message.type === "assistant") {
        for (const { id, name, detail } of message.message.content)
          parts.push({
            type: "tool",
            id,
            name: toolName(name),
            detail,
            state: "running",
          })
      } else {
        for (const result of message.message.content) {
          for (const source of result.sources) sources.set(source.url, source)
          parts = parts.map((part) =>
            part.type === "tool" && part.id === result.tool_use_id
              ? { ...part, state: result.is_error ? "failed" : "succeeded" }
              : part
          )
        }
      }
      turn = { ...turn, parts, sources: [...sources.values()] }
      update(turn)
    },
    finish,
  }
}

function toolName(name: string) {
  const action = name
    .replace(/^mcp__firecrawl__(firecrawl_)?/, "")
    .replaceAll("_", " ")
  return action.charAt(0).toUpperCase() + action.slice(1)
}

/** @experimental */
export function labelText(text: string) {
  if (!text.includes("<")) return text
  const parser = createIntentParser()
  return parser.push(text).text + parser.end().text
}
