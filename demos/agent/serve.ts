import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { createServer } from "node:http"
import { join } from "node:path"
import { parseArgs } from "node:util"
import { build } from "esbuild"
import { chat } from "./server/chat.ts"

const { values } = parseArgs({
  options: { port: { type: "string", default: "8001" } },
})
const root = import.meta.dirname
const { outputFiles } = await build({
  entryPoints: [join(root, "main.tsx")],
  bundle: true,
  format: "esm",
  jsx: "automatic",
  loader: { ".frag": "text" },
  write: false,
})
const html = readFileSync(join(root, "index.html"))
const css = execFileSync(
  "tailwindcss",
  ["-i", join(root, "style.css"), "--minify"],
  { stdio: ["ignore", "pipe", "inherit"] }
)

const server = createServer((request, response) => {
  const host = request.headers.host
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
    response.writeHead(403).end()
    return
  }
  if (request.method === "POST" && request.url === "/chat") {
    const { origin } = request.headers
    if (
      (origin && origin !== `http://${host}`) ||
      request.headers["content-type"] !== "application/json"
    ) {
      response.writeHead(403).end()
      return
    }
    void chat(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500)
      response.end()
    })
    return
  }
  switch (request.url) {
    case "/":
      response.setHeader("Content-Type", "text/html; charset=utf-8").end(html)
      break
    case "/main.js":
      response
        .setHeader("Content-Type", "text/javascript; charset=utf-8")
        .end(outputFiles[0]!.contents)
      break
    case "/style.css":
      response.setHeader("Content-Type", "text/css; charset=utf-8").end(css)
      break
    default:
      response.writeHead(404).end()
  }
})
const port = Number(values.port)
server.listen(port, "127.0.0.1", () =>
  console.log(`Open http://127.0.0.1:${port} to chat. Ctrl+C stops the server.`)
)
