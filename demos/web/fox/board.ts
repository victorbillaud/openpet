import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { crc32, deflateSync } from "node:zlib"
import type { FaceValues } from "@openpet/renderer-canvas"
import { prepareShader } from "@vgpu/wgsl/prepare"
import type { Gpu } from "vgpu"
import { init, target } from "vgpu/node"
import { foxPose } from "./pose.ts"
import { foxScene } from "./scene.ts"

const timedDraws = 5
const timedSize = 512

const rest: FaceValues = {
  "face.breath": 0,
  "face.eyeOpenness": 1,
  "face.mouthCurve": 0,
  "face.mouthOpenness": 0,
  "face.gazeX": 0,
  "face.gazeY": 0,
}
const expressions: Partial<FaceValues>[] = [
  {},
  { "face.eyeOpenness": 0.5 },
  { "face.eyeOpenness": 0 },
  { "face.mouthCurve": 1 },
  { "face.mouthCurve": -1 },
  { "face.mouthOpenness": 1, "face.eyeOpenness": 1 },
]
const gazes: Partial<FaceValues>[] = [
  { "face.gazeX": -1 },
  { "face.gazeX": 1 },
  { "face.gazeY": 1 },
  { "face.gazeY": -1 },
]
const columns = 3

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "plots/fox-board.png" },
    size: { type: "string", default: "256" },
    check: { type: "boolean", default: false },
  },
})
const size = Number(values.size)
if (!Number.isInteger(size) || size <= 0 || size % gazes.length !== 0) {
  fail(`--size must be a positive multiple of ${gazes.length}.`)
}
const gazeSize = (size * columns) / gazes.length
const width = size * columns
const height = size * (expressions.length / columns) + gazeSize

const here = dirname(fileURLToPath(import.meta.url))
const source = (name: string) => readFileSync(join(here, name), "utf8")
const shaders = {
  fox: prepareShader(source("fox.wgsl")),
  garden: prepareShader(source("garden.wgsl")),
}

const gpu = await init()
const board = await render(gpu)

if (values.check) {
  if (!(await render(gpu)).equals(board)) {
    fail("Two renders of the board differ.")
  }
  const moved = browsMoved(board)
  if (moved) fail(moved)
  console.log("The board renders the same twice, and the brows never move.")
} else {
  const perFrame = await timeFrame(gpu)
  mkdirSync(dirname(values.out), { recursive: true })
  writeFileSync(values.out, png(width, height, board))
  console.log(`Adapter: ${gpu.adapter.name} (${gpu.adapter.type}).`)
  console.log(
    `${perFrame.toFixed(1)} ms per frame at ${timedSize}x${timedSize}, mean of ${timedDraws} draws.`
  )
  console.log(`Wrote ${values.out}.`)
}
gpu.dispose()

/** The board's RGBA bytes: the expressions in rows of three, then the gazes. */
async function render(gpu: Gpu): Promise<Buffer> {
  const out = Buffer.alloc(width * height * 4)
  const cells = [
    ...(await drawCells(gpu, size, expressions)).map((pixels, i) => ({
      pixels,
      cell: size,
      x: (i % columns) * size,
      y: Math.floor(i / columns) * size,
    })),
    ...(await drawCells(gpu, gazeSize, gazes)).map((pixels, i) => ({
      pixels,
      cell: gazeSize,
      x: i * gazeSize,
      y: height - gazeSize,
    })),
  ]
  for (const { pixels, cell, x, y } of cells) {
    for (let row = 0; row < cell; row++) {
      out.set(
        pixels.subarray(row * cell * 4, (row + 1) * cell * 4),
        ((y + row) * width + x) * 4
      )
    }
  }
  return out
}

async function drawCells(
  gpu: Gpu,
  cell: number,
  changes: Partial<FaceValues>[]
): Promise<Uint8Array[]> {
  const into = target(gpu, { size: [cell, cell] })
  const scene = foxScene(gpu, shaders, [cell, cell])
  const cells = []
  for (const change of changes) {
    scene.draw(foxPose({ ...rest, ...change }), into)
    cells.push(await into.color.read({ mipLevel: 0, region: "all" }))
  }
  return cells
}

async function timeFrame(gpu: Gpu): Promise<number> {
  const into = target(gpu, { size: [timedSize, timedSize] })
  const scene = foxScene(gpu, shaders, [timedSize, timedSize])
  const pose = foxPose(rest)
  scene.draw(pose, into)
  await into.color.read({ mipLevel: 0, region: "all" })
  const start = performance.now()
  for (let i = 0; i < timedDraws; i++) scene.draw(pose, into)
  await into.color.read({ mipLevel: 0, region: "all" })
  return (performance.now() - start) / timedDraws
}

/**
 * Why the brows differ between two expression cells, or nothing. The region
 * is the shader's `BROW` ellipse, padded, on the +x side, which mirrors.
 */
function browsMoved(pixels: Buffer): string | undefined {
  const brow = /const BROW = vec4f\(([^)]*)\)/.exec(source("fox.wgsl"))?.[1]
  const [x, y, rx, ry] = (brow ?? "").split(",").map(Number)
  if (
    x === undefined ||
    y === undefined ||
    rx === undefined ||
    ry === undefined
  ) {
    return "fox.wgsl has no BROW = vec4f(x, y, rx, ry)."
  }
  // Scene units span -1 to 1 across a cell, +y up.
  const toPixel = (unit: number) => Math.round(((unit + 1) / 2) * size)
  const left = toPixel(x - rx * 1.5)
  const right = toPixel(x + rx * 1.5)
  const top = size - toPixel(y + ry * 2)
  const bottom = size - toPixel(y - ry * 2)
  const region = (cell: number) => {
    const cellX = (cell % columns) * size
    const cellY = Math.floor(cell / columns) * size
    const bytes = []
    for (let row = top; row < bottom; row++) {
      const start = ((cellY + row) * width + cellX + left) * 4
      bytes.push(pixels.subarray(start, start + (right - left) * 4))
    }
    return Buffer.concat(bytes)
  }
  const first = region(0)
  for (let cell = 1; cell < expressions.length; cell++) {
    if (!region(cell).equals(first)) {
      return `The brows in expression cell ${cell + 1} differ from the rest pose's.`
    }
  }
  return undefined
}

function fail(reason: string): never {
  console.error(reason)
  process.exit(1)
}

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
