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
import { createVitest } from "vitest/node"
import { applyEdits, testsReaching, verdictOf } from "./check-mutation.mjs"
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

/** @type {{ projects: readonly string[], failed: Set<string>, cancelled: boolean }} */
let running = { projects: [], failed: new Set(), cancelled: false }

/** @param {string} project */
function fail(project) {
  running.failed.add(project)
  const decided = running.projects.every((p) => running.failed.has(p))
  if (decided && !running.cancelled) {
    running.cancelled = true
    void vitest.cancelCurrentRun("test-failure")
  }
}

const vitest = await createVitest({
  root: copy,
  watch: false,
  reporters: [
    {
      onTestCaseResult(test) {
        if (test.result().state === "failed") fail(test.project.name)
      },
      onTestModuleEnd(module) {
        if (module.state() === "failed") {
          fail(module.project.name)
        }
      },
    },
  ],
})

const allListed = [...new Set(selected.flatMap(({ projects }) => projects))]
const vitestProjects = new Map(
  vitest.projects.map((project) => [project.name, project])
)
const unknown = allListed.filter((name) => !vitestProjects.has(name))
if (unknown.length) {
  console.error(`The Vitest config has no project ${unknown.join(", ")}.`)
  process.exit(1)
}

/** @type {Map<string, TestSpecification[]>} */
const projectSpecs = new Map(allListed.map((name) => [name, []]))
for (const spec of await vitest.globTestSpecifications()) {
  projectSpecs.get(spec.project.name)?.push(spec)
}
/** @param {string} project */
const specsOf = (project) => projectSpecs.get(project) ?? []

/** @param {unknown} error */
const messageOf = (error) =>
  error instanceof Object && "message" in error
    ? String(error.message)
    : String(error)

/**
 * @param {TestSpecification[]} specs
 * @param {readonly string[]} projects
 * @returns {Promise<Run>}
 */
async function test(specs, projects) {
  running = { projects, failed: new Set(), cancelled: false }
  try {
    const { unhandledErrors } = await vitest.runTestSpecifications(specs)
    return { failed: running.failed, errors: unhandledErrors.map(messageOf) }
  } catch (error) {
    return { failed: running.failed, errors: [messageOf(error)] }
  }
}

const warm = await test(allListed.flatMap(specsOf), allListed)
if (warm.failed.size || warm.errors.length) {
  for (const project of allListed.filter((name) => warm.failed.has(name))) {
    console.error(
      `The ${project} tests fail without a mutation, so no mutation can be checked.`
    )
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
    vitest.invalidateFile(path)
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
    const whole = projects.flatMap(specsOf)
    const reached = projects.flatMap((name) => {
      const environments = vitestProjects.get(name)?.vite.environments ?? {}
      const graphs = Object.values(environments).map((e) => e.moduleGraph)
      return testsReaching(graphs, paths, specsOf(name))
    })
    const outcome = await test(reached, projects)
    return verdictOf(projects, outcome) === "survived" &&
      reached.length < whole.length
      ? await test(whole, projects)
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
  const failed = projects.filter((project) => running.failed.has(project))
  const reason =
    outcome === "timed out"
      ? ` No verdict after ${timeoutMs / 1000} s.`
      : verdict === "error"
        ? ` ${outcome.errors[0]}`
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
