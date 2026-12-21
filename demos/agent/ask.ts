import { createLifecyclePort, type CloseReason } from "@openpet/agent-kit"
import type { Runtime } from "@openpet/core"
import { creature } from "../creature.ts"
import { startTurn } from "./bridge.ts"
import type { AgentMessage } from "./server/messages.ts"
import type { Turn } from "./screen.tsx"

async function* messages(response: Response) {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ""
  while (true) {
    const { value, done } = await reader.read()
    if (done) return
    const frames = (pending + value).split("\n\n")
    pending = frames.pop()!
    for (const frame of frames) {
      const message: AgentMessage | { type: "error" } = JSON.parse(
        frame.slice("data: ".length)
      )
      if (message.type === "error") throw new Error("Query failed")
      yield message
    }
  }
}

function toolName(name: string) {
  const action = name
    .replace(/^mcp__firecrawl__(firecrawl_)?/, "")
    .replaceAll("_", " ")
  return action.charAt(0).toUpperCase() + action.slice(1)
}

/** @experimental */
export function ask(
  runtime: Runtime,
  previous: readonly Turn[],
  question: string,
  update: (turn: Turn) => void
) {
  const controller = new AbortController()
  const sources = new Map<string, Turn["sources"][number]>()
  let turn: Turn = {
    id: crypto.randomUUID(),
    question,
    status: "running",
    parts: [],
    sources: [],
  }
  const port = createLifecyclePort(
    runtime,
    creature.intents,
    (id, { text }) => {
      if (!text) return
      const parts = [...turn.parts]
      const last = parts.at(-1)
      if (last?.type === "text" && last.id === id)
        parts[parts.length - 1] = { ...last, text: last.text + text }
      else parts.push({ type: "text", id, text })
      turn = { ...turn, parts }
      update(turn)
    }
  )
  const bridge = startTurn(port, turn.id)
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

  async function run() {
    const exchanges = previous
      .filter((exchange) => exchange.status === "done")
      .map(({ question, parts }) => ({
        question,
        answer: parts
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("\n"),
      }))
    let reason: CloseReason = "disconnect"
    let failure = "The research request failed. Please try again."
    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ previous: exchanges, question }),
        signal: controller.signal,
      })
      if (response.status === 503)
        failure = "Set both API keys in demos/agent/.env and try again."
      if (response.status === 413)
        failure = "The conversation is too long. Reload to start a new one."
      if (!response.ok) throw new Error("Request rejected")
      for await (const message of messages(response)) {
        if (controller.signal.aborted) return
        bridge.receive(message)
        if (message.type === "stream_event") continue
        if (message.type === "result") {
          const last = turn.parts.at(-1)
          if (message.subtype !== "success" || message.is_error)
            finish("failed", failure)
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
      }
      failure = "The connection closed before the answer finished."
    } catch {
      reason = "error"
    } finally {
      if (!controller.signal.aborted) {
        port.close(reason)
        if (turn.status === "running") finish("failed", failure)
      }
    }
  }
  void run()
  return () => {
    if (turn.status !== "running") return
    controller.abort()
    bridge.stop()
    finish("stopped")
  }
}
