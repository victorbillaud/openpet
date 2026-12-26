import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { build as bundle } from "esbuild"
import { build, tsc } from "./build.mjs"
import { blocksOf } from "./check-css/examples.mjs"
import { strayLinks } from "./check-pack/markdown.mjs"
import { publicPackages } from "./packages.mjs"
import { run } from "./run.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, "..")
const names = publicPackages(repo).map(({ name }) => name)
const browsers = ["chrome94", "firefox93", "safari16.4"]
const fixtures = join(here, "check-pack")

const scratch = mkdtempSync(join(tmpdir(), "openpet-check-pack-"))
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }))

/** @param {string} name */
const folder = (name) => mkdtempSync(join(scratch, `${name}-`))

/**
 * The frames a script printed, without what Node prints beside them.
 * @param {string} output
 */
const framesOf = (output) =>
  output.split("\n").filter((line) => line.startsWith("{"))

/** @param {string[]} frames */
const breathes = (frames) =>
  new Set(frames.map((frame) => JSON.parse(frame).channels["reflex.breath"]))
    .size > 10

/**
 * @typedef {{ title: string, check: (app: string) => string[] | Promise<string[]> }} Clause
 * Its check gets the folder of an app with the packed files installed, and
 * returns what is wrong.
 */

/** @type {Record<string, Clause>} */
const clauses = {
  files: {
    title: "Each package holds its build, its README and its license",
    check: (app) =>
      names.flatMap((name) => {
        const dir = join(app, "node_modules", name)
        const skills = name === "@openpet/core" ? ["skills"] : []
        const expected = ["LICENSE", "README.md", "dist", "package.json"]
        const found = readdirSync(dir).sort().join(", ")
        if (found !== [...expected, ...skills].join(", ")) {
          return [`${name} holds ${found}`]
        }
        return readdirSync(join(dir, "dist"))
          .filter((file) => !/\.(js|d\.ts)$/.test(file))
          .map((file) => `${name} holds dist/${file}`)
      }),
  },
  links: {
    title: "Every relative link in their Markdown leads to a packed file",
    check: (app) =>
      names.flatMap((name) =>
        strayLinks(join(app, "node_modules", name)).map(
          (link) => `${name}: ${link}`
        )
      ),
  },
  types: {
    title: "Their types check, with nodenext and bundler resolution",
    async check(app) {
      const resolutions = [
        ["--module", "nodenext"],
        ["--module", "esnext", "--moduleResolution", "bundler"],
      ]
      const programs = [
        ["--lib", "es2022", "engine.ts"],
        [
          "--lib",
          "es2022,dom,dom.iterable",
          "engine.ts",
          "web.ts",
          "record.ts",
        ],
      ]
      const options = [
        ...["--noEmit", "--strict", "--target", "es2022"],
        "--allowImportingTsExtensions",
      ]
      const results = await Promise.all(
        resolutions.flatMap((resolution) =>
          programs.map((program) =>
            run(
              process.execPath,
              [tsc, ...options, ...resolution, ...program],
              app
            )
          )
        )
      )
      return results.filter(({ ok }) => !ok).map(({ output }) => output)
    },
  },
  run: {
    title: "A creature breathes, and moves as it does from the source",
    async check(app) {
      const [packed, source] = await Promise.all(
        [app, fixtures].map((dir) => run(process.execPath, ["engine.ts"], dir))
      )
      if (!packed?.ok) return [packed?.output ?? ""]
      const frames = framesOf(packed.output)
      const problems = []
      if (!breathes(frames)) problems.push("the creature doesn't breathe")
      if (frames.join() !== framesOf(source?.output ?? "").join()) {
        problems.push("the packed creature moves unlike the source")
      }
      return problems
    },
  },
  skill: {
    title: "The builder skill's recording runs, and shows the breath",
    async check(app) {
      const { ok, output } = await run(process.execPath, ["record.ts"], app)
      if (!ok) return [output]
      return breathes(framesOf(output)) ? [] : ["the recording has no breath"]
    },
  },
  bundle: {
    title: "They bundle for a browser",
    async check(app) {
      const { errors, warnings } = await bundle({
        absWorkingDir: app,
        entryPoints: ["web.ts"],
        bundle: true,
        format: "esm",
        target: browsers,
        write: false,
        logLevel: "silent",
      }).catch((failure) => failure)
      return [...errors, ...warnings].map(({ text }) => text)
    },
  },
}

/**
 * Ways to break the packages, each with what the check must report and where:
 * in a clause, or before any of them.
 * @type {{ name: string, clause?: string, edit: [file: string, from: string, to: string], reports: string }[]}
 */
const breaks = [
  {
    name: "A type the declarations need isn't exported",
    edit: ["core/src/gaze.ts", "export interface Spot", "interface Spot"],
    reports: "TS4058",
  },
  {
    name: "A public package depends on a private one",
    edit: [
      "core/package.json",
      '"dependencies": {',
      '"dependencies": { "@openpet/testing": "^0.0.0",',
    ],
    reports: "@openpet%2ftesting",
  },
  {
    name: "The builder skill isn't packed",
    clause: "files",
    edit: ["core/package.json", '"skills"', '"templates"'],
    reports: "@openpet/core holds LICENSE, README.md, dist, package.json",
  },
  {
    name: "A README links to another package's file",
    clause: "links",
    edit: ["playhead/README.md", "# ", "[core](../core/README.md)\n\n# "],
    reports: "@openpet/playhead: README.md links to ../core/README.md",
  },
  {
    name: "`exports` points to the source",
    clause: "types",
    edit: ["contract/package.json", '"publishConfig"', '"unpublished"'],
    reports: "Cannot find module '@openpet/contract'",
  },
  {
    name: "The breath is flat",
    clause: "run",
    edit: ["core/src/engine.ts", "2 * breath - 1", "0"],
    reports: "the creature doesn't breathe",
  },
  {
    name: "The build changes what the engine computes",
    clause: "run",
    edit: ["core/src/random.ts", "0x6d2b79f5", "0x6d2b79f7"],
    reports: "the packed creature moves unlike the source",
  },
  {
    name: "The skill's recording never advances",
    clause: "skill",
    edit: ["core/skills/openpet/SKILL.md", "runtime.advance(now)", "now"],
    reports: "the recording has no breath",
  },
  {
    name: "A package for the web needs Node",
    clause: "bundle",
    edit: ["host-web/src/index.ts", "import ", 'import "node:fs"\nimport '],
    reports: 'Could not resolve "node:fs"',
  },
]

/**
 * Builds and packs every public package, in a copy of the workspace.
 * @param {(typeof breaks)[number]["edit"]} [edit]
 * @returns {Promise<{ packed: string, problems: string[] }>}
 */
async function pack(edit) {
  const copy = folder("workspace")
  for (const file of [
    "LICENSE",
    "package.json",
    "pnpm-workspace.yaml",
    "tsconfig.base.json",
  ]) {
    copyFileSync(join(repo, file), join(copy, file))
  }
  cpSync(join(repo, "packages"), join(copy, "packages"), {
    recursive: true,
    verbatimSymlinks: true,
  })
  if (edit) {
    const [path, from, to] = edit
    const file = join(copy, "packages", path)
    const source = readFileSync(file, "utf8")
    if (!source.includes(from)) throw new Error(`${path} has no ${from}.`)
    writeFileSync(
      file,
      source.replace(from, () => to)
    )
  }
  const packed = folder("packed")
  const problems = await build(copy)
  if (problems.length) return { packed, problems }
  const results = await Promise.all(
    publicPackages(copy).map(({ dir }) =>
      run("pnpm", ["pack", "--pack-destination", packed], dir)
    )
  )
  return {
    packed,
    problems: results.filter(({ ok }) => !ok).map(({ output }) => output),
  }
}

/**
 * Installs packed files, and nothing else, in an empty app.
 * @param {string} packed
 * @returns {Promise<{ app: string, problems: string[] }>}
 */
async function install(packed) {
  const app = folder("app")
  const files = readdirSync(packed)
    .filter((file) => file.endsWith(".tgz"))
    .map((file) => join(packed, file))
  writeFileSync(
    join(app, "package.json"),
    JSON.stringify({ private: true, type: "module" })
  )
  const { ok, output } = await run(
    "npm",
    [
      "install",
      "--offline",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      ...["--cache", folder("cache")],
      ...files,
    ],
    app
  )
  if (!ok) return { app, problems: [output] }
  const installed = readdirSync(join(app, "node_modules", "@openpet"))
    .map((name) => `@openpet/${name}`)
    .sort()
  if (installed.join() !== names.join()) {
    return {
      app,
      problems: [`expected ${names.join(", ")}, got ${installed.join(", ")}`],
    }
  }
  for (const file of ["engine.ts", "web.ts"]) {
    copyFileSync(join(fixtures, file), join(app, file))
  }
  const creature = join(repo, "examples", "starter", "creature.ts")
  copyFileSync(creature, join(app, "creature.ts"))
  const skill = join(app, "node_modules/@openpet/core/skills/openpet/SKILL.md")
  const [recording = ""] = existsSync(skill)
    ? blocksOf(readFileSync(skill, "utf8"), "js")
    : []
  writeFileSync(join(app, "record.ts"), recording)
  return { app, problems: [] }
}

/**
 * @param {string} title
 * @param {string[]} problems
 */
function report(title, problems) {
  console.log(`${problems.length ? "FAIL" : "ok  "} ${title}`)
  for (const problem of problems) {
    console.log(problem.replace(/^/gm, "       "))
  }
  if (problems.length) process.exitCode = 1
  return problems.length === 0
}

/** @param {string | undefined} from */
async function prove(from) {
  let packed = from && resolve(from)
  if (!packed) {
    const result = await pack()
    if (!report("The public packages build and pack", result.problems)) return
    packed = result.packed
  }
  const { app, problems } = await install(packed)
  if (!report("They install in an empty app, with nothing else", problems)) {
    return
  }
  for (const { title, check } of Object.values(clauses)) {
    report(title, await check(app))
  }
}

/** @param {(typeof breaks)[number]} broken */
async function problemsOf({ clause, edit }) {
  const { packed, problems } = await pack(edit)
  if (problems.length) return problems
  const installed = await install(packed)
  if (installed.problems.length) return installed.problems
  return clause ? (clauses[clause]?.check(installed.app) ?? []) : []
}

const { values: options } = parseArgs({
  options: {
    breaks: { type: "boolean", default: false },
    from: { type: "string" },
  },
})
await prove(options.from)
if (options.breaks) {
  for (const broken of breaks) {
    const problems = await problemsOf(broken)
    const found = problems
      .flatMap((problem) => problem.split("\n"))
      .find((line) => line.includes(broken.reports))
    console.log(
      found
        ? `caught ${broken.name}: ${found.trim()}`
        : `MISSED ${broken.name}: expected "${broken.reports}", got ${JSON.stringify(problems)}`
    )
    if (!found) process.exitCode = 1
  }
}
