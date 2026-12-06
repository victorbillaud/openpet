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
const lidSize = 512
const lidSteps = 20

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
  const uneven = lidsUneven(await eyeShown(gpu))
  if (uneven) fail(uneven)
  console.log(
    "The board renders the same twice, the brows never move, and the lids close evenly."
  )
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
  const [x, y, rx, ry] = constant("BROW", 4)
  const toPixel = (unit: number) => scenePixel(unit, size)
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

/**
 * The share of the +x eye that shows at each eyeOpenness from 0 to 1, in
 * steps of 1 / lidSteps, against the open eye. Each pixel counts in part, by
 * how much nearer its colour is to the sclera's or the iris's than to the
 * lid's: the cream, the lash, or the shut eye's colour there.
 */
async function eyeShown(gpu: Gpu): Promise<number[]> {
  const renders = await drawCells(
    gpu,
    lidSize,
    Array.from({ length: lidSteps + 1 }, (_, k) => ({
      "face.eyeOpenness": k / lidSteps,
    }))
  )
  const [eyeX, eyeY, radius] = constant("EYE", 3)
  const eye = ["SCLERA", "IRIS_TOP", "IRIS_BOTTOM"].map((name) =>
    constant(name, 3).map((channel) => channel * 255)
  )
  const lid = ["LASH_INK", "CREAM"].map((name) =>
    constant(name, 3).map((channel) => channel * 255)
  )
  const shut = renders[0] ?? new Uint8Array()
  const distance = (pixels: Uint8Array, i: number, colour: ArrayLike<number>) =>
    Math.hypot(...[0, 1, 2].map((c) => (pixels[i + c] ?? 0) - (colour[c] ?? 0)))
  const count = (pixels: Uint8Array) => {
    let shown = 0
    for (
      let row = lidSize - scenePixel(eyeY + radius, lidSize);
      row < lidSize - scenePixel(eyeY - radius, lidSize);
      row++
    ) {
      for (
        let column = scenePixel(eyeX - radius, lidSize);
        column < scenePixel(eyeX + radius, lidSize);
        column++
      ) {
        const i = (row * lidSize + column) * 4
        const toEye = Math.min(
          ...eye.map((colour) => distance(pixels, i, colour))
        )
        const toLid = Math.min(
          distance(pixels, i, shut.subarray(i, i + 3)),
          ...lid.map((colour) => distance(pixels, i, colour))
        )
        shown += toLid / (toEye + toLid || 1)
      }
    }
    return shown
  }
  const counts = renders.map(count)
  const open = counts[lidSteps] ?? 1
  return counts.map((shown) => shown / open)
}

/**
 * Why the lids don't close evenly, or nothing. `shown` is eyeShown's
 * answer.
 */
function lidsUneven(shown: number[]): string | undefined {
  const a = (k: number) => shown[k] ?? 0
  const at = (k: number) => `eyeOpenness ${(k / lidSteps).toFixed(2)}`
  if (a(0) !== 0) {
    return `The eye shows ${a(0).toFixed(3)} of itself at ${at(0)}.`
  }
  for (let k = 1; k <= lidSteps; k++) {
    if (a(k) < a(k - 1)) {
      return `The eye shows less at ${at(k)} than at ${at(k - 1)}.`
    }
  }
  const slit = lidSteps / 10
  if (a(slit) < 0.04) {
    return `The eye shows ${a(slit).toFixed(3)} at ${at(slit)}, under the 0.04 of a slit.`
  }
  const half = lidSteps / 2
  if (a(half) < 0.4 || a(half) > 0.55) {
    return `The eye shows ${a(half).toFixed(3)} at ${at(half)}, outside 0.40 to 0.55.`
  }
  for (let k = 2; k < lidSteps; k++) {
    const step = a(k) - a(k - 1)
    if (step < 0.02 || step > 0.1) {
      return `The eye changes by ${step.toFixed(3)} from ${at(k - 1)} to ${at(k)}, outside 0.02 to 0.10.`
    }
  }
  return undefined
}

type Vector<Length extends 3 | 4> = Length extends 3
  ? [number, number, number]
  : [number, number, number, number]

/** The components of the vector constant `name` in fox.wgsl. */
function constant<Length extends 3 | 4>(
  name: string,
  length: Length
): Vector<Length> {
  const pattern = new RegExp(`const ${name} = vec${length}f\\(([^)]*)\\)`)
  const components = pattern
    .exec(source("fox.wgsl"))?.[1]
    ?.split(",")
    .map(Number)
  if (components?.length !== length || components.some(Number.isNaN)) {
    fail(`fox.wgsl has no ${name} = vec${length}f(...).`)
  }
  return components as Vector<Length>
}

/** The pixel column of scene x in a cell `cell` pixels wide. Scene units span -1 to 1, +y up. */
function scenePixel(unit: number, cell: number): number {
  return Math.round(((unit + 1) / 2) * cell)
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
