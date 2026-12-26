import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The packages that go to npm: every one that isn't `private`.
 * @param {string} root
 * @returns {{ name: string, dir: string }[]}
 */
function publicPackages(root) {
  return readdirSync(join(root, "packages"))
    .sort()
    .flatMap((folder) => {
      const dir = join(root, "packages", folder)
      const file = join(dir, "package.json")
      if (!existsSync(file)) return []
      const manifest = JSON.parse(readFileSync(file, "utf8"))
      return manifest.private ? [] : [{ name: manifest.name, dir }]
    })
}

export { publicPackages }
