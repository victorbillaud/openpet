import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import nunjucks from "nunjucks"
import { format, resolveConfig } from "prettier"

const kit = new URL("../packages/agent-kit/", import.meta.url)
const output = fileURLToPath(new URL("src/prompt.ts", kit))

/**
 * @param {(...slots: string[]) => string} macro
 * @param {...string} expressions
 */
export function literal(macro, ...expressions) {
  // Insert the TypeScript expressions only after escaping all authored text.
  const slots = expressions.map((_, i) => "\0" + i + "\0")
  const text = String(macro(...slots))
    .replace(/\\|`|\$\{/g, "\\$&")
    .replace(/\0(\d+)\0/g, (_, i) => "${" + expressions[i] + "}")
  return "`" + text + "`"
}

export async function generatePrompt() {
  const templates = fileURLToPath(new URL("templates/", kit))
  const env = new nunjucks.Environment(
    new nunjucks.FileSystemLoader(templates),
    {
      autoescape: false,
      throwOnUndefined: true,
    }
  )
  env.addGlobal("literal", literal)
  return format(env.render("prompt.ts.njk"), {
    ...(await resolveConfig(output)),
    filepath: output,
  })
}

if (import.meta.main) writeFileSync(output, await generatePrompt())
