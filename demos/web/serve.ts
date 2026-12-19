import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { context } from "esbuild"
import { fixtureNames } from "../../tests/replay/replay.ts"

const { values } = parseArgs({
  options: {
    port: { type: "string", default: "8000" },
    audio: { type: "boolean" },
  },
})
const root = dirname(fileURLToPath(import.meta.url))
const pages = ["index.html", "main.tsx"]
if (values.audio)
  pages.push("listen.html", "listen.tsx", "sync.html", "sync.tsx")

const build = await context({
  entryPoints: pages.map((page) => join(root, page)),
  bundle: true,
  format: "esm",
  jsx: "automatic",
  define: { FIXTURES: JSON.stringify(fixtureNames()) },
  loader: { ".html": "copy", ".wgsl": "text" },
  outdir: join(root, "dist"),
  write: false,
  logLevel: "warning",
})
const { port } = await build.serve({ port: Number(values.port) })
console.log(
  `The creature lives at http://localhost:${port}. Add ?seed=7 to replay a seed. Ctrl+C stops the server.`
)
if (values.audio) {
  console.log(
    "Listen to its voice at /listen.html and check sync at /sync.html."
  )
}
