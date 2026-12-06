import { readFileSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { createVitest } from "vitest/node"
import {
  applyEdits,
  testsReaching,
  timedOutOnly,
  verdictOf,
  withRerun,
} from "./check-mutation.mjs"

/** @typedef {import("./check-mutation.mjs").Run} Run */
/** @typedef {import("./mutations.mjs").Edit} Edit */
/** @typedef {import("vitest/node").TestSpecification} TestSpecification */
/** @typedef {import("vitest/node").TestModule} TestModule */
/** @typedef {import("vitest/node").CliOptions} Options */

/** @param {unknown} error */
const messageOf = (error) =>
  error instanceof Object && "message" in error
    ? String(error.message)
    : String(error)

const timeouts = new Set(["TestTimeoutError", "HookTimeoutError"])

/** @param {readonly { name?: string }[]} errors */
const onlyTimeouts = (errors) =>
  errors.length > 0 && errors.every(({ name }) => timeouts.has(name ?? ""))

/** @param {TestModule} module */
function errorsOf(module) {
  const errors = [...module.errors()]
  for (const suite of module.children.allSuites()) {
    errors.push(...suite.errors())
  }
  for (const test of module.children.allTests("failed")) {
    errors.push(...(test.result().errors ?? []))
  }
  return errors
}

/**
 * One Vitest that stays running on the files under `root`, which `check`
 * mutates and restores.
 * @param {string} root
 * @param {Options} [options]
 */
async function openVitest(root, options = {}) {
  /** @type {{ projects: readonly string[], failed: Map<string, string>, timedOut: Map<string, string>, cancelled: boolean }} */
  let running = {
    projects: [],
    failed: new Map(),
    timedOut: new Map(),
    cancelled: false,
  }

  /** @param {TestModule} module */
  function timeOut(module) {
    const project = module.project.name
    if (!running.timedOut.has(project)) {
      running.timedOut.set(project, relative(root, module.moduleId))
    }
  }

  /** @param {TestModule} module */
  function fail(module) {
    const project = module.project.name
    if (!running.failed.has(project)) {
      running.failed.set(project, relative(root, module.moduleId))
    }
    const decided = running.projects.every((p) => running.failed.has(p))
    if (decided && !running.cancelled) {
      running.cancelled = true
      // The first cancel lets each worker finish the test it is in. A second
      // one while the first waits stops the workers at once.
      void vitest.cancelCurrentRun("test-failure")
      void vitest.cancelCurrentRun("test-failure")
    }
  }

  const vitest = await createVitest({
    root,
    watch: false,
    ...options,
    reporters: [
      {
        onTestCaseResult(test) {
          const { state, errors } = test.result()
          if (state !== "failed") return
          if (onlyTimeouts(errors ?? [])) timeOut(test.module)
          else fail(test.module)
        },
        // A hook that throws inside a `describe` fails the module without
        // failing a test.
        onTestModuleEnd(module) {
          if (module.state() !== "failed") return
          if (onlyTimeouts(errorsOf(module))) timeOut(module)
          else fail(module)
        },
      },
    ],
  })

  const projects = new Map(
    vitest.projects.map((project) => [project.name, project])
  )
  /** @type {Map<string, TestSpecification[]>} */
  const specs = new Map([...projects.keys()].map((name) => [name, []]))
  for (const spec of await vitest.globTestSpecifications()) {
    specs.get(spec.project.name)?.push(spec)
  }
  /** @param {string} project */
  const specsOf = (project) => specs.get(project) ?? []

  /**
   * @param {TestSpecification[]} files
   * @param {readonly string[]} listed
   * @returns {Promise<Run>}
   */
  async function once(files, listed) {
    const run = { projects: listed, failed: new Map(), timedOut: new Map() }
    running = { ...run, cancelled: false }
    /** @type {string[]} */
    let errors
    try {
      const { unhandledErrors } = await vitest.runTestSpecifications(files)
      errors = unhandledErrors.map(messageOf)
    } catch (error) {
      errors = [messageOf(error)]
    }
    return { failed: run.failed, timedOut: run.timedOut, errors }
  }

  /**
   * Runs the test files until every listed project has failed. A project
   * whose only failures are timeouts gets its files run once more.
   * @param {TestSpecification[]} files
   * @param {readonly string[]} listed
   * @returns {Promise<Run>}
   */
  async function test(files, listed) {
    const run = await once(files, listed)
    const again = timedOutOnly(listed, run)
    if (run.errors.length || !again.length) return run
    const theirs = files.filter((file) => again.includes(file.project.name))
    return withRerun(run, await once(theirs, again))
  }

  /** @param {Map<string, string>} sources */
  function write(sources) {
    for (const [file, source] of sources) {
      const path = join(root, file)
      writeFileSync(path, source)
      if (readFileSync(path, "utf8") !== source) {
        throw new Error(`${file} could not be written.`)
      }
      vitest.invalidateFile(path)
    }
  }

  /**
   * The test files that import an edited file, or the whole project when
   * none does.
   * @param {string} project
   * @param {string[]} edited
   */
  function reaching(project, edited) {
    const environments = projects.get(project)?.vite.environments ?? {}
    const graphs = Object.values(environments).map((e) => e.moduleGraph)
    return testsReaching(graphs, edited, specsOf(project))
  }

  return {
    projects: [...projects.keys()],
    specsOf,
    test,

    /**
     * Runs a mutation's test files with its edits applied. A test file
     * failing among a few fails among all of its project's, since Vitest
     * isolates each file. So the remembered killers run first, then the files
     * that import an edited file, and only "survived" needs the whole
     * projects.
     * @param {{ edits: Edit[], projects: string[] }} mutation
     * @param {readonly (readonly [project: string, file: string])[]} [killers]
     * @returns {Promise<Run>}
     */
    async check({ edits, projects: listed }, killers = []) {
      const originals = new Map(
        edits.map(([file]) => [file, readFileSync(join(root, file), "utf8")])
      )
      write(applyEdits(edits, originals))
      try {
        const known = killers.flatMap(([project, file]) =>
          specsOf(project).filter(
            (spec) => relative(root, spec.moduleId) === file
          )
        )
        if (known.length) {
          const run = await test(known, listed)
          if (verdictOf(listed, run) === "caught") return run
        }
        const edited = [...originals.keys()].map((file) => join(root, file))
        const whole = listed.flatMap(specsOf)
        const reached = listed.flatMap((name) => reaching(name, edited))
        const run = await test(reached, listed)
        return verdictOf(listed, run) === "survived" &&
          reached.length < whole.length
          ? await test(whole, listed)
          : run
      } finally {
        write(originals)
      }
    },

    close: () => vitest.close(),
  }
}

export { openVitest }
