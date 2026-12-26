import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve, sep } from "node:path"

const link =
  /\]\(\s*<?([^)\s>]+)|^\s*\[[^\]]+\]:\s*<?([^\s>]+)|\s(?:href|src)="([^"]+)"/gm
const url = /^[a-z][a-z\d+.-]*:/i

/**
 * The links of a package's Markdown that lead to no file of the package.
 * @param {string} dir
 */
function strayLinks(dir) {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".md"))
    .sort()
    .flatMap((path) =>
      [...readFileSync(join(dir, path), "utf8").matchAll(link)]
        .map(([, inline, reference, html]) => inline ?? reference ?? html ?? "")
        .filter((target) => {
          if (url.test(target)) return false
          const file = resolve(dir, dirname(path), target.replace(/#.*/, ""))
          const inside = !relative(dir, file).split(sep).includes("..")
          return !inside || !existsSync(file)
        })
        .map((target) => `${path} links to ${target}`)
    )
}

export { strayLinks }
