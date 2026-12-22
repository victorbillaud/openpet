import { spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, test, vi } from "vitest"
import { findChrome, openChrome } from "../check-css/chrome.mjs"
import { blocksOf } from "../check-css/examples.mjs"

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const script = join(repo, "scripts", "check-css.mjs")
const here = process.execPath

const folder = mkdtempSync(join(tmpdir(), "openpet-check-css-"))
afterAll(() => rmSync(folder, { recursive: true }))
/** Stands for a Chrome that hangs: it answers nothing, not even SIGTERM. */
const deaf = join(folder, "deaf")
writeFileSync(deaf, "#!/bin/sh\ntrap '' TERM\nexec sleep 60\n")
chmodSync(deaf, 0o755)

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
  const { status, stderr } = spawnSync(here, [script], {
    encoding: "utf8",
    env: { ...process.env, CHROME_PATH: path },
    timeout: 4000,
  })
  expect(stderr).toContain(message)
  expect(status).toBe(1)
})

test("a Chrome that hangs is killed", async () => {
  await expect(openChrome(deaf, 1000)).rejects.toThrow(
    "Chrome was still busy after 1 s."
  )
})

test("the command leaves no profile behind when it is stopped while Chrome opens", async () => {
  const profiles = join(folder, "profiles")
  mkdirSync(profiles)
  const command = spawn(here, [script], {
    env: { ...process.env, CHROME_PATH: deaf, TMPDIR: profiles },
    stdio: "ignore",
  })
  await vi.waitFor(() => expect(readdirSync(profiles)).toHaveLength(1), 4000)
  command.kill("SIGTERM")
  expect(await once(command, "exit")).toEqual([1, null])
  expect(readdirSync(profiles)).toEqual([])
})

test("the examples are every block of the language, indented or titled too", () => {
  const markdown = `
\`\`\`css
.plain {
}
\`\`\`

1. In a list:

   \`\`\`css title="look.css"
   .indented {
   }
   \`\`\`

\`\`\`ts
run()
\`\`\`
`
  expect(blocksOf(markdown, "css")).toEqual([
    ".plain {\n}\n",
    "   .indented {\n   }\n",
  ])
  expect(blocksOf(markdown, "ts")).toEqual(["run()\n"])
})
