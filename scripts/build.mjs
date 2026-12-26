import { rmSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { publicPackages } from "./packages.mjs"
import { run } from "./run.mjs"

const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc")
const options = [
  ["--noEmit", "false"],
  ["--rootDir", "src"],
  ["--outDir", "dist"],
  ["--rewriteRelativeImportExtensions"],
].flat()

/**
 * Builds every package that goes to npm into its `dist`.
 * @param {string} root
 * @returns {Promise<string[]>} What tsc reports for each package that fails.
 */
async function build(root) {
  const results = await Promise.all(
    publicPackages(root).map(({ dir }) => {
      rmSync(join(dir, "dist"), { recursive: true, force: true })
      return run(process.execPath, [tsc, "-p", ".", ...options], dir)
    })
  )
  return results.filter(({ ok }) => !ok).map(({ output }) => output)
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..")
  const problems = await build(root)
  for (const problem of problems) console.error(problem)
  if (problems.length) process.exit(1)
  for (const { name } of publicPackages(root)) console.log(`Built ${name}.`)
}

export { build, tsc }
