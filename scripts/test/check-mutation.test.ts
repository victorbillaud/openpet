import { describe, expect, test } from "vitest"
import {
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
  failed: new Map(failed.map((project) => [project, `${project}.test.ts`])),
  timedOut: new Map(timedOut.map((project) => [project, `${project}.test.ts`])),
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
      "Only test timeouts in budget (budget.test.ts)."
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

describe("the remembered killers of a mutation", () => {
  const killers = {
    "a claim never releases": { unit: "a.test.ts", determinism: "b.test.ts" },
    toString: { unit: "c.test.ts" },
  }

  test("are the test file of each project it lists, in the order it lists them", () => {
    expect(
      killersOf(killers, {
        name: "a claim never releases",
        projects: ["determinism", "unit"],
      })
    ).toEqual([
      ["determinism", "b.test.ts"],
      ["unit", "a.test.ts"],
    ])
  })

  test.each([
    [
      "one of its projects has none",
      "a claim never releases",
      ["unit", "budget"],
    ],
    ["the mutation is new", "no gap after a release", ["unit"]],
    ["its name is a property of every object", "constructor", ["unit"]],
    ["a project is a property of every object", "toString", ["constructor"]],
  ])("are none when %s", (_, name, projects) => {
    expect(killersOf(killers, { name, projects })).toEqual([])
  })

  test("are found for a mutation named like a property of every object", () => {
    expect(
      killersOf(killers, { name: "toString", projects: ["unit"] })
    ).toEqual([["unit", "c.test.ts"]])
  })
})

describe("what a full run remembers", () => {
  const checked = [
    {
      name: "b",
      projects: ["unit", "budget"],
      outcome: run(["unit", "budget"]),
    },
    { name: "a", projects: ["unit"], outcome: run(["unit", "demo"]) },
    { name: "survives", projects: ["unit", "budget"], outcome: run(["unit"]) },
    {
      name: "errors",
      projects: ["unit"],
      outcome: run(["unit"], [], ["boom"]),
    },
    { name: "times out", projects: ["unit"], outcome: "timed out" as const },
  ]

  test("is the first failing test file of each listed project, for the mutations caught, sorted by name then project", () => {
    expect(killersText(checked)).toBe(
      [
        "{",
        '  "a": {',
        '    "unit": "unit.test.ts"',
        "  },",
        '  "b": {',
        '    "budget": "budget.test.ts",',
        '    "unit": "unit.test.ts"',
        "  }",
        "}",
        "",
      ].join("\n")
    )
  })

  test("is the same text whatever the order of the mutations", () => {
    expect(killersText([...checked].reverse())).toBe(killersText(checked))
  })

  test("reads back as the killers it holds", () => {
    expect(
      killersOf(JSON.parse(killersText(checked)), {
        name: "b",
        projects: ["unit", "budget"],
      })
    ).toEqual([
      ["unit", "unit.test.ts"],
      ["budget", "budget.test.ts"],
    ])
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

describe("the instances a run starts", () => {
  test.each([
    [1, { jobs: 1, workers: 1 }],
    [2, { jobs: 1, workers: 1 }],
    [3, { jobs: 1, workers: 2 }],
    [4, { jobs: 2, workers: 2 }],
    [6, { jobs: 3, workers: 3 }],
    [8, { jobs: 4, workers: 3 }],
    [15, { jobs: 4, workers: 3 }],
  ])("on %i cores are %j", (cores, shares) => {
    expect(sharesOf(cores)).toEqual(shares)
  })
})

describe("spreading mutations over instances", () => {
  /** A lane that takes `ms` for each item and notes what it was given. */
  const lane = (ms: number, given: string[] = []) => ({
    given,
    check: Promise.resolve(async (item: string) => {
      given.push(item)
      await new Promise((done) => setTimeout(done, ms))
      return item.toUpperCase()
    }),
  })
  const items = ["a", "b", "c", "d", "e", "f"]

  test("checks every item once and reports each in the order of the list, whichever lane ends first", async () => {
    const slow = lane(30)
    const fast = lane(1)
    const reported: string[] = []
    const unchecked = await spread(
      items,
      [slow.check, fast.check],
      (item, result) => {
        reported.push(`${item}${result}`)
        return true
      }
    )
    expect(reported).toEqual(["aA", "bB", "cC", "dD", "eE", "fF"])
    expect([...slow.given, ...fast.given].sort()).toEqual(items)
    expect(slow.given.length).toBeGreaterThan(0)
    expect(fast.given.length).toBeGreaterThan(slow.given.length)
    expect(unchecked).toBe(0)
  })

  test("hands items to a lane only from when it is ready", async () => {
    const early = lane(5)
    const late = lane(5)
    const ready = new Promise((done) => setTimeout(done, 12)).then(
      () => late.check
    )
    await spread(items, [early.check, ready], () => true)
    expect(early.given.slice(0, 2)).toEqual(["a", "b"])
    expect(late.given.length).toBeGreaterThan(0)
    expect(late.given).not.toContain("a")
  })

  test("hands out nothing more once a report says stop, and still reports what was being checked", async () => {
    const one = lane(5)
    const two = lane(20)
    const reported: string[] = []
    const unchecked = await spread(items, [one.check, two.check], (item) => {
      reported.push(item)
      return item !== "a"
    })
    expect(reported).toEqual(["a", "b"])
    expect([...one.given, ...two.given].sort()).toEqual(["a", "b"])
    expect(unchecked).toBe(4)
  })

  test("holds a result back until every earlier item has reported", async () => {
    const reported: string[] = []
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    const waits = Promise.resolve(async (item: string) => {
      if (item === "a") await held
      return item
    })
    const other = lane(1)
    const all = spread(["a", "b", "c"], [waits, other.check], (item) => {
      reported.push(item)
      return true
    })
    await new Promise((done) => setTimeout(done, 30))
    expect(other.given).toEqual(["b", "c"])
    expect(reported).toEqual([])
    release()
    expect(await all).toBe(0)
    expect(reported).toEqual(["a", "b", "c"])
  })
})

describe("the mutations a quick check runs", () => {
  type Mutation = Parameters<typeof touched>[0][number]
  const mutation = (name: string, file: string, to = "2"): Mutation => ({
    name,
    edits: [[file, "1", to]],
    projects: ["unit"],
  })
  const list = [
    mutation("a", "src/a.ts"),
    mutation("b", "src/b.ts"),
    mutation("c", "src/c.ts"),
  ]
  const killers = {
    a: { unit: "test/a.test.ts" },
    b: { unit: "test/b.test.ts" },
    c: { unit: "test/c.test.ts" },
  }
  const names = (since: Partial<Parameters<typeof touched>[1]>) =>
    touched(list, { changed: [], before: list, killers, ...since }).map(
      ({ name }) => name
    )

  test("are none when nothing changed", () => {
    expect(names({})).toEqual([])
  })

  test("are those that edit a changed file", () => {
    expect(names({ changed: ["src/b.ts", "README.md"] })).toEqual(["b"])
  })

  test("are those whose remembered killer changed", () => {
    expect(names({ changed: ["test/c.test.ts"] })).toEqual(["c"])
  })

  test("are those that are new", () => {
    expect(names({ before: [list[0]!, list[2]!] })).toEqual(["b"])
    expect(names({ before: [] })).toEqual(["a", "b", "c"])
  })

  test("are those whose edits or projects changed", () => {
    const edited = mutation("a", "src/a.ts", "3")
    const listed = { ...mutation("c", "src/c.ts"), projects: ["budget"] }
    expect(names({ before: [edited, list[1]!, listed] })).toEqual(["a", "c"])
  })

  test("are those with no killer remembered for a project they list", () => {
    expect(
      names({ killers: { a: killers.a, c: { budget: "x.test.ts" } } })
    ).toEqual(["b", "c"])
  })

  test.each([
    "vitest.config.ts",
    "pnpm-lock.yaml",
    "scripts/mutate.mjs",
    "scripts/mutate-instance.mjs",
    "scripts/mutate-vitest.mjs",
    "scripts/check-mutation.mjs",
  ])("are all of them when %s changed", (file) => {
    expect(names({ changed: [file] })).toEqual(["a", "b", "c"])
  })

  test("are not all of them for a file merely named like one of those", () => {
    expect(
      names({ changed: ["docs/vitest.config.ts", "scripts/mutations.mjs"] })
    ).toEqual([])
  })
})
