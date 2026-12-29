import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, expect, test } from "vitest"

const studio = mkdtempSync(join(tmpdir(), "openpet-tuft-"))
const run = (...args: string[]) =>
  execFileSync(process.execPath, [join(studio, "tuft.cjs"), ...args], {
    encoding: "utf8",
    cwd: studio,
  })

beforeAll(() => {
  execFileSync(process.execPath, ["design/tuft/build.mjs", studio])
})
afterAll(() => rmSync(studio, { recursive: true, force: true }))

test("the portable studio and each study open from files in the folder", () => {
  const pending = new Set(["index.html"])
  for (const page of pending) {
    const markup = readFileSync(join(studio, page), "utf8")
    for (const [, target] of markup.matchAll(/(?:src|href)="([^"#?]+)/g)) {
      const file = join(dirname(page), target!)
      expect(existsSync(join(studio, file)), file).toBe(true)
      if (file.endsWith(".html")) pending.add(file)
    }
  }
  expect(pending).toContain("figure.html")
  expect(pending).toContain(join("studies", "first.html"))
  expect(pending).toContain(join("studies", "postcard.html"))
})

test("the star hides behind Tuft, then lands on the right tuft", () => {
  expect(run("--pose", "search")).not.toContain("*")
  expect(run("--pose", "catch")).toBe(
    readFileSync(join(studio, "assets/portraits/catch.txt"), "utf8")
  )
})

test("in a narrow terminal Tuft still peeks with one eye", () => {
  const peek = run("--small", "--pose", "peek")
  expect(peek).toMatch(/- +v +o/)
  expect(peek).toMatch(/^[ -~\n]+$/)
})
