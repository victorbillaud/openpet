import { spawnSync } from "node:child_process"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { findChrome } from "../check-css/chrome.mjs"

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const here = process.execPath

describe("finding Chrome", () => {
  test("takes the first usual place that holds one", () => {
    expect(findChrome(undefined, ["/nonexistent", here, repo])).toBe(here)
  })

  test("takes CHROME_PATH over every usual place", () => {
    expect(findChrome(here, [repo])).toBe(here)
  })

  test("says what to do on a machine with none", () => {
    expect(() => findChrome(undefined, [])).toThrow(
      "No Google Chrome found. Install it, or set CHROME_PATH to its executable."
    )
  })
})

test.each([
  ["holds nothing", "/nonexistent", "No Chrome at CHROME_PATH, /nonexistent."],
  ["can't be run", repo, "Chrome stopped"],
])("the command ends and says so when CHROME_PATH %s", (_, path, message) => {
  const { status, stderr } = spawnSync(
    process.execPath,
    [join(repo, "scripts", "check-css.mjs")],
    {
      encoding: "utf8",
      env: { ...process.env, CHROME_PATH: path },
      timeout: 4000,
    }
  )
  expect(stderr).toContain(message)
  expect(status).toBe(1)
})
