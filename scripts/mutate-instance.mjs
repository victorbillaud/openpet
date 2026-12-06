// One scratch copy of the checkout with one Vitest on it. scripts/mutate.mjs
// starts several of these and hands each one mutation at a time.
import { execFileSync } from "node:child_process"
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs"
import { constants, tmpdir } from "node:os"
import { dirname, join, sep } from "node:path"
import { openVitest } from "./mutate-vitest.mjs"

/** @typedef {import("./check-mutation.mjs").Outcome} Outcome */
/** @typedef {import("./check-mutation.mjs").Run} Run */
/** @typedef {import("./mutations.mjs").Edit} Edit */
/**
 * @typedef {{ type: "warm", projects: string[] }
 *   | { type: "check", mutation: { edits: Edit[], projects: string[] }, killers: [string, string][] }} Request
 */
/** @typedef {{ projects: string[] } | Run | Outcome} Reply */

const [root = "", maxWorkers] = process.argv.slice(2)
const timeoutMs = 120_000
// Written by Vite and Vitest during a run, so the copy keeps its own.
const runCaches = new Set([".vite", ".vite-temp", ".vitest-cache"])

// On exit, Vitest's watchdog kills its workers, even a hung one.
for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM"])) {
  process.on(signal, () => process.exit(128 + constants.signals[signal]))
}
// The runner is gone, even by kill -9.
process.on("disconnect", () => process.exit(1))
const copy = realpathSync(mkdtempSync(join(tmpdir(), "openpet-mutate-")))
process.on("exit", () => rmSync(copy, { recursive: true, force: true }))

const files = execFileSync(
  "git",
  ["ls-files", "-z", "-co", "--exclude-standard"],
  { cwd: root, encoding: "utf8" }
)
  .split("\0")
  .filter(Boolean)
for (const file of files) {
  const from = join(root, file)
  const stat = lstatSync(from, { throwIfNoEntry: false })
  if (!stat) continue // deleted in the working tree
  if (stat.isDirectory()) continue // a nested repository, which git lists as one entry
  const to = join(copy, file)
  mkdirSync(dirname(to), { recursive: true })
  if (stat.isSymbolicLink()) symlinkSync(readlinkSync(from), to)
  else copyFileSync(from, to)
}

// pnpm's workspace links are relative, so a link copied as is leads to the
// copy's packages, which are the ones mutated.
/**
 * @param {string} from
 * @param {string} to
 */
function mirrorModules(from, to) {
  mkdirSync(to)
  for (const name of readdirSync(from)) {
    if (runCaches.has(name)) continue
    const source = join(from, name)
    const target = join(to, name)
    const stat = lstatSync(source)
    if (stat.isSymbolicLink()) symlinkSync(readlinkSync(source), target)
    else if (name.startsWith("@") && stat.isDirectory()) {
      mirrorModules(source, target)
    } else symlinkSync(source, target)
  }
}
for (const dir of new Set(files.map(dirname))) {
  const modules = join(root, dir, "node_modules")
  if (lstatSync(modules, { throwIfNoEntry: false })?.isDirectory()) {
    mirrorModules(modules, join(copy, dir, "node_modules"))
  }
}
if (
  !realpathSync(join(copy, "node_modules/@openpet/core")).startsWith(copy + sep)
) {
  console.error(
    `${copy}/node_modules/@openpet/core leads out of the copy, so mutations would not be tested.`
  )
  process.exit(1)
}
// Tests and tools resolve some paths from the working directory.
process.chdir(copy)

const vitest = await openVitest(copy, { maxWorkers: Number(maxWorkers) })

/** @param {Promise<Run>} checking */
async function withTimeout(checking) {
  /** @type {NodeJS.Timeout | undefined} */
  let timer
  /** @type {Promise<Outcome>} */
  const timedOut = new Promise((resolve) => {
    timer = setTimeout(resolve, timeoutMs, "timed out")
  })
  try {
    return await Promise.race([checking, timedOut])
  } finally {
    clearTimeout(timer)
  }
}

/** @param {Reply} reply */
const send = (reply) => process.send?.(reply)

process.on("message", (/** @type {Request} */ request) => {
  const reply =
    request.type === "warm"
      ? vitest.test(request.projects.flatMap(vitest.specsOf), request.projects)
      : withTimeout(vitest.check(request.mutation, request.killers))
  void reply.then(send)
})
send({ projects: vitest.projects })
