import { readFileSync } from "node:fs"
import { expect, test } from "vitest"
import { generatePrompt, literal } from "../generate-prompt.mjs"

test("the agent kit matches its Nunjucks source", async () => {
  const file = new URL(
    "../../packages/agent-kit/src/prompt.ts",
    import.meta.url
  )
  expect(readFileSync(file, "utf8"), "Run pnpm generate:prompt").toBe(
    await generatePrompt()
  )
})

test("template prose cannot turn into TypeScript interpolation", () => {
  const section = (name: string) => "Use `feel`, \\n and ${2 + 3} for " + name
  expect(literal(section, "emotion")).toBe(
    "`Use \\`feel\\`, \\\\n and \\${2 + 3} for ${emotion}`"
  )
})
