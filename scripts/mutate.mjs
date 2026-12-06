import { execFileSync } from "node:child_process"
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { constants, tmpdir } from "node:os"
import { dirname, join, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { applyEdits, errorOf, verdictOf } from "./check-mutation.mjs"
import { openVitest } from "./mutate-vitest.mjs"
import { mutations } from "./mutations.mjs"

/** @typedef {import("./check-mutation.mjs").Outcome} Outcome */
/** @typedef {import("./check-mutation.mjs").Run} Run */
/** @typedef {import("./check-mutation.mjs").Verdict} Verdict */
/** @typedef {import("./mutations.mjs").Edit} Edit */
/** @typedef {import("vitest/node").TestSpecification} TestSpecification */

const started = performance.now()
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const timeoutMs = 120_000
// Written by Vite and Vitest during a run, so the copy keeps its own.
const runCaches = new Set([".vite", ".vite-temp", ".vitest-cache"])

const only = process.argv.slice(2)
for (const part of only) {
  if (!mutations.some(({ name }) => name.includes(part))) {
    console.error(`No mutation's name contains ${JSON.stringify(part)}.`)
    process.exit(1)
  }
}
const selected = only.length
  ? mutations.filter(({ name }) => only.some((part) => name.includes(part)))
  : mutations

// On exit, Vitest's watchdog kills its workers, even a hung one.
for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM"])) {
  process.on(signal, () => process.exit(128 + constants.signals[signal]))
}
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

const vitest = await openVitest(copy)

const allListed = [...new Set(selected.flatMap(({ projects }) => projects))]
const unknown = allListed.filter((name) => !vitest.projects.includes(name))
if (unknown.length) {
  console.error(`The Vitest config has no project ${unknown.join(", ")}.`)
  process.exit(1)
}

const warm = await vitest.test(allListed.flatMap(vitest.specsOf), allListed)
if (warm.failed.size || warm.timedOut.size || warm.errors.length) {
  for (const project of allListed) {
    const how = warm.failed.has(project)
      ? "fail"
      : warm.timedOut.has(project)
        ? "time out"
        : undefined
    if (how) {
      console.error(
        `The ${project} tests ${how} without a mutation, so no mutation can be checked.`
      )
    }
  }
  if (warm.errors.length) {
    console.error(
      `The tests report an error without a mutation, so no mutation can be checked: ${warm.errors[0]}`
    )
  }
  process.exit(1)
}

/** @param {Map<string, string>} sources */
function write(sources) {
  for (const [file, source] of sources) {
    const path = join(copy, file)
    writeFileSync(path, source)
    if (readFileSync(path, "utf8") !== source) {
      throw new Error(`${file} could not be written.`)
    }
    vitest.changed(path)
  }
}

/**
 * A test file failing among a few fails among all of its project's, since
 * Vitest isolates each file, so only "survived" needs the whole projects.
 * @param {{ edits: Edit[], projects: string[] }} mutation
 * @returns {Promise<Outcome>}
 */
async function check({ edits, projects }) {
  const originals = new Map(
    edits.map(([file]) => [file, readFileSync(join(copy, file), "utf8")])
  )
  const paths = [...originals.keys()].map((file) => join(copy, file))
  write(applyEdits(edits, originals))
  try {
    const whole = projects.flatMap(vitest.specsOf)
    const reached = projects.flatMap((name) => vitest.reaching(name, paths))
    const outcome = await vitest.test(reached, projects)
    return verdictOf(projects, outcome) === "survived" &&
      reached.length < whole.length
      ? await vitest.test(whole, projects)
      : outcome
  } finally {
    write(originals)
  }
}

/** @param {Promise<Outcome>} checking */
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

/** @type {Verdict[]} */
const verdicts = []
for (const [index, mutation] of selected.entries()) {
  const { name, projects } = mutation
  const outcome = await withTimeout(check(mutation))
  const verdict = verdictOf(projects, outcome)
  verdicts.push(verdict)
  const failed =
    outcome === "timed out"
      ? []
      : projects.filter((project) => outcome.failed.has(project))
  const reason =
    outcome === "timed out"
      ? ` No verdict after ${timeoutMs / 1000} s.`
      : verdict === "error"
        ? ` ${errorOf(projects, outcome)}`
        : ""
  console.log(
    `${verdict}: ${name}. Failed: ${failed.join(", ") || "none"} of ${projects.join(", ")}.${reason}`
  )
  if (verdict === "timed out") {
    console.error(
      `Stopped, since a hung test may leave Vitest unusable. Mutations not checked: ${selected.length - index - 1}.`
    )
    process.exit(1)
  }
}

const counts = ["caught", "survived", "error"].map(
  (verdict) => `${verdicts.filter((v) => v === verdict).length} ${verdict}`
)
const seconds = Math.round((performance.now() - started) / 1000)
console.log(
  `${verdicts.length} mutations in ${seconds} s: ${counts.join(", ")}.`
)
await vitest.close()
process.exit(verdicts.every((verdict) => verdict === "caught") ? 0 : 1)
