import { spawn } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { mutations } from "./mutations.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")

/** @typedef {import("./mutations.mjs").Edit} Edit */

/** @type {Map<string, string>} */
const originals = new Map()
/** @type {import("node:child_process").ChildProcess | undefined} */
let running

function restore() {
  for (const [file, source] of originals) {
    writeFileSync(join(root, file), source)
  }
  originals.clear()
}

for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM"])) {
  process.on(signal, () => {
    running?.kill(signal)
    restore()
    process.exit(1)
  })
}

/** @param {Edit[]} edits */
function apply(edits) {
  for (const [file, from, to] of edits) {
    const path = join(root, file)
    const source = readFileSync(path, "utf8")
    if (source.split(from).length !== 2) {
      throw new Error(
        `${file} must contain exactly one ${JSON.stringify(from)}.`
      )
    }
    writeFileSync(path, source.replace(from, to))
  }
}

/**
 * @param {string} project
 * @returns {Promise<number | null>}
 */
function test(project) {
  return new Promise((resolve, reject) => {
    running = spawn("pnpm", ["vitest", "run", "--project", project], {
      cwd: root,
      stdio: "ignore",
    })
    running.on("error", reject)
    running.on("close", resolve)
  })
}

const only = process.argv.slice(2)
const selected = only.length
  ? mutations.filter(({ name }) => only.some((part) => name.includes(part)))
  : mutations
for (const part of only) {
  if (!mutations.some(({ name }) => name.includes(part))) {
    console.error(`No mutation's name contains ${JSON.stringify(part)}.`)
    process.exit(1)
  }
}

for (const project of new Set(selected.flatMap(({ projects }) => projects))) {
  if ((await test(project)) !== 0) {
    console.error(
      `The ${project} tests fail without a mutation, so no mutation can be checked.`
    )
    process.exit(1)
  }
}

/** @type {string[]} */
const survivors = []
for (const { name, edits, projects } of selected) {
  for (const [file] of edits) {
    if (!originals.has(file)) {
      originals.set(file, readFileSync(join(root, file), "utf8"))
    }
  }
  try {
    apply(edits)
    /** @type {string[]} */
    const failed = []
    for (const project of projects) {
      const status = await test(project)
      if (status !== null && status !== 0) failed.push(project)
    }
    const caught = failed.length === projects.length
    if (!caught) survivors.push(name)
    console.log(
      `${caught ? "caught" : "survived"}: ${name}. Failed: ${failed.join(", ") || "none"} of ${projects.join(", ")}.`
    )
  } finally {
    restore()
  }
}
process.exit(survivors.length ? 1 : 0)
