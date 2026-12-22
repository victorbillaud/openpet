import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { checkDeps } from "../check-deps.mjs"

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const script = join(repo, "scripts", "check-deps.mjs")

function workspace(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "openpet-deps-"))
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  return root
}

function pkg(name: string, dependencies: Record<string, string> = {}) {
  return JSON.stringify({ name: `@openpet/${name}`, dependencies })
}

function renderer(source: string) {
  return workspace({
    "packages/renderer-canvas/package.json": pkg("renderer-canvas"),
    "packages/renderer-canvas/src/index.ts": source,
  })
}

function playhead(source: string) {
  return workspace({
    "packages/playhead/package.json": pkg("playhead"),
    "packages/playhead/src/index.ts": source,
  })
}

function agentKit(source: string) {
  return workspace({
    "packages/agent-kit/package.json": pkg("agent-kit"),
    "packages/agent-kit/src/index.ts": source,
  })
}

describe("renderers depend only on the frame contract and the playhead", () => {
  test("a renderer may import the contract", () => {
    expect(
      checkDeps(renderer(`import type { Frame } from "@openpet/contract"\n`))
    ).toEqual([])
  })

  test("a renderer may import and depend on the playhead", () => {
    const root = workspace({
      "packages/renderer-canvas/package.json": pkg("renderer-canvas", {
        "@openpet/playhead": "workspace:*",
      }),
      "packages/renderer-canvas/src/index.ts": `import { createPlayhead } from "@openpet/playhead"\n`,
    })
    expect(checkDeps(root)).toEqual([])
  })

  test.each(["import", "import type"])(
    "a renderer reaching another renderer by `%s` fails",
    (keyword) => {
      const problems = checkDeps(
        renderer(`${keyword} { Voice } from "@openpet/renderer-web-audio"\n`)
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain(
        "renderer may not import @openpet/renderer-web-audio"
      )
    }
  )

  test("a renderer declaring another renderer as a dependency fails", () => {
    const root = workspace({
      "packages/renderer-canvas/package.json": pkg("renderer-canvas", {
        "@openpet/renderer-web-audio": "workspace:*",
      }),
    })
    const problems = checkDeps(root)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain(
      "renderer may not depend on @openpet/renderer-web-audio"
    )
  })

  test("a renderer importing core fails", () => {
    const problems = checkDeps(
      renderer(`import { run } from "@openpet/core"\n`)
    )
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain("renderer may not import @openpet/core")
  })

  test("a renderer importing core's types fails too", () => {
    expect(
      checkDeps(renderer(`import type { State } from "@openpet/core"\n`))
    ).toHaveLength(1)
  })

  test("a renderer re-exporting or lazily importing core fails", () => {
    expect(
      checkDeps(
        renderer(
          `export { run } from "@openpet/core"\nconst m = import("@openpet/behaviors")\n`
        )
      )
    ).toHaveLength(2)
  })

  test("a renderer reaching into core by relative path fails", () => {
    const problems = checkDeps(
      renderer(`import { run } from "../../core/src/index.ts"\n`)
    )
    expect(problems[0]).toContain("Import another package by its name")
  })

  test("a renderer declaring core as a dependency fails", () => {
    const root = workspace({
      "packages/renderer-canvas/package.json": pkg("renderer-canvas", {
        "@openpet/core": "workspace:*",
      }),
    })
    expect(checkDeps(root)[0]).toContain("may not depend on @openpet/core")
  })
})

describe("the playhead depends only on the frame contract", () => {
  test("the playhead may import the contract", () => {
    expect(
      checkDeps(playhead(`import type { Frame } from "@openpet/contract"\n`))
    ).toEqual([])
  })

  test.each([
    "core",
    "behaviors",
    "agent-kit",
    "testing",
    "bridge-ag-ui",
    "host-web",
    "renderer-canvas",
  ])("the playhead importing %s fails", (name) => {
    const problems = checkDeps(
      playhead(`import { x } from "@openpet/${name}"\n`)
    )
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain(`playhead may not import @openpet/${name}`)
  })
})

describe("the text-face renderer", () => {
  test("passes as it is, and fails once it imports core", () => {
    const real = join(repo, "packages", "renderer-text-face")
    const at = "packages/renderer-text-face"
    const root = workspace({
      [`${at}/package.json`]: readFileSync(join(real, "package.json"), "utf8"),
      [`${at}/src/index.ts`]: readFileSync(join(real, "src/index.ts"), "utf8"),
    })
    expect(checkDeps(root)).toEqual([])
    writeFileSync(
      join(root, at, "src/engine.ts"),
      `import { step } from "@openpet/core"\n`
    )
    expect(checkDeps(root)[0]).toContain(
      "renderer may not import @openpet/core"
    )
  })
})

describe("the agent kit takes only types from core", () => {
  test("a type import from core passes", () => {
    expect(
      checkDeps(agentKit(`import type { Affect } from "@openpet/core"\n`))
    ).toEqual([])
    expect(
      checkDeps(agentKit(`import { type Affect } from "@openpet/core"\n`))
    ).toEqual([])
  })

  test("a value import from core fails", () => {
    const problems = checkDeps(
      agentKit(`import { step } from "@openpet/core"\n`)
    )
    expect(problems[0]).toContain("may import only types from @openpet/core")
  })
})

describe("every other rule from the table", () => {
  const cases: [string, string, boolean][] = [
    ["contract", "@openpet/core", false],
    ["core", "@openpet/contract", true],
    ["core", "@openpet/behaviors", false],
    ["behaviors", "@openpet/core", true],
    ["behaviors", "@openpet/contract", false],
    ["bridge-ag-ui", "@openpet/agent-kit", true],
    ["bridge-ag-ui", "@openpet/core", false],
    ["bridge-ag-ui", "@openpet/bridge-other", true],
    ["host-web", "@openpet/core", true],
    ["host-web", "@openpet/contract", true],
    ["host-web", "@openpet/behaviors", false],
    ["host-web", "@openpet/host-terminal", true],
    ["testing", "@openpet/core", true],
    ["testing", "@openpet/renderer-canvas", false],
  ]
  test.each(cases)("%s importing %s passes: %s", (from, target, passes) => {
    const root = workspace({
      [`packages/${from}/package.json`]: pkg(from),
      [`packages/${from}/src/index.ts`]: `import { x } from "${target}"\n`,
    })
    expect(checkDeps(root).length === 0).toBe(passes)
  })

  test("a creature manifest in examples may import only core", () => {
    const ok = workspace({
      "examples/blob/manifest.ts": `import type { Manifest } from "@openpet/core"\n`,
    })
    const bad = workspace({
      "examples/blob/manifest.ts": `import { draw } from "@openpet/renderer-canvas"\n`,
    })
    expect(checkDeps(ok)).toEqual([])
    expect(checkDeps(bad)).toHaveLength(1)
  })

  test("only host adapters may use platform built-ins", () => {
    const source = `import { readFileSync } from "node:fs"\n`
    const host = workspace({
      "packages/host-terminal/package.json": pkg("host-terminal"),
      "packages/host-terminal/src/index.ts": source,
    })
    const core = workspace({
      "packages/core/package.json": pkg("core"),
      "packages/core/src/index.ts": source,
    })
    expect(checkDeps(host)).toEqual([])
    expect(checkDeps(core)[0]).toContain("Only host adapters use the platform")
  })

  test("third-party runtime dependencies fail", () => {
    const root = workspace({
      "packages/core/package.json": pkg("core", { lodash: "^4.0.0" }),
      "packages/core/src/index.ts": `import "lodash"\n`,
    })
    expect(checkDeps(root)).toHaveLength(2)
  })

  test("a package with no layer fails", () => {
    const root = workspace({ "packages/utils/package.json": pkg("utils") })
    expect(checkDeps(root)[0]).toContain("no layer")
  })
})

describe("the command", () => {
  test("exits non-zero on a forbidden import", () => {
    const run = spawnSync(
      process.execPath,
      [script, renderer(`import { run } from "@openpet/core"\n`)],
      { encoding: "utf8" }
    )
    expect(run.status).toBe(1)
    expect(run.stderr).toContain("renderer may not import @openpet/core")
  })

  test("passes on this repository", () => {
    const run = spawnSync(process.execPath, [script], { encoding: "utf8" })
    expect(run.stderr).toBe("")
    expect(run.status).toBe(0)
  })
})
