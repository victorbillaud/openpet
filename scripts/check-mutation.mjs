/** @typedef {import("./mutations.mjs").Edit} Edit */
/** @typedef {"caught" | "survived" | "error" | "timed out"} Verdict */
/** @typedef {{ failed: ReadonlySet<string>, errors: readonly string[] }} Run */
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
 * @param {readonly string[]} projects The projects the mutation lists.
 * @param {Outcome} outcome
 * @returns {Verdict}
 */
function verdictOf(projects, outcome) {
  if (outcome === "timed out") return "timed out"
  if (outcome.errors.length) return "error"
  return projects.every((project) => outcome.failed.has(project))
    ? "caught"
    : "survived"
}

export { applyEdits, testsReaching, verdictOf }
