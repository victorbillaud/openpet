/** @typedef {import("./mutations.mjs").Edit} Edit */
/** @typedef {"caught" | "survived" | "error" | "timed out"} Verdict */
/**
 * @typedef {object} Run
 * @property {ReadonlyMap<string, string>} failed The projects with a failure that is not a test timeout, each with the test file that failed first.
 * @property {ReadonlyMap<string, string>} timedOut The projects with a test or a hook that timed out, each with the first test file where one did.
 * @property {readonly string[]} errors
 */
/** @typedef {Run | "timed out"} Outcome */
/** @typedef {Record<string, Record<string, string>>} Killers For each mutation's name, the test file that caught it in each project it lists. */
/** @typedef {{ id: string | null, file: string | null, importers: Set<ModuleNode> }} ModuleNode */
/** @typedef {{ getModulesByFile(file: string): Set<ModuleNode> | undefined }} ModuleGraph */

/**
 * @param {Edit[]} edits
 * @param {ReadonlyMap<string, string>} originals The source of each edited file.
 * @returns {Map<string, string>} The mutated source of each edited file.
 */
function applyEdits(edits, originals) {
  /** @type {Map<string, string>} */
  const mutated = new Map()
  for (const [file, from, to] of edits) {
    const source = mutated.get(file) ?? originals.get(file) ?? ""
    if (source.split(from).length !== 2) {
      throw new Error(
        `${file} must contain exactly one ${JSON.stringify(from)}.`
      )
    }
    mutated.set(file, source.replace(from, to))
  }
  return mutated
}

/**
 * The test files that import one of the files, directly or not. Every test
 * file when none does, since a test may read a file without importing it.
 * @template {{ moduleId: string }} Spec
 * @param {ModuleGraph[]} graphs
 * @param {string[]} files
 * @param {Spec[]} specs
 * @returns {Spec[]}
 */
function testsReaching(graphs, files, specs) {
  const byModule = new Map(specs.map((spec) => [spec.moduleId, spec]))
  /** @type {Set<Spec>} */
  const reached = new Set()
  /** @type {Set<ModuleNode>} */
  const seen = new Set()
  const queue = graphs.flatMap((graph) =>
    files.flatMap((file) => [...(graph.getModulesByFile(file) ?? [])])
  )
  for (const node of queue) {
    if (seen.has(node)) continue
    seen.add(node)
    const spec = byModule.get(node.id ?? "") ?? byModule.get(node.file ?? "")
    if (spec) reached.add(spec)
    queue.push(...node.importers)
  }
  return reached.size ? [...reached] : specs
}

/**
 * The listed projects whose only failures are timeouts. A busy machine can
 * time a test out, so these have not failed.
 * @param {readonly string[]} projects The projects the mutation lists.
 * @param {Run} run
 */
function timedOutOnly(projects, run) {
  return projects.filter(
    (project) => run.timedOut.has(project) && !run.failed.has(project)
  )
}

/**
 * A run and the rerun of the projects that only timed out in it, as one run.
 * @param {Run} run
 * @param {Run} rerun
 * @returns {Run}
 */
function withRerun(run, rerun) {
  return {
    failed: new Map([...run.failed, ...rerun.failed]),
    timedOut: rerun.timedOut,
    errors: rerun.errors,
  }
}

/**
 * @param {readonly string[]} projects The projects the mutation lists.
 * @param {Outcome} outcome
 * @returns {Verdict}
 */
function verdictOf(projects, outcome) {
  if (outcome === "timed out") return "timed out"
  if (outcome.errors.length) return "error"
  if (projects.every((project) => outcome.failed.has(project))) return "caught"
  return timedOutOnly(projects, outcome).length ? "error" : "survived"
}

/**
 * Why a mutation could not be checked.
 * @param {readonly string[]} projects The projects the mutation lists.
 * @param {Run} run
 */
function errorOf(projects, run) {
  return (
    run.errors[0] ??
    `Only test timeouts in ${timedOutOnly(projects, run)
      .map((project) => `${project} (${run.timedOut.get(project)})`)
      .join(", ")}.`
  )
}

/**
 * The remembered test files of a mutation, one for each project it lists.
 * None when one is missing, since only all of them together can catch it.
 * @param {Killers} killers
 * @param {{ name: string, projects: readonly string[] }} mutation
 * @returns {[project: string, file: string][]}
 */
function killersOf(killers, { name, projects }) {
  const known = killers[name]
  const files = projects.flatMap((project) => {
    const file = known && Object.hasOwn(known, project) && known[project]
    return file ? [/** @type {[string, string]} */ ([project, file])] : []
  })
  return files.length === projects.length ? files : []
}

/**
 * What a full run remembers, as the text of its file: for each mutation
 * caught, the test file that failed first in each project it lists. Sorted,
 * so the file changes only where a killer does.
 * @param {readonly { name: string, projects: readonly string[], outcome: Outcome }[]} checked
 */
function killersText(checked) {
  /** @type {[string, Record<string, string>][]} */
  const entries = []
  for (const { name, projects, outcome } of checked) {
    if (verdictOf(projects, outcome) !== "caught" || outcome === "timed out") {
      continue
    }
    const files = [...projects].sort().map((project) => {
      return [project, outcome.failed.get(project) ?? ""]
    })
    entries.push([name, Object.fromEntries(files)])
  }
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return JSON.stringify(Object.fromEntries(entries), null, 2) + "\n"
}

// A change to one of these can change any verdict.
const reachesAll =
  /^(vitest\.config\.ts|pnpm-lock\.yaml|scripts\/(mutate|mutate-instance|mutate-vitest|check-mutation)\.mjs)$/

/**
 * The mutations a quick check runs after a change: those that edit a changed
 * file, those whose remembered killer changed, and those that are new,
 * changed or without a killer. All of them when the Vitest config, the
 * lockfile or the runner changed. Not a verdict on the list: a change in one
 * file can free a mutation in another.
 * @template {{ name: string, edits: Edit[], projects: string[] }} Mutation
 * @param {readonly Mutation[]} mutations
 * @param {{ changed: readonly string[], before: readonly Mutation[], killers: Killers }} since The changed files, the mutations as they were and the remembered killers.
 * @returns {readonly Mutation[]}
 */
function touched(mutations, { changed, before, killers }) {
  if (changed.some((file) => reachesAll.test(file))) return mutations
  const files = new Set(changed)
  const was = new Map(before.map((m) => [m.name, JSON.stringify(m)]))
  return mutations.filter((mutation) => {
    const known = killersOf(killers, mutation)
    return (
      was.get(mutation.name) !== JSON.stringify(mutation) ||
      !known.length ||
      mutation.edits.some(([file]) => files.has(file)) ||
      known.some(([, file]) => files.has(file))
    )
  })
}

/**
 * How many instances check mutations side by side, and how many Vitest
 * workers each one gets. Provisional.
 * @param {number} cores
 */
function sharesOf(cores) {
  return {
    jobs: Math.max(1, Math.min(4, Math.floor(cores / 2))),
    workers: cores <= 2 ? 1 : cores <= 4 ? 2 : 3,
  }
}

/**
 * Checks every item, each on the first free lane, and reports each result
 * once every earlier item has reported. When a report returns false, no
 * further item is handed out.
 * @template Item, Result
 * @param {readonly Item[]} items
 * @param {readonly Promise<(item: Item) => Promise<Result>>[]} lanes Each lane takes items from when it resolves.
 * @param {(item: Item, result: Result) => boolean} report
 * @returns {Promise<number>} How many items were never checked.
 */
async function spread(items, lanes, report) {
  /** @type {Map<number, Result>} */
  const results = new Map()
  let next = 0
  let reported = 0
  let stopped = false
  await Promise.all(
    lanes.map(async (lane) => {
      const check = await lane
      while (!stopped && next < items.length) {
        const index = next++
        const item = items[index]
        if (item === undefined) continue
        results.set(index, await check(item))
        for (; results.has(reported); reported++) {
          const result = results.get(reported)
          const earlier = items[reported]
          if (earlier === undefined || result === undefined) continue
          if (!report(earlier, result)) stopped = true
        }
      }
    })
  )
  return items.length - results.size
}

export {
  applyEdits,
  errorOf,
  killersOf,
  killersText,
  sharesOf,
  spread,
  testsReaching,
  timedOutOnly,
  touched,
  verdictOf,
  withRerun,
}
