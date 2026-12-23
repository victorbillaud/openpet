import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { build, transform } from "esbuild"
import { findChrome, openChrome } from "./check-css/chrome.mjs"
import { blocksOf } from "./check-css/examples.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, "..")
const skill = readFileSync(
  join(repo, "packages", "core", "skills", "openpet", "SKILL.md"),
  "utf8"
)
const starter = join(repo, "examples", "starter")
const sources = {
  starter: [readFileSync(join(starter, "starter.css"), "utf8")],
  /** Every CSS example of the builder skill. */
  skill: blocksOf(skill, "css"),
  /** The skill's creature, then each sequence of events it sends. */
  run: blocksOf(skill, "ts"),
}

/** @type {Record<string, string>} */
const clauses = {
  breath: "Breath moves it",
  states: "Each agent state moves it",
  reactions: "Each reaction moves it",
  svgStyle: "The starter works in the style of an inline SVG",
  builder: "The builder's own rules win",
  reducedMotion: "Reduced motion leaves only the waiting pose",
  rewrite: "A page that rewrites the style loses nothing",
  stop: "Nothing moves after stop()",
  skill: "The builder skill's examples work",
  run: "The builder skill's creature runs",
}

/**
 * The motion settings a clause runs under, when it isn't only the usual one.
 * @type {Record<string, string[]>}
 */
const motions = {
  reducedMotion: ["reduce"],
  skill: ["no-preference", "reduce"],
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
 * The pivot of one of the skill's parts.
 * @param {string} name
 */
const pivotOf = (name) =>
  new RegExp(`(?<=\\.${name} \\{[^}]*)transform-box: border-box;`, "g")

/** The pose of a paused creature that waits. */
const pausedWaiting =
  /(?<=\.paused\[data-openpet-agent="waiting"\] \{\s*translate: 0 )[^;]*/g

/**
 * Ways to break the sources, each with the problem its clause must report. One
 * of the clause `skill` or `run` edits the skill's examples, any other the
 * starter. The ones with no edit break the page instead.
 * @type {{ name: string, clause: string, edit?: [from: string | RegExp, to: string], page?: Record<string, boolean>, reports: string }[]}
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
    edit: [/syntax: "[^"]*";/g, ""],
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
    name: "The starter opens a tag in the style of an inline SVG",
    clause: "svgStyle",
    edit: ["\\3c ", "<"],
    reports: "waiting doesn't raise it",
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
    name: "The sway needs a clip's name to run",
    clause: "rewrite",
    edit: ["var(--openpet-clip, none)", "var(--openpet-clip)"],
    reports: "a new style, once laid out, restarts the sway",
  },
  {
    name: "`stop()` does nothing",
    clause: "stop",
    page: { neverStop: true },
    reports: "it still moves after stop()",
  },
  {
    name: "The browser tells no hidden variable",
    clause: "stop",
    page: { noStyleMap: true },
    reports: "stopped at change 1 of a draw, it left",
  },
  {
    name: "A part ignores its line",
    clause: "skill",
    edit: [/(?<=animation-delay:)[^;]*/g, " 0s"],
    reports: ".leaf at breath 1 is at",
  },
  {
    name: "A part loses its pose at the end of its line",
    clause: "skill",
    edit: ["paused both lean", "paused lean"],
    reports: ".leaf at breath 1 is at",
  },
  {
    name: "A part turns around a point of the whole drawing",
    clause: "skill",
    edit: [pivotOf("leaf"), ""],
    reports: ".leaf doesn't turn around its own foot",
  },
  {
    name: "A fast part turns around a point of the whole drawing",
    clause: "skill",
    edit: [pivotOf("petal"), ""],
    reports: ".petal doesn't turn around its own foot",
  },
  {
    name: "A loop's size ignores its line",
    clause: "skill",
    edit: ["var(--openpet-agent-working, 0)", "1"],
    reports: ".petal at working 0 is at",
  },
  {
    name: "The test loop names no keyframes",
    clause: "skill",
    edit: ["infinite openpet-wince", "infinite wince"],
    reports: "away from the creature",
  },
  {
    name: "The test loop turns around another point than the creature",
    clause: "skill",
    edit: [pivotOf("try"), ""],
    reports: "path: .try is",
  },
  {
    name: "The test loop replaces what the creature adds to",
    clause: "skill",
    edit: ["animation-composition: add;", ""],
    reports: "with its own skewX(10deg): .try is",
  },
  {
    name: "A fade adds to the opacity",
    clause: "skill",
    edit: ["animation-composition: replace;", ""],
    reports: "the builder's wince fades it to 1, not 0.6",
  },
  {
    name: "A pause keeps the breath",
    clause: "skill",
    edit: ["scale: none;", ""],
    reports: "none moves .pet under .paused",
  },
  {
    name: "A pause slides the waiting pose in",
    clause: "skill",
    edit: ["translate: none;", ""],
    reports: "a rising waiting moves .pet under .paused",
  },
  {
    name: "A pause drops the waiting pose",
    clause: "skill",
    edit: ['[data-openpet-agent="waiting"]', '[data-openpet-agent="nobody"]'],
    reports: "waiting doesn't raise it under .paused",
  },
  {
    name: "A paused waiting pose moves with the breath",
    clause: "skill",
    edit: [pausedWaiting, "calc($& - 2% * var(--openpet-reflex-breath))"],
    reports: "waiting moves under .paused",
  },
  {
    name: "A paused creature waits in another pose",
    clause: "skill",
    edit: [pausedWaiting, "calc($& * 1.1)"],
    reports: "waiting has another pose under .paused",
  },
  {
    name: "A pause leaves out the parts",
    clause: "skill",
    edit: [".paused *,", ""],
    reports: "none moves .leaf under .paused",
  },
  {
    name: "A pause leaves out the pseudo-elements",
    clause: "skill",
    edit: [/::(before|after)/g, "::marker"],
    reports: "bud::after moves under .paused",
  },
  {
    name: "A pause loses to a longer selector",
    clause: "skill",
    edit: ["none !important", "none"],
    reports: "none moves .bud under .paused",
  },
  {
    name: "No host runs the creature",
    clause: "run",
    edit: ["createWebHost().run(runtime)", "{ stop() {} }"],
    reports: "the creature never draws",
  },
  {
    name: "The page drops the text the port hands back",
    clause: "run",
    edit: [".append(text)", ".append()"],
    reports: 'the page shows the messages as ["",""]',
  },
  {
    name: "The page shows a message that has no text",
    clause: "run",
    edit: ["    if (!text.trim()) return\n", ""],
    reports: '["Let me check.","\\n","All tests passed."]',
  },
  {
    name: "The page loses a space between two words",
    clause: "run",
    edit: [
      "  if (!message) {",
      "  if (!text.trim()) return\n  if (!message) {",
    ],
    reports: '["Let mecheck.","All tests passed."]',
  },
  {
    name: "The page runs two messages together",
    clause: "run",
    edit: ["(id, { text }) => {", '(_, { text }) => {\n  const id = "reply"'],
    reports: '["Let me check.\\nAll tests passed."]',
  },
  {
    name: "The failures share an id",
    clause: "run",
    edit: ['["a", "b", "c"]', '["a", "a", "a"]'],
    reports: "no wince answers its events",
  },
  {
    name: "The tool that succeeds never started",
    clause: "run",
    edit: [/^.*"tool\.started".*$/gm, ""],
    reports: "no relief or brighten answers its events",
  },
]

/**
 * @param {string[]} source
 * @param {[from: string | RegExp, to: string]} edit
 */
function edited(source, [from, to]) {
  const broken = source.map((text) => text.replaceAll(from, to))
  if (broken.join() === source.join()) throw new Error(`Nothing has ${from}.`)
  return broken
}

/**
 * The scripts a page runs for the skill's creature. The first leaves `example`,
 * and each sequence of events goes to its port.
 * @param {string[]} blocks
 */
async function scriptsOf([creature = "", ...sequences]) {
  const { outputFiles } = await build({
    stdin: {
      contents: `${creature}\nexport { port, renderer, run }`,
      loader: "ts",
      resolveDir: starter,
    },
    bundle: true,
    format: "iife",
    globalName: "example",
    write: false,
    logLevel: "silent",
  })
  const sent = sequences.map(async (sequence) => {
    const { code } = await transform(sequence, { loader: "ts" })
    return `{ const { port } = example; ${code} }`
  })
  return [outputFiles[0]?.text ?? "", ...(await Promise.all(sent))]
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

  /**
   * Evaluates in the page under a motion setting, so none is left over from the
   * last one.
   * @param {string} motion
   * @param {string} expression
   */
  async function evaluate(motion, expression) {
    await chrome.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: motion }],
    })
    return chrome.evaluate(expression)
  }

  /**
   * What the clause finds wrong with the sources.
   * @param {string} clause
   * @param {typeof sources} given
   * @param {Record<string, boolean>} [page]
   * @returns {Promise<string[]>}
   */
  async function check(clause, { starter, skill, run }, page = {}) {
    const sheets = { starter: starter.join("\n"), skill: skill.join("\n") }
    const scripts = clause === "run" ? await scriptsOf(run) : []
    const args = [clause, sheets, { ...page, scripts }]
      .map((arg) => JSON.stringify(arg))
      .join()
    const problems = []
    for (const motion of motions[clause] ?? ["no-preference"]) {
      problems.push(...(await evaluate(motion, `page.check(${args})`)))
    }
    return problems
  }

  let failed = false
  await chrome.evaluate(outputFiles[0]?.text ?? "")
  for (const [clause, title] of Object.entries(clauses)) {
    const problems = await check(clause, sources)
    console.log(`${problems.length ? "FAIL" : "ok  "} ${title}`)
    for (const problem of problems) console.log(`       ${problem}`)
    failed ||= problems.length > 0
  }
  if (options.breaks) {
    for (const { name, clause, edit, page, reports } of breaks) {
      const source = clause === "skill" || clause === "run" ? clause : "starter"
      const broken = edit
        ? { ...sources, [source]: edited(sources[source], edit) }
        : sources
      const problems = await check(clause, broken, page)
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
      const args = [picture, sources.starter.join("\n")]
        .map((arg) => JSON.stringify(arg))
        .join()
      const area = await evaluate("no-preference", `page.show(${args})`)
      const { data } = await chrome.send("Page.captureScreenshot", {
        clip: { ...area, scale: 2 },
      })
      const file = join(options.frames, `${picture}.png`)
      writeFileSync(file, Buffer.from(data, "base64"))
      console.log(`saved  ${file}`)
    }
  }
  process.exit(failed ? 1 : 0)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
