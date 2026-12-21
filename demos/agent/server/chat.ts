import { existsSync, readFileSync } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { join } from "node:path"
import { parseEnv } from "node:util"
import { research } from "./research.ts"

/** @experimental */
export async function chat(request: IncomingMessage, response: ServerResponse) {
  const file = join(import.meta.dirname, "../.env")
  const keys = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {}
  const { ANTHROPIC_API_KEY, FIRECRAWL_API_KEY } = keys
  if (!ANTHROPIC_API_KEY || !FIRECRAWL_API_KEY) {
    response.writeHead(503).end()
    return
  }
  let body = ""
  request.setEncoding("utf8")
  for await (const chunk of request) {
    body += chunk
    if (body.length > 1_000_000) {
      response.writeHead(413).end()
      return
    }
  }
  let prompt: { question?: unknown } | null
  try {
    prompt = JSON.parse(body)
  } catch {
    response.writeHead(400).end()
    return
  }
  if (typeof prompt?.question !== "string" || !prompt.question.trim()) {
    response.writeHead(400).end()
    return
  }

  const controller = new AbortController()
  if (response.destroyed) return
  response.on("close", () => {
    if (!response.writableFinished) controller.abort()
  })
  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
  })
  response.flushHeaders()
  try {
    for await (const message of research(
      body,
      controller,
      ANTHROPIC_API_KEY,
      FIRECRAWL_API_KEY
    )) {
      if (controller.signal.aborted) break
      const json = JSON.stringify(message)
      if (json.includes(ANTHROPIC_API_KEY) || json.includes(FIRECRAWL_API_KEY))
        throw new Error("Credentials in response")
      response.write(`data: ${json}\n\n`)
    }
  } catch {
    if (!controller.signal.aborted) response.write('data: {"type":"error"}\n\n')
  } finally {
    response.end()
  }
}
