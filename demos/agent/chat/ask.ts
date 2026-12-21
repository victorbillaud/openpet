import type { CloseReason } from "@openpet/agent-kit"
import type { Runtime } from "@openpet/core"
import { startTurn } from "../openpet/bridge.ts"
import { createReply, type Turn } from "./conversation.ts"
import { RequestError, stream } from "./stream.ts"

/** @experimental */
export function ask(
  runtime: Runtime,
  previous: readonly Turn[],
  question: string,
  update: (turn: Turn) => void
) {
  const request = new AbortController()
  const reply = createReply(question, update)
  const turn = startTurn(runtime, reply.id, reply.appendText)

  async function run() {
    let reason: CloseReason = "disconnect"
    let failure: string | undefined
    try {
      const messages = stream(previous, question, request.signal)
      for await (const message of messages) {
        if (request.signal.aborted) return
        turn.receive(message)
        if (message.type === "stream_event") continue
        reply.receive(message)
        if (message.type === "result") return
      }
      failure = "The connection closed before the answer finished."
    } catch (error) {
      reason = "error"
      if (error instanceof RequestError) failure = error.message
    } finally {
      if (!request.signal.aborted) {
        turn.close(reason)
        if (reply.running) reply.finish("failed", failure)
      }
    }
  }

  void run()
  return function stop() {
    if (!reply.running) return
    request.abort()
    turn.close("abort")
    reply.finish("stopped")
  }
}
