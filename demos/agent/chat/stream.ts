import type { AgentMessage } from "../server/messages.ts"
import type { Turn } from "./conversation.ts"

/** @experimental */
export class RequestError extends Error {}

/** @experimental */
export async function* stream(
  previous: readonly Turn[],
  question: string,
  signal: AbortSignal
) {
  const exchanges = previous
    .filter((exchange) => exchange.status === "done")
    .map(({ question, parts }) => ({
      question,
      answer: parts
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("\n"),
    }))

  const response = await fetch("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ previous: exchanges, question }),
    signal,
  })
  if (response.status === 503)
    throw new RequestError(
      "Set both API keys in demos/agent/.env and try again."
    )
  if (response.status === 413)
    throw new RequestError(
      "The conversation is too long. Reload to start a new one."
    )
  if (!response.ok) throw new Error("Request rejected")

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
