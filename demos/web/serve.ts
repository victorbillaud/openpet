import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { context } from "esbuild"

const { values } = parseArgs({
  options: { port: { type: "string", default: "8000" } },
})
const root = dirname(fileURLToPath(import.meta.url))

const build = await context({
  entryPoints: [join(root, "main.ts")],
  bundle: true,
  format: "esm",
  outdir: root,
  write: false,
  logLevel: "warning",
})
const { port } = await build.serve({
  servedir: root,
  port: Number(values.port),
})
console.log(
  `The creature lives at http://localhost:${port}. Add ?seed=7 to replay a seed. Ctrl+C stops the server.`
)
