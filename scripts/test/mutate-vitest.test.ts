import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { openVitest } from "../mutate-vitest.mjs"

// These tests start a real Vitest on a few test files written here, so they
// also fail when a Vitest upgrade changes what the runner relies on.
const imports = `
  import { existsSync, readFileSync, writeFileSync } from "node:fs"
  import { beforeAll, describe, expect, test } from "vitest"
  const ran = new URL("ran", import.meta.url)
`
const files: Record<string, string> = {
  "passes/a.test.js": `test("passes", () => {})`,
  "fails/a.test.js": `test("fails", () => { expect(1).toBe(2) })`,
  "slow/a.test.js": `test("is slow", () => new Promise((done) => setTimeout(done, 2000)))`,
  "slow-hook/a.test.js": `
    beforeAll(() => new Promise((done) => setTimeout(done, 2000)))
    test("passes", () => {})`,
  "slow-and-fails/a.test.js": `
    test("is slow", () => new Promise((done) => setTimeout(done, 2000)))
    test("fails", () => { expect(1).toBe(2) })`,
  "hook-throws/a.test.js": `
    describe("a suite", () => {
      beforeAll(() => { throw new Error("no") })
      test("passes", () => {})
    })`,
  "broken/a.test.js": `import "./missing.js"\ntest("passes", () => {})`,
  "slow-once-then-fails/a.test.js": `
    test("is slow once", async () => {
      if (existsSync(ran)) expect(1).toBe(2)
      writeFileSync(ran, "")
      await new Promise((done) => setTimeout(done, 2000))
    })`,
  "slow-once-then-passes/a.test.js": `
    test("is slow once", async () => {
      if (existsSync(ran)) return
      writeFileSync(ran, "")
      await new Promise((done) => setTimeout(done, 2000))
    })`,
  "fails-late/a.test.js": `
    test("fails late", async () => {
      await new Promise((done) => setTimeout(done, 500))
      expect(1).toBe(2)
    })`,
  "stuck/a.test.js": `test("fails", () => { expect(1).toBe(2) })`,
  "stuck/b.test.js": `
    test("computes for 40 s", () => {
      const end = Date.now() + 40_000
      while (Date.now() < end);
    })`,
  "src/value.js": `export const value = 1\n`,
  "src/text.txt": `one\n`,
  "uses/a.test.js": `
    import { value } from "../src/value.js"
    test("is 1, checked late", async () => {
      await new Promise((done) => setTimeout(done, 300))
      expect(value).toBe(1)
    })`,
  "uses/b.test.js": `
    import { value } from "../src/value.js"
    test("is 1", () => { expect(value).toBe(1) })
    test("is not 3", () => { expect(value).not.toBe(3) })`,
  "uses/c.test.js": `test("passes", () => {})`,
  "uses/d.test.js": `
    test("reads no decimal", () => {
      expect(readFileSync(new URL("../src/value.js", import.meta.url), "utf8")).not.toContain("1.0")
    })`,
  "reads/a.test.js": `test("passes", () => {})`,
  "reads/b.test.js": `
    test("reads one", () => {
      expect(readFileSync(new URL("../src/text.txt", import.meta.url), "utf8")).toBe("one\\n")
    })`,
  "rejects/a.test.js": `test("passes", () => { void Promise.reject(new Error("later")) })`,
}
const quick = { testTimeout: 50, hookTimeout: 50 }
const patient = new Set(["fails-late", "stuck", "uses", "reads"])
const projects = [...new Set(Object.keys(files).map(dirname))].filter(
  (name) => name !== "src"
)

let root: string
let vitest: Awaited<ReturnType<typeof openVitest>>

beforeAll(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "openpet-mutate-test-")))
  for (const [file, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    const test = file.endsWith(".test.js")
    writeFileSync(join(root, file), test ? imports + source : source)
  }
  const repo = join(dirname(fileURLToPath(import.meta.url)), "../..")
  symlinkSync(join(repo, "node_modules"), join(root, "node_modules"))
  // Some tests need their files to start together, whatever cap the outer
  // run was given.
  delete process.env["VITEST_MAX_WORKERS"]
  vitest = await openVitest(root, {
    config: false,
    maxWorkers: 4,
    projects: projects.map((name) => ({
      test: {
        name,
        include: [`${name}/*.test.js`],
        ...(patient.has(name) ? {} : quick),
      },
    })),
  })
}, 60_000)

afterAll(async () => {
  await vitest.close()
  rmSync(root, { recursive: true, force: true })
})

const run = async (...projects: string[]) => {
  const { failed, timedOut, errors } = await vitest.test(
    projects.flatMap(vitest.specsOf),
    projects
  )
  return { failed: [...failed.keys()], timedOut: [...timedOut.keys()], errors }
}

describe("a run of test files", { timeout: 60_000 }, () => {
  test("lists the projects and their test files", () => {
    expect(vitest.projects.sort()).toEqual([...projects].sort())
    expect(vitest.specsOf("fails").map((spec) => spec.moduleId)).toEqual([
      join(root, "fails/a.test.js"),
    ])
  })

  test("fails no project when every test passes", async () => {
    expect(await run("passes")).toEqual({
      failed: [],
      timedOut: [],
      errors: [],
    })
  })

  test("fails the project of a failing test, and no other", async () => {
    expect(await run("passes", "fails")).toEqual({
      failed: ["fails"],
      timedOut: [],
      errors: [],
    })
  })

  test.each(["slow", "slow-hook"])(
    "counts a project whose only failure is a timeout, in %s, also when run again, as timed out and not as failed",
    async (project) => {
      expect(await run(project)).toEqual({
        failed: [],
        timedOut: [project],
        errors: [],
      })
    }
  )

  test("runs the files of a timed out project once more, and fails it if they then fail", async () => {
    expect(await run("slow-once-then-fails")).toEqual({
      failed: ["slow-once-then-fails"],
      timedOut: [],
      errors: [],
    })
  })

  test("runs the files of a timed out project once more, and forgets the timeout if they then pass", async () => {
    expect(await run("slow-once-then-passes")).toEqual({
      failed: [],
      timedOut: [],
      errors: [],
    })
  })

  test("names the test file that timed out", async () => {
    const { timedOut } = await vitest.test(vitest.specsOf("slow"), ["slow"])
    expect(Object.fromEntries(timedOut)).toEqual({ slow: "slow/a.test.js" })
  })

  test("fails a project with a failing test beside a timeout", async () => {
    expect((await run("slow-and-fails")).failed).toEqual(["slow-and-fails"])
  })

  test.each(["hook-throws", "broken"])(
    "fails a project when no test fails but %s does",
    async (project) => {
      expect(await run(project)).toEqual({
        failed: [project],
        timedOut: [],
        errors: [],
      })
    }
  )

  test("goes on until every listed project has failed", async () => {
    expect((await run("fails", "fails-late")).failed.sort()).toEqual([
      "fails",
      "fails-late",
    ])
  })

  test("stops at once when every listed project has failed, without waiting for a test that is still computing", async () => {
    const started = Date.now()
    expect(await run("stuck")).toEqual({
      failed: ["stuck"],
      timedOut: [],
      errors: [],
    })
    expect(Date.now() - started).toBeLessThan(20_000)
  })

  test("runs again after it stopped at once", async () => {
    await run("stuck")
    expect(await run("passes", "fails")).toEqual({
      failed: ["fails"],
      timedOut: [],
      errors: [],
    })
  })

  test("reports an unhandled error", async () => {
    const { failed, errors } = await run("rejects")
    expect(failed).toEqual([])
    expect(errors).toEqual(["later"])
  })
})

describe("checking a mutation", { timeout: 60_000 }, () => {
  type Mutation = Parameters<typeof vitest.check>[0]
  const edit = (
    file: string,
    from: string,
    to: string,
    ...projects: string[]
  ): Mutation => ({ edits: [[file, from, to]], projects })
  const two = edit("src/value.js", "= 1", "= 2", "uses")
  const check = async (
    mutation: Mutation,
    killers?: Parameters<typeof vitest.check>[1]
  ) => {
    const { failed, timedOut, errors } = await vitest.check(mutation, killers)
    return {
      failed: Object.fromEntries(failed),
      timedOut: [...timedOut.keys()],
      errors,
    }
  }
  const source = (file: string) => readFileSync(join(root, file), "utf8")

  test("runs the test files that import the edited file, and names the one that fails first", async () => {
    expect(await check(two)).toEqual({
      failed: { uses: "uses/b.test.js" },
      timedOut: [],
      errors: [],
    })
  })

  test("leaves the edited file as it was, caught or not", async () => {
    await check(two)
    await check(edit("src/value.js", "= 1", "= 4", "reads"))
    expect(source("src/value.js")).toBe("export const value = 1\n")
  })

  test("runs the remembered killers first, and stops when they catch it", async () => {
    expect((await check(two, [["uses", "uses/a.test.js"]])).failed).toEqual({
      uses: "uses/a.test.js",
    })
  })

  test.each([
    ["no longer catches it", "uses/c.test.js"],
    ["no longer exists", "uses/gone.test.js"],
  ])(
    "goes on with the files that import the edited file when a remembered killer %s",
    async (_, killer) => {
      expect((await check(two, [["uses", killer]])).failed).toEqual({
        uses: "uses/b.test.js",
      })
    }
  )

  test("runs the whole project when no test file imports the edited file", async () => {
    const mutation = edit("src/text.txt", "one", "two", "reads")
    expect((await check(mutation)).failed).toEqual({ reads: "reads/b.test.js" })
    expect(source("src/text.txt")).toBe("one\n")
  })

  test("runs the whole projects before it calls a mutation survived, so a test file that only reads the edited file catches it", async () => {
    const decimal = edit("src/value.js", "= 1", "= 1.0", "uses")
    expect((await check(decimal)).failed).toEqual({ uses: "uses/d.test.js" })
  })

  test("names the first test file to fail in a project, not a later one", async () => {
    const both = { ...two, projects: ["uses", "fails-late"] }
    expect((await check(both)).failed).toEqual({
      uses: "uses/b.test.js",
      "fails-late": "fails-late/a.test.js",
    })
  })

  test("fails no project for a mutation no test catches", async () => {
    const mutation = edit(
      "src/value.js",
      "export const",
      "export  const",
      "uses",
      "reads"
    )
    expect(await check(mutation)).toEqual({
      failed: {},
      timedOut: [],
      errors: [],
    })
  })

  test("is not caught when only one of the listed projects fails", async () => {
    expect(
      (await check({ ...two, projects: ["uses", "reads"] })).failed
    ).toEqual({ uses: "uses/b.test.js" })
  })

  test("throws, and writes nothing, when an edit doesn't apply once", async () => {
    await expect(
      check(edit("src/value.js", "= 5", "= 6", "uses"))
    ).rejects.toThrow('src/value.js must contain exactly one "= 5".')
    expect(source("src/value.js")).toBe("export const value = 1\n")
  })
})
