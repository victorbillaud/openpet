import { drawFace, type FaceContext, type FaceValues } from "../src/index.ts"

export interface Call {
  readonly name: string
  readonly args: readonly number[]
  readonly lineWidth: number
}

/** A 2D context that records its draw calls instead of drawing. */
export function fakeContext(width = 200, height = 200) {
  const calls: Call[] = []
  const context = {
    canvas: { width, height } as HTMLCanvasElement,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
  } as FaceContext
  for (const name of [
    "clearRect",
    "beginPath",
    "ellipse",
    "moveTo",
    "lineTo",
    "quadraticCurveTo",
    "fill",
    "stroke",
  ] as const) {
    Object.assign(context, {
      [name]: (...args: number[]) =>
        calls.push({ name, args, lineWidth: context.lineWidth }),
    })
  }
  return { context, calls }
}

/** Splits recorded calls into one list per drawn face. */
export function drawings(calls: readonly Call[]): Call[][] {
  const faces: Call[][] = []
  for (const call of calls) {
    if (call.name === "clearRect") faces.push([])
    faces.at(-1)?.push(call)
  }
  return faces
}

/**
 * The shapes of one drawn face: the head, the two eyes and the mouth. The
 * mouth's curve is how far its corners sit above the middle of its upper lip.
 */
export function shapesOf(face: readonly Call[]) {
  const ellipses = face.filter((call) => call.name === "ellipse")
  const [head, left, right] = ellipses.map(({ args: [x, y, rx, ry] }) => ({
    x: x!,
    y: y!,
    rx: rx!,
    ry: ry!,
  }))
  const corner = face.find((call) => call.name === "moveTo")!.args[1]!
  const [upper, lower] = face
    .filter((call) => call.name === "quadraticCurveTo")
    .map((call) => call.args[1]!)
  return {
    head: head!,
    eyes: [left!, right!] as const,
    // A quadratic curve's middle sits half way to its control point.
    mouth: {
      y: (corner + upper!) / 2,
      curve: (upper! - corner) / 2,
      depth: (lower! - upper!) / 2,
    },
  }
}

function shapesFor(values: FaceValues) {
  const { context, calls } = fakeContext()
  drawFace(context, values)
  return shapesOf(calls)
}

const none = {
  "face.breath": 0,
  "face.eyeOpenness": 0,
  "face.mouthCurve": 0,
  "face.mouthOpenness": 0,
  "face.gazeX": 0,
  "face.gazeY": 0,
}
const full = {
  "face.breath": 1,
  "face.eyeOpenness": 1,
  "face.mouthCurve": 1,
  "face.mouthOpenness": 1,
  "face.gazeX": 1,
  "face.gazeY": 1,
}

const low = shapesFor(none)
const high = shapesFor(full)

/**
 * Reads the channel values back from one drawn face on a 200 by 200 canvas,
 * by comparing it with faces drawn at 0 and at 1. Each shape is linear in
 * its channel.
 */
export function valuesOf(face: readonly Call[]): FaceValues {
  const drawn = shapesOf(face)
  const scale = (value: number, at0: number, at1: number) =>
    (value - at0) / (at1 - at0)
  return {
    "face.breath": scale(drawn.head.ry, low.head.ry, high.head.ry),
    "face.eyeOpenness": scale(
      drawn.eyes[0].ry,
      low.eyes[0].ry,
      high.eyes[0].ry
    ),
    "face.mouthCurve": scale(
      drawn.mouth.curve,
      low.mouth.curve,
      high.mouth.curve
    ),
    "face.mouthOpenness": scale(
      drawn.mouth.depth,
      low.mouth.depth,
      high.mouth.depth
    ),
    "face.gazeX": scale(middleOf(drawn), middleOf(low), middleOf(high)),
    "face.gazeY": liftOf(drawn) / liftOf(high),
  }
}

/** Between the eyes, which breath leaves in place. */
function middleOf({ eyes }: ReturnType<typeof shapesOf>) {
  return (eyes[0].x + eyes[1].x) / 2
}

/** How far gaze lifts the eyes: their height above the mouth, less breath's share. */
function liftOf({ eyes, mouth, head }: ReturnType<typeof shapesOf>) {
  const grow = head.ry / low.head.ry
  return mouth.y - eyes[0].y - (low.mouth.y - low.eyes[0].y) * grow
}
