import { readFileSync } from "node:fs"
import { expect, test } from "vitest"
import { generatePrompt } from "../generate-prompt.mjs"

test("the agent kit matches its Nunjucks source", async () => {
  const file = new URL(
    "../../packages/agent-kit/src/prompt.ts",
    import.meta.url
  )
  expect(readFileSync(file, "utf8"), "Run pnpm generate:prompt").toBe(
    await generatePrompt()
  )
})
