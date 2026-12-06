import { describe, expect, test } from "vitest"
import {
  applyEdits,
  errorOf,
  testsReaching,
  timedOutOnly,
  verdictOf,
  withRerun,
} from "../check-mutation.mjs"

type Module = { id: string; file: string; importers: Set<Module> }

/** A module graph built from the importers of each file. */
function graph(importers: Record<string, string[]>) {
  const modules = new Map<string, Module>()
  const module = (file: string) => {
    if (!modules.has(file)) {
      modules.set(file, { id: file, file, importers: new Set() })
    }
    return modules.get(file)!
  }
  for (const [file, by] of Object.entries(importers)) {
    for (const importer of by) module(file).importers.add(module(importer))
  }
  return {
    getModulesByFile: (file: string) =>
      modules.has(file) ? new Set([module(file)]) : undefined,
  }
}

const specs = ["/test/b.test.ts", "/test/c.test.ts"].map((moduleId) => ({
  moduleId,
}))
const reached = (
  graphs: ReturnType<typeof graph>[],
  files: string[]
): string[] => testsReaching(graphs, files, specs).map((spec) => spec.moduleId)

describe("applying a mutation's edits", () => {
  test("replaces each text, the next edit of a file seeing the last", () => {
    const mutated = applyEdits(
      [
        ["a.ts", "one", "1"],
        ["a.ts", "1 two", "1 2"],
        ["b.ts", "three", "3"],
      ],
      new Map([
        ["a.ts", "one two"],
        ["b.ts", "three"],
      ])
    )
    expect(Object.fromEntries(mutated)).toEqual({ "a.ts": "1 2", "b.ts": "3" })
  })

  test.each([
    ["never", "two three"],
    ["twice", "one one"],
  ])("throws when the text occurs %s", (_, source) => {
    expect(() =>
      applyEdits([["a.ts", "one", "1"]], new Map([["a.ts", source]]))
    ).toThrow('a.ts must contain exactly one "one".')
  })
})

const run = (
  failed: string[],
  timedOut: string[] = [],
  errors: string[] = []
) => ({
  failed: new Set(failed),
  timedOut: new Set(timedOut),
  errors,
})

describe("the verdict", () => {
  test.each([
    [["unit"], [], "survived"],
    [["unit", "aliveness"], ["unit"], "survived"],
    [["unit", "aliveness"], ["aliveness", "unit"], "caught"],
    [["unit"], ["unit", "budget"], "caught"],
  ])(
    "of a mutation listing %j when %j fail is %s",
    (listed, failed, verdict) => {
      expect(verdictOf(listed, run(failed))).toBe(verdict)
    }
  )

  test("is an error when the run reports an unhandled error, even if every project failed", () => {
    expect(verdictOf(["unit"], run(["unit"], [], ["boom"]))).toBe("error")
  })

  test("is never caught when the mutation timed out", () => {
    expect(verdictOf(["unit"], "timed out")).toBe("timed out")
  })

  test("is an error, never caught or survived, when a listed project only has test timeouts", () => {
    expect(verdictOf(["unit"], run([], ["unit"]))).toBe("error")
    expect(verdictOf(["unit", "budget"], run(["unit"], ["budget"]))).toBe(
      "error"
    )
  })

  test("is caught when a listed project fails beside its timeouts", () => {
    expect(verdictOf(["unit"], run(["unit"], ["unit"]))).toBe("caught")
  })

  test("ignores the timeouts of a project the mutation doesn't list", () => {
    expect(verdictOf(["unit"], run([], ["budget"]))).toBe("survived")
    expect(verdictOf(["unit"], run(["unit"], ["budget"]))).toBe("caught")
  })
})

describe("the projects whose tests only timed out", () => {
  test("are the listed ones with a timeout and no other failure", () => {
    const outcome = run(["unit"], ["unit", "budget", "demo"])
    expect(timedOutOnly(["unit", "budget"], outcome)).toEqual(["budget"])
    expect(timedOutOnly(["unit"], outcome)).toEqual([])
  })

  test("after their rerun, have failed if the rerun fails", () => {
    const rerun = withRerun(run(["unit"], ["budget"]), run(["budget"]))
    expect(verdictOf(["unit", "budget"], rerun)).toBe("caught")
  })

  test("after their rerun, still give an error if they time out again", () => {
    const rerun = withRerun(run(["unit"], ["budget"]), run([], ["budget"]))
    expect(verdictOf(["unit", "budget"], rerun)).toBe("error")
    expect(errorOf(["unit", "budget"], rerun)).toBe(
      "Only test timeouts in budget."
    )
  })

  test("after their rerun, have not failed if the rerun passes", () => {
    const rerun = withRerun(run(["unit"], ["budget"]), run([]))
    expect(verdictOf(["unit", "budget"], rerun)).toBe("survived")
  })

  test("after their rerun, give an error if the rerun reports one", () => {
    const rerun = withRerun(run([], ["unit"]), run(["unit"], [], ["boom"]))
    expect(verdictOf(["unit"], rerun)).toBe("error")
    expect(errorOf(["unit"], rerun)).toBe("boom")
  })
})

describe("the test files a mutation runs", () => {
  const project = graph({
    "/src/a.ts": ["/src/b.ts"],
    "/src/b.ts": ["/test/b.test.ts"],
    "/src/c.ts": ["/test/c.test.ts"],
    "/src/unused.ts": ["/src/other.ts"],
  })

  test("are those importing an edited file, directly or not", () => {
    expect(reached([project], ["/src/a.ts"])).toEqual(["/test/b.test.ts"])
    expect(reached([project], ["/src/a.ts", "/src/c.ts"]).sort()).toEqual([
      "/test/b.test.ts",
      "/test/c.test.ts",
    ])
  })

  test("are found in any of the project's module graphs", () => {
    expect(reached([graph({}), project], ["/src/c.ts"])).toEqual([
      "/test/c.test.ts",
    ])
  })

  test.each([
    ["is in no module graph", "/eslint.config.mjs"],
    ["is imported by no test file", "/src/unused.ts"],
  ])("are all of the project's when the edited file %s", (_, file) => {
    expect(reached([project], [file])).toEqual(specs.map((s) => s.moduleId))
  })

  test("are found through an import cycle", () => {
    const cycle = graph({
      "/src/a.ts": ["/src/b.ts"],
      "/src/b.ts": ["/src/a.ts", "/test/c.test.ts"],
    })
    expect(reached([cycle], ["/src/a.ts"])).toEqual(["/test/c.test.ts"])
  })
})
