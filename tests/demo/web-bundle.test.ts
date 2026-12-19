import { build } from "esbuild"
import { expect, test } from "vitest"

test("the main demo keeps the audio renderer out of its bundle", async () => {
  const { metafile } = await build({
    entryPoints: ["demos/web/main.tsx"],
    bundle: true,
    format: "esm",
    loader: { ".wgsl": "text" },
    outdir: "dist",
    write: false,
    metafile: true,
  })
  const inputs = Object.keys(metafile.inputs)
  expect(inputs.filter((path) => path.includes("renderer-web-audio/"))).toEqual(
    []
  )
})
