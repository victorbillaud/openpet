import {
  mkdirSync,
  mkdtempSync,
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
  import { existsSync, writeFileSync } from "node:fs"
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
  "rejects/a.test.js": `test("passes", () => { void Promise.reject(new Error("later")) })`,
}
const quick = { testTimeout: 50, hookTimeout: 50 }

let root: string
let vitest: Awaited<ReturnType<typeof openVitest>>

beforeAll(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "openpet-mutate-test-")))
  for (const [file, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), imports + source)
  }
  const repo = join(dirname(fileURLToPath(import.meta.url)), "../..")
  symlinkSync(join(repo, "node_modules"), join(root, "node_modules"))
  vitest = await openVitest(root, {
    config: false,
    projects: Object.keys(files).map((file) => {
      const name = dirname(file)
      return { test: { name, include: [`${name}/*.test.js`], ...quick } }
    }),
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
  return { failed: [...failed], timedOut: [...timedOut], errors }
}

describe("a run of test files", { timeout: 60_000 }, () => {
  test("lists the projects and their test files", () => {
    expect(vitest.projects.sort()).toEqual(
      Object.keys(files).map(dirname).sort()
    )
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

  test("reports an unhandled error", async () => {
    const { failed, errors } = await run("rejects")
    expect(failed).toEqual([])
    expect(errors).toEqual(["later"])
  })
})
