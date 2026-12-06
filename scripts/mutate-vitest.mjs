import { createVitest } from "vitest/node"
import { testsReaching, timedOutOnly, withRerun } from "./check-mutation.mjs"

/** @typedef {import("./check-mutation.mjs").Run} Run */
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
  for (const suite of module.children.allSuites())
    errors.push(...suite.errors())
  for (const test of module.children.allTests("failed")) {
    errors.push(...(test.result().errors ?? []))
  }
  return errors
}

/**
 * One Vitest that stays running.
 * @param {string} root
 * @param {Options} [options]
 */
async function openVitest(root, options = {}) {
  /** @type {{ projects: readonly string[], failed: Set<string>, timedOut: Set<string>, cancelled: boolean }} */
  let running = {
    projects: [],
    failed: new Set(),
    timedOut: new Set(),
    cancelled: false,
  }

  /** @param {string} project */
  function fail(project) {
    running.failed.add(project)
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
          if (onlyTimeouts(errors ?? [])) {
            running.timedOut.add(test.project.name)
          } else fail(test.project.name)
        },
        // A hook that throws inside a `describe` fails the module without
        // failing a test.
        onTestModuleEnd(module) {
          if (module.state() !== "failed") return
          if (onlyTimeouts(errorsOf(module))) {
            running.timedOut.add(module.project.name)
          } else fail(module.project.name)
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
    const run = { projects: listed, failed: new Set(), timedOut: new Set() }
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

  return {
    projects: [...projects.keys()],
    specsOf,

    /**
     * Runs the test files until every listed project has failed. A project
     * whose only failures are timeouts gets its files run once more.
     * @param {TestSpecification[]} files
     * @param {readonly string[]} listed
     * @returns {Promise<Run>}
     */
    async test(files, listed) {
      const run = await once(files, listed)
      const again = timedOutOnly(listed, run)
      if (run.errors.length || !again.length) return run
      const theirs = files.filter((file) => again.includes(file.project.name))
      return withRerun(run, await once(theirs, again))
    },

    /**
     * The test files of a project that import one of the files.
     * @param {string} project
     * @param {string[]} files
     */
    reaching(project, files) {
      const environments = projects.get(project)?.vite.environments ?? {}
      const graphs = Object.values(environments).map((e) => e.moduleGraph)
      return testsReaching(graphs, files, specsOf(project))
    },

    /** @param {string} file */
    changed(file) {
      vitest.invalidateFile(file)
    },

    close: () => vitest.close(),
  }
}

export { openVitest }
