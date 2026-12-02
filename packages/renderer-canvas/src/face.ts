import type { faceProfile } from "@openpet/contract"

/** @experimental */
export type FaceChannel = keyof typeof faceProfile.channels

/** @experimental One value for each face channel. */
export type FaceValues = Readonly<Record<FaceChannel, number>>

/** @experimental The part of a 2D canvas context the face draws with. */
export type FaceContext = Pick<
  CanvasRenderingContext2D,
  | "canvas"
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "lineCap"
  | "clearRect"
  | "beginPath"
  | "ellipse"
  | "moveTo"
  | "lineTo"
  | "quadraticCurveTo"
  | "fill"
  | "stroke"
>

/**
 * Provisional, no source: lengths are fractions of the canvas's shorter side,
 * measured down from its top.
 */
const look = {
  bottom: 0.9,
  head: { rx: 0.38, ry: 0.32 },
  growth: { x: 0.02, y: 0.06 },
  eye: { dx: 0.13, y: 0.5, rx: 0.045, ry: 0.06, line: 0.012 },
  mouth: { y: 0.66, halfWidth: 0.05, restDepth: 0.02, openDepth: 0.07 },
  skin: "#f4d9b0",
  ink: "#3b2f2a",
} as const

/**
 * @experimental Draws a face filling the canvas's shorter side. Breath makes
 * the head taller and a little wider with its bottom fixed, and the features
 * ride up with it. Eye openness sets the eyes' height, down to a lid line.
 * Mouth openness deepens the mouth from a small smile.
 */
export function drawFace(context: FaceContext, values: FaceValues): void {
  const { width, height } = context.canvas
  const size = Math.min(width, height)
  const left = (width - size) / 2
  const top = (height - size) / 2
  const breath = values["face.breath"]
  const grow = { x: 1 + look.growth.x * breath, y: 1 + look.growth.y * breath }
  const x = (at: number) => left + size * (0.5 + (at - 0.5) * grow.x)
  const y = (at: number) =>
    top + size * (look.bottom - (look.bottom - at) * grow.y)

  context.clearRect(0, 0, width, height)
  context.fillStyle = look.skin
  context.beginPath()
  context.ellipse(
    x(0.5),
    y(look.bottom - look.head.ry),
    size * look.head.rx * grow.x,
    size * look.head.ry * grow.y,
    0,
    0,
    2 * Math.PI
  )
  context.fill()

  context.fillStyle = look.ink
  context.strokeStyle = look.ink
  context.lineWidth = size * look.eye.line
  context.lineCap = "round"
  for (const side of [-1, 1]) {
    context.beginPath()
    context.ellipse(
      x(0.5 + side * look.eye.dx),
      y(look.eye.y),
      size * look.eye.rx,
      size * look.eye.ry * values["face.eyeOpenness"],
      0,
      0,
      2 * Math.PI
    )
    context.fill()
    context.stroke()
  }

  const { halfWidth, restDepth, openDepth } = look.mouth
  const depth = size * (restDepth + openDepth * values["face.mouthOpenness"])
  const mouthY = y(look.mouth.y)
  context.beginPath()
  context.moveTo(x(0.5 - halfWidth), mouthY)
  context.lineTo(x(0.5 + halfWidth), mouthY)
  // A quadratic curve reaches half way to its control point.
  context.quadraticCurveTo(
    x(0.5),
    mouthY + 2 * depth,
    x(0.5 - halfWidth),
    mouthY
  )
  context.fill()
  context.stroke()
}
