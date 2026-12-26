import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { publicPackages } from "../packages.mjs"

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..")

const read = (dir: string) =>
  JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))

test("exactly these packages go to npm", () => {
  expect(publicPackages(repo).map(({ name }) => name)).toEqual([
    "@openpet/agent-kit",
    "@openpet/behaviors",
    "@openpet/bridge-ag-ui",
    "@openpet/contract",
    "@openpet/core",
    "@openpet/host-web",
    "@openpet/playhead",
    "@openpet/renderer-canvas",
    "@openpet/renderer-css",
  ])
})

test("the others are private", () => {
  const names = publicPackages(repo).map(({ name }) => name)
  const others = readdirSync(join(repo, "packages"))
    .map((dir) => join(repo, "packages", dir))
    .filter((dir) => existsSync(join(dir, "package.json")))
    .map(read)
    .filter(({ name }) => !names.includes(name))
  expect(others.map(({ name }) => name)).toEqual([
    "@openpet/host-terminal",
    "@openpet/renderer-text-face",
    "@openpet/renderer-web-audio",
    "@openpet/testing",
  ])
  for (const manifest of others) expect(manifest.private).toBe(true)
})

describe.each(publicPackages(repo))("$name", ({ name, dir }) => {
  const manifest = read(dir)

  test("runs from its source here and from its build on npm", () => {
    expect(manifest.exports).toEqual({ ".": "./src/index.ts" })
    expect(manifest.publishConfig).toEqual({
      exports: {
        ".": { types: "./dist/index.d.ts", default: "./dist/index.js" },
      },
    })
    expect(manifest.files).toEqual(
      name === "@openpet/core" ? ["dist", "skills"] : ["dist"]
    )
  })

  test("says where it comes from and which Node it needs", () => {
    expect(manifest.repository).toEqual({
      type: "git",
      url: "git+https://github.com/victorbillaud/openpet.git",
      directory: `packages/${basename(dir)}`,
    })
    expect(manifest.engines).toEqual({ node: ">=22" })
  })

  test("needs only public packages, at any patch of their minor", () => {
    const names = publicPackages(repo).map((other) => other.name)
    for (const [needed, range] of Object.entries(manifest.dependencies ?? {})) {
      expect(names).toContain(needed)
      expect(range).toBe("workspace:^")
    }
  })
})
