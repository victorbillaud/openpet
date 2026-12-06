// The runner of scripts/mutate.mjs with timers, for the report in README.md.
// It checks mutations the same way and also writes one JSON line per
// mutation: where its time went.
//
//   node scripts/mutate-report/profile.mjs --out profile.jsonl
//     [--root <checkout>] [--max-workers <n>] [--graph <file>]
//     [--force-stop] [--killers <earlier profile.jsonl>] [--shard <i>/<n>]
//     [<part>…]
import { execFileSync } from "node:child_process"
import {
  appendFileSync,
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
import { dirname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { createVitest } from "vitest/node"

/** @typedef {import("../check-mutation.mjs").Outcome} Outcome */
/** @typedef {import("../check-mutation.mjs").Run} Run */
/** @typedef {import("../mutations.mjs").Edit} Edit */
/** @typedef {import("vitest/node").TestSpecification} TestSpecification */
/** @typedef {import("vitest/node").TestModule} TestModule */
/**
 * @typedef {{
 *   file: string, project: string, state: string, worker: number,
 *   queuedMs: number, startMs: number | null, endMs: number | null,
 *   collectMs: number, prepareMs: number, environmentMs: number, testsMs: number,
 *   passed: number, failed: number, skipped: number,
 * }} ModuleTiming
 */
/**
 * @typedef {{
 *   kind: string, specs: number, ms: number,
 *   firstFailMs: number | null, decidedMs: number | null,
 *   failures: { file: string, project: string, test: string, atMs: number, testMs: number, timedOut: boolean, message: string, diffLength: number }[],
 *   modules: ModuleTiming[], tests: { file: string, project: string, name: string, ms: number }[],
 * }} RunTiming
 */

const started = performance.now()
const here = dirname(fileURLToPath(import.meta.url))
const { values: options, positionals: only } = parseArgs({
  allowPositionals: true,
  options: {
    root: { type: "string", default: join(here, "../..") },
    out: { type: "string", default: "mutate-profile.jsonl" },
    // Where to write the files each test file imports, directly or not.
    graph: { type: "string" },
    "max-workers": { type: "string" },
    // Experiment: once the verdict is known, stop the workers without
    // waiting for the tests they are running.
    "force-stop": { type: "boolean", default: false },
    // Experiment: first run only the test files that caught the mutation in
    // an earlier profile, one per listed project.
    killers: { type: "string" },
    // Experiment: check only every n-th mutation, starting at the i-th, so
    // that n instances together check them all.
    shard: { type: "string", default: "0/1" },
  },
})
const root = resolve(options.root)
const out = resolve(options.out)
const graphOut = options.graph && resolve(options.graph)
const killersFrom = options.killers && resolve(options.killers)
const timeoutMs = 120_000
const runCaches = new Set([".vite", ".vite-temp", ".vitest-cache"])

/** @type {typeof import("../check-mutation.mjs")} */
const { applyEdits, testsReaching, verdictOf } = await import(
  pathToFileURL(join(root, "scripts/check-mutation.mjs")).href
)
/** @type {typeof import("../mutations.mjs")} */
const { mutations } = await import(
  pathToFileURL(join(root, "scripts/mutations.mjs")).href
)

for (const part of only) {
  if (!mutations.some(({ name }) => name.includes(part))) {
    console.error(`No mutation's name contains ${JSON.stringify(part)}.`)
    process.exit(1)
  }
}
const [shard = 0, shards = 1] = options.shard.split("/").map(Number)
const selected = (
  only.length
    ? mutations.filter(({ name }) => only.some((part) => name.includes(part)))
    : mutations
).filter((_, index) => index % shards === shard)

for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM"])) {
  process.on(signal, () => process.exit(128 + constants.signals[signal]))
}
const copy = realpathSync(mkdtempSync(join(tmpdir(), "openpet-mutate-")))
process.on("exit", () => rmSync(copy, { recursive: true, force: true }))

const copyStarted = performance.now()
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
  if (!stat) continue
  if (stat.isDirectory()) continue
  const to = join(copy, file)
  mkdirSync(dirname(to), { recursive: true })
  if (stat.isSymbolicLink()) symlinkSync(readlinkSync(from), to)
  else copyFileSync(from, to)
}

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
const copyMs = performance.now() - copyStarted
process.chdir(copy)

/** @type {{ projects: readonly string[], failed: Set<string>, cancelled: boolean }} */
let running = { projects: [], failed: new Set(), cancelled: false }
/** @type {{ at: number, timing: RunTiming, modules: Map<string, ModuleTiming>, everyTest: boolean }} */
let clock = newClock("none", 0, false)

/**
 * @param {string} kind
 * @param {number} specs
 * @param {boolean} everyTest
 */
function newClock(kind, specs, everyTest) {
  return {
    at: performance.now(),
    timing: {
      kind,
      specs,
      ms: 0,
      firstFailMs: null,
      decidedMs: null,
      failures: [],
      modules: [],
      tests: [],
    },
    modules: new Map(),
    everyTest,
  }
}
const sinceRun = () => Math.round(performance.now() - clock.at)

/** @param {string} project */
function fail(project) {
  clock.timing.firstFailMs ??= sinceRun()
  running.failed.add(project)
  const decided = running.projects.every((p) => running.failed.has(p))
  if (decided && !running.cancelled) {
    running.cancelled = true
    clock.timing.decidedMs = sinceRun()
    void vitest.cancelCurrentRun("test-failure")
    // A second cancel while the first one waits makes the pool stop its
    // workers at once.
    if (options["force-stop"]) void vitest.cancelCurrentRun("test-failure")
  }
}

/** @param {TestModule} module */
function timingOf(module) {
  // The module queued and the module that runs are two objects.
  const key = `${module.project.name} ${module.moduleId}`
  let timing = clock.modules.get(key)
  if (!timing) {
    timing = {
      file: relative(copy, module.moduleId),
      project: module.project.name,
      state: "queued",
      worker: 0,
      queuedMs: sinceRun(),
      startMs: null,
      endMs: null,
      collectMs: 0,
      prepareMs: 0,
      environmentMs: 0,
      testsMs: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
    }
    clock.modules.set(key, timing)
    clock.timing.modules.push(timing)
  }
  return timing
}

const vitest = await createVitest({
  root: copy,
  watch: false,
  ...(options["max-workers"]
    ? { maxWorkers: Number(options["max-workers"]) }
    : {}),
  reporters: [
    {
      onTestModuleQueued(module) {
        timingOf(module)
      },
      onTestModuleStart(module) {
        timingOf(module).startMs = sinceRun()
      },
      onTestCaseResult(test) {
        const { state, errors } = test.result()
        const timing = timingOf(test.module)
        const ms = test.diagnostic()?.duration ?? 0
        if (state === "passed") timing.passed++
        else if (state === "failed") timing.failed++
        else timing.skipped++
        if (clock.everyTest && state !== "skipped") {
          clock.timing.tests.push({
            file: timing.file,
            project: timing.project,
            name: test.fullName,
            ms: Math.round(ms * 10) / 10,
          })
        }
        if (state === "failed") {
          const message = errors?.[0]?.message ?? ""
          clock.timing.failures.push({
            file: timing.file,
            project: timing.project,
            test: test.fullName,
            atMs: sinceRun(),
            testMs: Math.round(ms),
            timedOut: /^(Test|Hook) timed out in/.test(message),
            message: message.slice(0, 200),
            diffLength: errors?.[0]?.diff?.length ?? 0,
          })
          fail(test.project.name)
        }
      },
      onTestModuleEnd(module) {
        const timing = timingOf(module)
        const diagnostic = module.diagnostic()
        timing.state = module.state()
        timing.endMs = sinceRun()
        timing.worker = diagnostic.concurrencyId
        timing.collectMs = Math.round(diagnostic.collectDuration)
        timing.prepareMs = Math.round(diagnostic.prepareDuration)
        timing.environmentMs = Math.round(diagnostic.environmentSetupDuration)
        timing.testsMs = Math.round(diagnostic.duration)
        if (module.state() === "failed") fail(module.project.name)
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

/** @type {RunTiming[]} */
let timings = []

/**
 * @param {string} kind
 * @param {TestSpecification[]} specs
 * @param {readonly string[]} projects
 * @returns {Promise<Run>}
 */
async function test(kind, specs, projects) {
  running = { projects, failed: new Set(), cancelled: false }
  clock = newClock(kind, specs.length, kind === "warm")
  const { timing } = clock
  timings.push(timing)
  try {
    const { unhandledErrors } = await vitest.runTestSpecifications(specs)
    return { failed: running.failed, errors: unhandledErrors.map(messageOf) }
  } catch (error) {
    return { failed: running.failed, errors: [messageOf(error)] }
  } finally {
    timing.ms = sinceRun()
  }
}

/** @param {object} line */
const record = (line) => appendFileSync(out, JSON.stringify(line) + "\n")
writeFileSync(out, "")

const warm = await test("warm", allListed.flatMap(specsOf), allListed)
record({
  warm: timings[0],
  copyMs: Math.round(copyMs),
  startupMs: Math.round(performance.now() - started),
  maxWorkers: vitest.config.maxWorkers,
  mutations: selected.length,
})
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

if (graphOut) {
  /** @type {Record<string, Record<string, string[]>>} */
  const imported = {}
  for (const name of allListed) {
    const environments = vitestProjects.get(name)?.vite.environments ?? {}
    const graphs = Object.values(environments).map((e) => e.moduleGraph)
    const ofProject = (imported[name] =
      /** @type {Record<string, string[]>} */ ({}))
    for (const spec of specsOf(name)) {
      /** @type {Set<string>} */
      const reached = new Set()
      const queue = graphs.flatMap((graph) => [
        ...(graph.getModulesByFile(spec.moduleId) ?? []),
      ])
      const seen = new Set(queue)
      for (const node of queue) {
        if (node.file?.startsWith(copy + sep)) {
          reached.add(relative(copy, node.file))
        }
        for (const next of node.importedModules) {
          if (!seen.has(next)) {
            seen.add(next)
            queue.push(next)
          }
        }
      }
      ofProject[relative(copy, spec.moduleId)] = [...reached].sort()
    }
  }
  writeFileSync(graphOut, JSON.stringify(imported))
}

/** @type {Map<string, Map<string, string>>} */
const killers = new Map()
if (killersFrom) {
  for (const line of readFileSync(killersFrom, "utf8")
    .trim()
    .split("\n")
    .slice(1)) {
    /** @type {{ name: string, runs: RunTiming[] }} */
    const { name, runs } = JSON.parse(line)
    /** @type {Map<string, string>} */
    const byProject = new Map()
    for (const failure of runs.at(-1)?.failures ?? []) {
      if (!failure.timedOut && !byProject.has(failure.project)) {
        byProject.set(failure.project, failure.file)
      }
    }
    killers.set(name, byProject)
  }
}

/**
 * @param {string} name
 * @param {readonly string[]} projects
 */
function killersOf(name, projects) {
  const known = killers.get(name)
  const specs = projects.map((project) =>
    specsOf(project).find(
      (spec) => relative(copy, spec.moduleId) === known?.get(project)
    )
  )
  return specs.every((spec) => spec !== undefined) ? specs : undefined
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

/** @type {{ writeMs: number, selectMs: number, restoreMs: number, reached: Record<string, number>, whole: Record<string, number> }} */
let steps = { writeMs: 0, selectMs: 0, restoreMs: 0, reached: {}, whole: {} }

/**
 * @param {{ name: string, edits: Edit[], projects: string[] }} mutation
 * @returns {Promise<Outcome>}
 */
async function check({ name, edits, projects }) {
  const originals = new Map(
    edits.map(([file]) => [file, readFileSync(join(copy, file), "utf8")])
  )
  const paths = [...originals.keys()].map((file) => join(copy, file))
  let at = performance.now()
  write(applyEdits(edits, originals))
  steps.writeMs = performance.now() - at
  try {
    at = performance.now()
    const whole = projects.flatMap(specsOf)
    const reached = projects.flatMap((name) => {
      const environments = vitestProjects.get(name)?.vite.environments ?? {}
      const graphs = Object.values(environments).map((e) => e.moduleGraph)
      const specs = testsReaching(graphs, paths, specsOf(name))
      steps.reached[name] = specs.length
      steps.whole[name] = specsOf(name).length
      return specs
    })
    steps.selectMs = performance.now() - at
    const known = killersOf(name, projects)
    if (known) {
      const outcome = await test("killers", known, projects)
      if (verdictOf(projects, outcome) === "caught") return outcome
    }
    const outcome = await test("reached", reached, projects)
    return verdictOf(projects, outcome) === "survived" &&
      reached.length < whole.length
      ? await test("whole", whole, projects)
      : outcome
  } finally {
    at = performance.now()
    write(originals)
    steps.restoreMs = performance.now() - at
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

/** @type {string[]} */
const verdicts = []
for (const [index, mutation] of selected.entries()) {
  const { name, projects } = mutation
  timings = []
  steps = { writeMs: 0, selectMs: 0, restoreMs: 0, reached: {}, whole: {} }
  const at = performance.now()
  const outcome = await withTimeout(check(mutation))
  const wallMs = Math.round(performance.now() - at)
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
  record({
    index,
    name,
    projects,
    edited: [...new Set(mutation.edits.map(([file]) => file))],
    verdict,
    failed,
    wallMs,
    writeMs: Math.round(steps.writeMs * 10) / 10,
    selectMs: Math.round(steps.selectMs * 10) / 10,
    restoreMs: Math.round(steps.restoreMs * 10) / 10,
    reached: steps.reached,
    whole: steps.whole,
    runs: timings,
  })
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
