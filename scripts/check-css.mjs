import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { build } from "esbuild"
import { findChrome, openChrome } from "./check-css/chrome.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const starter = readFileSync(
  join(here, "..", "examples", "starter", "starter.css"),
  "utf8"
)

/** @type {Record<string, string>} */
const clauses = {
  breath: "Breath moves it",
  states: "Each agent state moves it",
  reactions: "Each reaction moves it",
  builder: "The builder's own rules win",
  reducedMotion: "Reduced motion leaves only the waiting pose",
  stop: "Nothing moves after stop()",
}

/**
 * One line of the creature inside one declaration, whatever its sizes, so
 * tuning the starter breaks no break.
 * @param {string} property
 * @param {string} line
 */
const lineIn = (property, line) =>
  new RegExp(`(?<=\\b${property}:[^;]*)var\\(--openpet-${line}\\)`, "g")

/**
 * Ways to break the starter, each with the problem its clause must report.
 * The last one breaks the page instead: it never calls `stop`.
 * @type {{ name: string, clause: string, edit?: [from: string | RegExp, to: string], reports: string }[]}
 */
const breaks = [
  {
    name: "The breath ignores its line",
    clause: "breath",
    edit: [lineIn("scale", "reflex-breath"), "0"],
    reports: "breath doesn't grow it at every step",
  },
  {
    name: "It turns around a point of the whole drawing",
    clause: "breath",
    edit: ["transform-box: border-box;", ""],
    reports: "path: breath moves its foot",
  },
  {
    name: "A box moves by its content box",
    clause: "breath",
    edit: ["transform-box: border-box;", "transform-box: fill-box;"],
    reports: "html: breath moves its foot",
  },
  {
    name: "Waiting has no pose",
    clause: "states",
    edit: [lineIn("translate", "agent-waiting"), "0"],
    reports: "waiting doesn't raise it",
  },
  {
    name: "Waiting ignores the breath",
    clause: "states",
    edit: [lineIn("translate", "reflex-breath"), "0"],
    reports: "waiting doesn't move with the breath",
  },
  {
    name: "Working has no sway",
    clause: "states",
    edit: [lineIn("rotate", "agent-working"), "0"],
    reports: "working doesn't sway",
  },
  {
    name: "Thinking sways as much as working",
    clause: "states",
    edit: [" / 2", ""],
    reports: "thinking doesn't sway at half of working",
  },
  {
    name: "The others stay up under waiting",
    clause: "states",
    edit: [lineIn("rotate", "agent-waiting"), "0"],
    reports: "working sways while waiting is up",
  },
  {
    name: "The sway isn't registered",
    clause: "states",
    edit: ['syntax: "<angle>";', ""],
    reports: "the sway isn't centered",
  },
  {
    name: "A reaction has no keyframes",
    clause: "reactions",
    edit: ["@keyframes openpet-relief", "@keyframes openpet-other"],
    reports: "relief moves it by only 0 px",
  },
  {
    name: "Clips ignore their progress",
    clause: "reactions",
    edit: ["calc(var(--openpet-clip-progress) * -1s)", "-0.3s"],
    reports: "wince doesn't start and end at rest",
  },
  {
    name: "Clips ignore their size",
    clause: "reactions",
    edit: ["var(--openpet-clip-size, 1)", "1"],
    reports: "relief ignores its size",
  },
  {
    name: "The starter leaves its layer",
    clause: "builder",
    edit: ["@layer openpet {", "@media all {"],
    reports: "layered: the starter's scale beats the builder's",
  },
  {
    name: "A loop animates `scale` itself",
    clause: "builder",
    edit: [
      "@keyframes openpet_sway {",
      "@keyframes openpet_sway { to { scale: 2 }",
    ],
    reports: "the starter's scale beats the builder's",
  },
  {
    name: "Clips replace the builder's transform",
    clause: "builder",
    edit: ["animation-composition: replace, add;", ""],
    reports: "the builder's transform is lost during wince",
  },
  {
    name: "Reduced motion keeps the breath",
    clause: "reducedMotion",
    edit: ["scale: none;", ""],
    reports: "breath moves it",
  },
  {
    name: "Reduced motion keeps the animations",
    clause: "reducedMotion",
    edit: ["animation: none;", ""],
    reports: "an animation is left",
  },
  {
    name: "Reduced motion slides the waiting pose in",
    clause: "reducedMotion",
    edit: ["translate: none;", ""],
    reports: "a rising waiting moves it",
  },
  {
    name: "Reduced motion drops the waiting pose",
    clause: "reducedMotion",
    edit: ['[data-openpet-agent="waiting"]', '[data-openpet-agent="nobody"]'],
    reports: "waiting doesn't raise it",
  },
  {
    name: "`stop()` does nothing",
    clause: "stop",
    reports: "it still moves after stop()",
  },
]

/** @param {[from: string | RegExp, to: string]} edit */
function edited([from, to]) {
  const css = starter.replaceAll(from, to)
  if (css === starter) throw new Error(`starter.css has no ${from}.`)
  return css
}

async function main() {
  const { values: options } = parseArgs({
    options: {
      breaks: { type: "boolean", default: false },
      frames: { type: "string" },
    },
  })
  const path = findChrome(process.env.CHROME_PATH)
  const { outputFiles } = await build({
    entryPoints: [join(here, "check-css", "page.ts")],
    bundle: true,
    format: "iife",
    globalName: "page",
    write: false,
    logLevel: "silent",
  })
  const chrome = await openChrome(path)
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => void chrome.close().then(() => process.exit(1)))
  }

  /**
   * What the clause finds wrong with the stylesheet.
   * @param {string} clause
   * @param {string} css
   * @param {boolean} [neverStop]
   * @returns {Promise<string[]>}
   */
  async function check(clause, css, neverStop = false) {
    await chrome.send("Emulation.setEmulatedMedia", {
      features: [
        {
          name: "prefers-reduced-motion",
          value: clause === "reducedMotion" ? "reduce" : "no-preference",
        },
      ],
    })
    const args = [clause, css, neverStop].map((arg) => JSON.stringify(arg))
    return chrome.evaluate(`page.check(${args})`)
  }

  let failed = false
  try {
    await chrome.evaluate(outputFiles[0]?.text ?? "")
    for (const [clause, title] of Object.entries(clauses)) {
      const problems = await check(clause, starter)
      console.log(`${problems.length ? "FAIL" : "ok  "} ${title}`)
      for (const problem of problems) console.log(`       ${problem}`)
      failed ||= problems.length > 0
    }
    if (options.breaks) {
      for (const { name, clause, edit, reports } of breaks) {
        const css = edit ? edited(edit) : starter
        const problems = await check(clause, css, !edit)
        const found = problems.find((problem) => problem.includes(reports))
        console.log(
          found
            ? `caught ${name}: ${found}`
            : `MISSED ${name}: expected "${reports}", got ${JSON.stringify(problems)}`
        )
        failed ||= !found
      }
    }
    if (options.frames !== undefined) {
      mkdirSync(options.frames, { recursive: true })
      for (const picture of await chrome.evaluate("page.pictures")) {
        const args = [picture, starter].map((arg) => JSON.stringify(arg))
        const area = await chrome.evaluate(`page.show(${args})`)
        const { data } = await chrome.send("Page.captureScreenshot", {
          clip: { ...area, scale: 2 },
        })
        const file = join(options.frames, `${picture}.png`)
        writeFileSync(file, Buffer.from(data, "base64"))
        console.log(`saved  ${file}`)
      }
    }
  } finally {
    await chrome.close()
  }
  if (failed) process.exitCode = 1
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
