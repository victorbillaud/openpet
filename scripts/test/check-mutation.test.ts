import { describe, expect, test } from "vitest"
import { applyEdits, testsReaching, verdictOf } from "../check-mutation.mjs"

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

describe("the verdict", () => {
  test.each([
    [["unit"], [], "survived"],
    [["unit", "aliveness"], ["unit"], "survived"],
    [["unit", "aliveness"], ["aliveness", "unit"], "caught"],
    [["unit"], ["unit", "budget"], "caught"],
  ])(
    "of a mutation listing %j when %j fail is %s",
    (listed, failed, verdict) => {
      expect(verdictOf(listed, { failed: new Set(failed), errors: [] })).toBe(
        verdict
      )
    }
  )

  test("is an error when the run reports an unhandled error, even if every project failed", () => {
    expect(
      verdictOf(["unit"], { failed: new Set(["unit"]), errors: ["boom"] })
    ).toBe("error")
  })

  test("is never caught when the mutation timed out", () => {
    expect(verdictOf(["unit"], "timed out")).toBe("timed out")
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
