import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { crc32, deflateSync } from "node:zlib"
import { prepareShader } from "@vgpu/wgsl/prepare"
import { init, target } from "vgpu/node"
import { restPose } from "./pose.ts"
import { foxScene } from "./scene.ts"

const timedDraws = 5

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "plots/fox-board.png" },
    size: { type: "string", default: "512" },
  },
})
const size = Number(values.size)
const here = dirname(fileURLToPath(import.meta.url))
const shader = (name: string) =>
  prepareShader(readFileSync(join(here, name), "utf8"))

const gpu = await init()
const board = target(gpu, { size: [size, size] })
const scene = foxScene(
  gpu,
  { fox: shader("fox.wgsl"), garden: shader("garden.wgsl") },
  [size, size]
)

scene.draw(restPose, board)
const pixels = await board.color.read({ mipLevel: 0, region: "all" })

const start = performance.now()
for (let i = 0; i < timedDraws; i++) scene.draw(restPose, board)
await board.color.read({ mipLevel: 0, region: "all" })
const perFrame = (performance.now() - start) / timedDraws

mkdirSync(dirname(values.out), { recursive: true })
writeFileSync(values.out, png(size, size, pixels))
console.log(`Adapter: ${gpu.adapter.name} (${gpu.adapter.type}).`)
console.log(
  `${perFrame.toFixed(1)} ms per frame at ${size}x${size}, mean of ${timedDraws} draws.`
)
console.log(`Wrote ${values.out}.`)
gpu.dispose()

function png(width: number, height: number, rgba: Uint8Array): Buffer {
  const rows = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    rows.set(
      rgba.subarray(y * width * 4, (y + 1) * width * 4),
      y * (width * 4 + 1) + 1
    )
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8) // 8-bit RGBA, no interlace
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

function chunk(type: string, body: Buffer): Buffer {
  const typed = Buffer.concat([Buffer.from(type, "ascii"), body])
  const out = Buffer.alloc(typed.length + 8)
  out.writeUInt32BE(body.length, 0)
  typed.copy(out, 4)
  out.writeUInt32BE(crc32(typed), typed.length + 4)
  return out
}
