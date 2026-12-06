import { execFileSync, fork } from "node:child_process"
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { availableParallelism, constants, tmpdir } from "node:os"
import { dirname, join, relative } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import {
  errorOf,
  killersOf,
  killersText,
  sharesOf,
  spread,
  touched,
  verdictOf,
} from "./check-mutation.mjs"
import { mutations } from "./mutations.mjs"

/** @typedef {import("./check-mutation.mjs").Outcome} Outcome */
/** @typedef {import("./check-mutation.mjs").Run} Run */
/** @typedef {import("./mutate-instance.mjs").Request} Request */
/** @typedef {(typeof mutations)[number]} Mutation */

const started = performance.now()
const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, "..")
const timeoutMs = 120_000

// `--since` alone means since origin/main.
const args = process.argv
  .slice(2)
  .map((arg, i, all) =>
    arg === "--since" && (all[i + 1] ?? "--").startsWith("--")
      ? "--since=origin/main"
      : arg
  )
const { values: options, positionals: only } = parseArgs({
  args,
  allowPositionals: true,
  options: { jobs: { type: "string" }, since: { type: "string" } },
})
for (const part of only) {
  if (!mutations.some(({ name }) => name.includes(part))) {
    console.error(`No mutation's name contains ${JSON.stringify(part)}.`)
    process.exit(1)
  }
}
const killersFile = join(root, "scripts/mutation-killers.json")
const remembered = existsSync(killersFile)
  ? readFileSync(killersFile, "utf8")
  : "{}"
/** @type {import("./check-mutation.mjs").Killers} */
const killers = JSON.parse(remembered)

/** @param {string[]} args */
const git = (...args) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim()

/**
 * The mutations as they were at a commit.
 * @param {string} commit
 * @returns {Promise<Mutation[]>}
 */
async function mutationsAt(commit) {
  const folder = mkdtempSync(join(tmpdir(), "openpet-mutations-"))
  try {
    const file = join(folder, "mutations.mjs")
    writeFileSync(file, git("show", `${commit}:scripts/mutations.mjs`))
    return (await import(pathToFileURL(file).href)).mutations
  } catch {
    return []
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/** @param {string} ref */
async function touchedSince(ref) {
  let base
  try {
    base = git("merge-base", ref, "HEAD")
  } catch {
    console.error(`--since takes a commit this checkout has, not ${ref}.`)
    process.exit(1)
  }
  const changed = [
    git("diff", "--name-only", base),
    git("ls-files", "--others", "--exclude-standard"),
  ].flatMap((names) => names.split("\n").filter(Boolean))
  return touched(mutations, {
    changed,
    before: await mutationsAt(base),
    killers,
  })
}

const full = !only.length && options.since === undefined
const since =
  options.since === undefined ? mutations : await touchedSince(options.since)
const selected = full
  ? mutations
  : since.filter(
      ({ name }) => !only.length || only.some((part) => name.includes(part))
    )
if (options.since !== undefined) {
  console.log(
    `Checking ${selected.length} of ${mutations.length} mutations: those touched since ${options.since}. This is not a verdict on the list, so run it whole before a pull request.`
  )
  if (!selected.length) process.exit(0)
}

const shares = sharesOf(availableParallelism())
const jobs = Math.min(
  selected.length,
  options.jobs === undefined ? shares.jobs : Number(options.jobs)
)
if (!Number.isInteger(jobs) || jobs < 1) {
  console.error(`--jobs takes a whole number from 1, not ${options.jobs}.`)
  process.exit(1)
}

/** @type {Map<import("node:child_process").ChildProcess, Promise<void>>} */
const instances = new Map()
let stopping = false

/**
 * Stops every instance, each of which removes its scratch copy and its
 * Vitest, then exits.
 * @param {number} code
 * @returns {Promise<never>}
 */
async function stop(code) {
  stopping = true
  for (const child of instances.keys()) child.kill()
  await Promise.all(instances.values())
  process.exit(code)
}
for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM"])) {
  process.on(signal, () => void stop(128 + constants.signals[signal]))
}

/** Starts an instance, which answers one request at a time. */
function start() {
  const child = fork(
    join(here, "mutate-instance.mjs"),
    [root, String(shares.workers)],
    { serialization: "advanced" }
  )
  /** @type {((reply: any) => void) | undefined} */
  let answer
  child.on("message", (reply) => answer?.(reply))
  instances.set(
    child,
    new Promise((resolve) => {
      child.on("exit", (code) => {
        resolve()
        if (stopping) return
        console.error(
          `An instance stopped with exit code ${code}, so no mutation can be checked.`
        )
        void stop(1)
      })
    })
  )
  const reply = () => new Promise((resolve) => (answer = resolve))
  /** @type {Promise<{ projects: string[] }>} */
  const ready = reply()
  return {
    ready,
    /**
     * @param {Request} request
     * @returns {Promise<any>}
     */
    ask(request) {
      const answered = reply()
      child.send(request)
      return answered
    },
  }
}

const first = start()
const { projects: known } = await first.ready
const allListed = [...new Set(selected.flatMap(({ projects }) => projects))]
const unknown = allListed.filter((name) => !known.includes(name))
if (unknown.length) {
  console.error(`The Vitest config has no project ${unknown.join(", ")}.`)
  await stop(1)
}

/** @type {Run} */
const warm = await first.ask({ type: "warm", projects: allListed })
if (warm.failed.size || warm.timedOut.size || warm.errors.length) {
  for (const project of allListed) {
    const how = warm.failed.has(project)
      ? `fail (${warm.failed.get(project)})`
      : warm.timedOut.has(project)
        ? `time out (${warm.timedOut.get(project)})`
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
  await stop(1)
}

// The other instances hold the same files, so one warm run speaks for all.
const others = Array.from({ length: jobs - 1 }, start)
const lanes = [first, ...others].map(async (instance) => {
  await instance.ready
  /**
   * @param {Mutation} mutation
   * @returns {Promise<Outcome>}
   */
  return ({ edits, projects, ...mutation }) =>
    instance.ask({
      type: "check",
      mutation: { edits, projects },
      killers: killersOf(killers, { ...mutation, projects }),
    })
})

/** @type {{ name: string, projects: string[], outcome: Outcome }[]} */
const checked = []
const unchecked = await spread(
  selected,
  lanes,
  ({ name, projects }, outcome) => {
    checked.push({ name, projects, outcome })
    const verdict = verdictOf(projects, outcome)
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
    return verdict !== "timed out"
  }
)
if (checked.some(({ outcome }) => outcome === "timed out")) {
  console.error(
    `Stopped, since a hung test may leave Vitest unusable. Mutations not checked: ${unchecked}.`
  )
  await stop(1)
}

const verdicts = checked.map(({ projects, outcome }) =>
  verdictOf(projects, outcome)
)
const counts = ["caught", "survived", "error"].map(
  (verdict) => `${verdicts.filter((v) => v === verdict).length} ${verdict}`
)
const seconds = Math.round((performance.now() - started) / 1000)
console.log(
  `${verdicts.length} mutations in ${seconds} s: ${counts.join(", ")}.`
)
// The one file of the checkout a run writes, and only when it checked the
// whole list.
if (full) {
  const text = killersText(checked)
  if (text !== remembered) {
    writeFileSync(`${killersFile}.new`, text)
    renameSync(`${killersFile}.new`, killersFile)
    console.log(`Wrote ${relative(root, killersFile)}.`)
  }
}
await stop(verdicts.every((verdict) => verdict === "caught") ? 0 : 1)
