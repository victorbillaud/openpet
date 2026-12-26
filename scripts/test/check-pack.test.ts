import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, expect, test } from "vitest"
import { strayLinks } from "../check-pack/markdown.mjs"

const folder = mkdtempSync(join(tmpdir(), "openpet-check-pack-"))
afterAll(() => rmSync(folder, { recursive: true }))

/** A packed package with these files. */
function packed(files: Record<string, string>) {
  const dir = mkdtempSync(join(folder, "package-"))
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
  return dir
}

test("a link to a file outside the package is stray", () => {
  const dir = packed({ "README.md": "See [the core](../core/README.md#use)." })
  expect(strayLinks(dir)).toEqual(["README.md links to ../core/README.md#use"])
})

test("a link to a file the package leaves out is stray", () => {
  const dir = packed({ "README.md": "See [src](src/) and [b](b.md 'B')." })
  expect(strayLinks(dir)).toEqual([
    "README.md links to src/",
    "README.md links to b.md",
  ])
})

test("a reference, an image and an HTML link count too", () => {
  const dir = packed({
    "README.md":
      '[a]: ../a.md\n![b](../b.png)\n<a href="../c.md">c</a> <img src="d.png">',
  })
  expect(strayLinks(dir)).toEqual([
    "README.md links to ../a.md",
    "README.md links to ../b.png",
    "README.md links to ../c.md",
    "README.md links to d.png",
  ])
})

test("a link to a packed file, a heading or a site is not", () => {
  const dir = packed({
    LICENSE: "",
    "README.md":
      "[a](LICENSE) [b](#use) [c](https://example.com) [d](mailto:a@b.c)",
  })
  expect(strayLinks(dir)).toEqual([])
})

test("a file's links start from its own folder", () => {
  const dir = packed({
    "README.md": "",
    "skills/openpet/SKILL.md": "[a](../../README.md) [b](README.md)",
  })
  expect(strayLinks(dir)).toEqual([
    "skills/openpet/SKILL.md links to README.md",
  ])
})

test("a sibling whose name starts the same is outside", () => {
  const root = packed({
    "core/README.md": "[a](../core-b/a.md)",
    "core-b/a.md": "",
  })
  expect(strayLinks(join(root, "core"))).toEqual([
    "README.md links to ../core-b/a.md",
  ])
})
