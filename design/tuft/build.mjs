import { cpSync, globSync } from "node:fs"
import { join, resolve } from "node:path"
import { build } from "esbuild"

const root = import.meta.dirname
const web = join(root, "web")
const outdir = resolve(process.argv[2] ?? join(root, "dist"))

const pages = globSync("**/*.html", { cwd: web })
await build({
  entryPoints: pages.map((page) => join(web, page.replace(/\.html$/, ".js"))),
  bundle: true,
  outbase: web,
  outdir,
})

await build({
  entryPoints: [join(root, "terminal.js")],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: join(outdir, "tuft.cjs"),
  banner: {
    js: "#!/usr/bin/env node\nconst standalone = require.main === module",
  },
  define: { "import.meta.main": "standalone" },
})

for (const file of [...pages, ...globSync("**/*.css", { cwd: web })]) {
  cpSync(join(web, file), join(outdir, file))
}
cpSync(join(root, "assets"), join(outdir, "assets"), { recursive: true })
console.log(join(outdir, "index.html"))
