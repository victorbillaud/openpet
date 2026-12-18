import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import nunjucks from "nunjucks"
import { format, resolveConfig } from "prettier"

const kit = new URL("../packages/agent-kit/", import.meta.url)
const output = fileURLToPath(new URL("src/prompt.ts", kit))

export async function generatePrompt() {
  const templates = fileURLToPath(new URL("templates/", kit))
  const env = new nunjucks.Environment(
    new nunjucks.FileSystemLoader(templates),
    {
      autoescape: false,
      throwOnUndefined: true,
    }
  )
  return format(env.render("prompt.ts.njk"), {
    ...(await resolveConfig(output)),
    filepath: output,
  })
}

if (import.meta.main) writeFileSync(output, await generatePrompt())
