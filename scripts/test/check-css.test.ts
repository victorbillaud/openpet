import { spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import {
  chmodSync,
  createReadStream,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, test } from "vitest"
import { findChrome } from "../check-css/chrome.mjs"
import { blocksOf } from "../check-css/examples.mjs"

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const script = join(repo, "scripts", "check-css.mjs")
const chromeModule = join(repo, "scripts", "check-css", "chrome.mjs")
const here = process.execPath

const folder = mkdtempSync(join(tmpdir(), "openpet-check-css-"))
afterAll(() => rmSync(folder, { recursive: true }))

/** What a Chrome leaves outside its profile when it is killed. */
const singleton = `
for arg in "$@"; do case $arg in --user-data-dir=*) profile=\${arg#*=} ;; esac; done
mkdir "$TMPDIR/singleton"
touch "$TMPDIR/singleton/SingletonSocket" "$TMPDIR/singleton/SingletonCookie"
ln -s "$TMPDIR/singleton/SingletonSocket" "$profile/SingletonSocket"`

/**
 * Programs that stand for a Chrome. A pipe stays open while one of them runs.
 * The launcher says `up` after it starts its child, or a kill could miss it.
 */
const fakes = Object.fromEntries(
  Object.entries({
    deaf: 'trap "" INT QUIT TERM HUP\necho up\nexec sleep 60',
    launcher: "sleep 60 &\necho up\nwait",
    leaver: "sleep 60 &\necho no sandbox >&2\nexit 3",
  }).map(([name, lines]) => {
    const path = join(folder, name)
    writeFileSync(path, `#!/bin/sh${singleton}\nexec > "$PIPE"\n${lines}\n`)
    chmodSync(path, 0o755)
    return [name, path]
  })
)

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

describe("Chrome and its profile are gone after", () => {
  /** Runs a script with a folder of its own for the profile. */
  function start(args: string[], chrome: string) {
    const profiles = mkdtempSync(join(folder, "profiles-"))
    const PIPE = `${profiles}.pipe`
    spawnSync("mkfifo", [PIPE])
    const pipe = createReadStream(PIPE)
    const up = once(pipe, "data")
    const gone = once(pipe, "close")
    const run = spawn(here, args, {
      env: { ...process.env, CHROME_PATH: chrome, TMPDIR: profiles, PIPE },
      stdio: ["ignore", "ignore", "pipe"],
    })
    let errors = ""
    run.stderr.setEncoding("utf8").on("data", (text) => (errors += text))
    /** Waits for the end, and for every program of the fake Chrome. */
    async function ended() {
      const [code] = await once(run, "exit")
      expect(readdirSync(profiles)).toEqual([])
      await gone
      return { code, errors }
    }
    return { run, up, ended }
  }
  const limited = `import { openChrome } from ${JSON.stringify(chromeModule)}
    openChrome(process.env.CHROME_PATH, 500)`

  describe.each(["deaf", "launcher"])("a hung Chrome, %s,", (chrome) => {
    test.each(["SIGINT", "SIGQUIT", "SIGTERM", "SIGHUP"] as const)(
      "and %s twice, as pnpm passes it on",
      async (signal) => {
        const { run, up, ended } = start([script], fakes[chrome]!)
        await up
        run.kill(signal)
        run.kill(signal)
        expect(await ended()).toMatchObject({ code: 1 })
      }
    )

    test("and its longest run", async () => {
      const args = ["--input-type=module", "--eval", limited]
      expect(await start(args, fakes[chrome]!).ended()).toEqual({
        code: 1,
        errors: "Chrome was still busy after 0.5 s.\n",
      })
    })
  })

  test("a Chrome that stops and leaves a program behind", async () => {
    expect(await start([script], fakes["leaver"]!).ended()).toEqual({
      code: 1,
      errors: "Chrome stopped (exit code 3).\nno sandbox\n\n",
    })
  })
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
