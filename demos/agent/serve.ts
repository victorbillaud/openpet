import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http"
import { join } from "node:path"
import { parseArgs, parseEnv } from "node:util"
import { build } from "esbuild"
import { research } from "./server/research.ts"

const { values } = parseArgs({
  options: { port: { type: "string", default: "8001" } },
})
const port = Number(values.port)
const root = import.meta.dirname
const env = join(root, ".env")
const { outputFiles } = await build({
  entryPoints: [join(root, "main.tsx")],
  bundle: true,
  format: "esm",
  jsx: "automatic",
  loader: { ".frag": "text" },
  write: false,
})
const css = execFileSync(
  "tailwindcss",
  ["-i", join(root, "style.css"), "--minify"],
  { stdio: ["ignore", "pipe", "inherit"] }
)
const assets = new Map([
  ["/", { type: "text/html", body: readFileSync(join(root, "index.html")) }],
  ["/main.js", { type: "text/javascript", body: outputFiles[0]!.contents }],
  ["/style.css", { type: "text/css", body: css }],
])

const server = createServer((request, response) => {
  const { host, origin } = request.headers
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`)
    return response.writeHead(403).end()

  if (request.method !== "POST" || request.url !== "/chat") {
    const asset = assets.get(request.url ?? "")
    if (!asset) return response.writeHead(404).end()
    return response
      .setHeader("Content-Type", `${asset.type}; charset=utf-8`)
      .end(asset.body)
  }
  if (
    (origin && origin !== `http://${host}`) ||
    request.headers["content-type"] !== "application/json"
  )
    return response.writeHead(403).end()

  void chat(request, response).catch(() => {
    if (!response.headersSent) response.writeHead(500)
    else if (!response.destroyed) response.write('data: {"type":"error"}\n\n')
    response.end()
  })
})
server.listen(port, "127.0.0.1", () =>
  console.log(`Open http://127.0.0.1:${port} to chat. Ctrl+C stops the server.`)
)

async function chat(request: IncomingMessage, response: ServerResponse) {
  const { ANTHROPIC_API_KEY: anthropic, FIRECRAWL_API_KEY: firecrawl } =
    existsSync(env) ? parseEnv(readFileSync(env, "utf8")) : {}
  if (!anthropic || !firecrawl) return response.writeHead(503).end()

  let body = ""
  request.setEncoding("utf8")
  for await (const chunk of request) {
    body += chunk
    if (body.length > 1_000_000) return response.writeHead(413).end()
  }
  try {
    const prompt: { question?: unknown } | null = JSON.parse(body)
    if (typeof prompt?.question !== "string" || !prompt.question.trim())
      return response.writeHead(400).end()
  } catch {
    return response.writeHead(400).end()
  }

  if (response.destroyed) return
  const controller = new AbortController()
  response.on("close", () => {
    if (!response.writableFinished) controller.abort()
  })
  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
  })
  response.flushHeaders()
  const messages = research(body, controller, { anthropic, firecrawl })
  for await (const message of messages) {
    if (controller.signal.aborted) break
    const json = JSON.stringify(message)
    if (json.includes(anthropic) || json.includes(firecrawl))
      throw new Error("Credentials in response")
    response.write(`data: ${json}\n\n`)
  }
  response.end()
}
