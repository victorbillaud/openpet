import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { context } from "esbuild"
import { fixtureNames } from "../../tests/replay/replay.ts"

const { values } = parseArgs({
  options: { port: { type: "string", default: "8000" } },
})
const root = dirname(fileURLToPath(import.meta.url))

const build = await context({
  entryPoints: ["main.tsx", "listen.tsx", "voices.tsx", "sync.tsx"].map(
    (page) => join(root, page)
  ),
  bundle: true,
  format: "esm",
  jsx: "automatic",
  define: { FIXTURES: JSON.stringify(fixtureNames()) },
  loader: { ".wgsl": "text" },
  outdir: root,
  write: false,
  logLevel: "warning",
})
const { port } = await build.serve({
  servedir: root,
  port: Number(values.port),
})
console.log(
  `The creature lives at http://localhost:${port}. Add ?seed=7 to replay a seed. Listen to its voice at /listen.html, try the sketches at /voices.html and check sync at /sync.html. Ctrl+C stops the server.`
)
