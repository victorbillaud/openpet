import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"
import { build } from "esbuild"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const budgetFile = join(root, "size-budget.json")
const update = process.argv.includes("--update")

/** @type {Record<string, number>} */
const sizes = {}
for (const dir of readdirSync(join(root, "packages")).sort()) {
  const manifest = join(root, "packages", dir, "package.json")
  if (!existsSync(manifest)) continue
  const { name } = JSON.parse(readFileSync(manifest, "utf8"))
  const result = await build({
    entryPoints: [join(root, "packages", dir, "src", "index.ts")],
    bundle: true,
    minify: true,
    format: "esm",
    platform: "neutral",
    write: false,
    logLevel: "silent",
  })
  sizes[name] = gzipSync(result.outputFiles[0]?.contents ?? "").length
}

if (update) {
  writeFileSync(budgetFile, JSON.stringify(sizes, null, 2) + "\n")
  console.log("Wrote size-budget.json.")
  process.exit(0)
}

/** @type {Record<string, number>} */
const budgets = existsSync(budgetFile)
  ? JSON.parse(readFileSync(budgetFile, "utf8"))
  : {}
const problems = []
for (const [name, size] of Object.entries(sizes)) {
  const budget = budgets[name]
  console.log(`${name}: ${size} B gzip, budget ${budget ?? "none"}`)
  if (budget === undefined) problems.push(`${name} has no budget.`)
  else if (size > budget)
    problems.push(`${name} is ${size} B, over its ${budget} B budget.`)
}
for (const name of Object.keys(budgets)) {
  if (!(name in sizes)) problems.push(`${name} has a budget but no package.`)
}
for (const problem of problems) console.error(problem)
if (problems.length) {
  console.error("\nRun `pnpm size --update` if the change is on purpose.")
  process.exit(1)
}
