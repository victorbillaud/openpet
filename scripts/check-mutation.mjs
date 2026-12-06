/** @typedef {import("./mutations.mjs").Edit} Edit */
/** @typedef {"caught" | "survived" | "error" | "timed out"} Verdict */
/**
 * @typedef {object} Run
 * @property {ReadonlySet<string>} failed The projects with a failure that is not a test timeout.
 * @property {ReadonlySet<string>} timedOut The projects with a test or a hook that timed out.
 * @property {readonly string[]} errors
 */
/** @typedef {Run | "timed out"} Outcome */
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
    failed: new Set([...run.failed, ...rerun.failed]),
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
    `Only test timeouts in ${timedOutOnly(projects, run).join(", ")}.`
  )
}

export {
  applyEdits,
  errorOf,
  testsReaching,
  timedOutOnly,
  verdictOf,
  withRerun,
}
