import { ESLint } from "eslint"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const eslint = new ESLint({ cwd: repo })

async function ruleIds(path: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: join(repo, path) })
  return result?.messages.map((message) => message.ruleId) ?? []
}

const impure: [string, string][] = [
  ["reads the clock", "export const t = Date.now()\n"],
  ["reads the high-resolution clock", "export const t = performance.now()\n"],
  ["draws unseeded randomness", "export const r = Math.random()\n"],
  ["starts a timer", "setTimeout(() => {}, 0)\n"],
  ["schedules a frame", "requestAnimationFrame(() => {})\n"],
  ["is async", "export async function step() {}\n"],
  ["is an async arrow", "export const step = async () => {}\n"],
  ["creates a promise", "export const p = new Promise(() => {})\n"],
  ["fetches", 'fetch("https://example.com")\n'],
  ["logs", 'console.log("tick")\n'],
  ["reaches globals through globalThis", "export const d = globalThis.Date\n"],
  ["imports a node builtin", 'import { readFileSync } from "node:fs"\n'],
  ["imports a bare builtin", 'import { readFileSync } from "fs"\n'],
  ["loads code lazily", 'export const m = import("./other.ts")\n'],
  ["keeps state in the module", "let ticks = 0\nexport { ticks }\n"],
  ["exports module state", "export let ticks = 0\n"],
]

describe.each(["contract", "core", "behaviors"])(
  "code in packages/%s stays pure",
  (name) => {
    const path = `packages/${name}/src/fixture.ts`

    test.each(impure)("fails when it %s", async (_, code) => {
      const ids = await ruleIds(path, code)
      expect(ids.some((id) => id?.startsWith("no-restricted-"))).toBe(true)
    })

    test("passes for a pure step", async () => {
      const code =
        "export function step(state: { seed: number }, dt: number) {\n" +
        "  return { seed: (state.seed * 1103515245 + 12345) % 2147483648, dt }\n" +
        "}\n"
      expect(await ruleIds(path, code)).toEqual([])
    })
  }
)

test("host adapters may read the clock", async () => {
  expect(
    await ruleIds(
      "packages/host-web/src/fixture.ts",
      "export const t = performance.now()\n"
    )
  ).toEqual([])
})
