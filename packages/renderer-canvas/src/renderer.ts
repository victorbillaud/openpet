import { faceProfile, type Frame, type Renderer } from "@openpet/contract"
import {
  drawFace,
  type FaceChannel,
  type FaceContext,
  type FaceValues,
} from "./face.ts"
import { interpolate } from "./interpolate.ts"

/** Provisional, no source: how much faster than real time it plays a backlog. */
const catchUpSpeed = 2

/**
 * Provisional, no source. A stall also stalls the drawing, so the first draw
 * after one sees a long time pass. Moving at most two ticks per drawn frame
 * keeps every frame of the backlog within one tick of a drawn position.
 */
const maxTicksPerDraw = 2

/** Provisional: the runtime's long gap, itself provisional. */
const maxLagMs = 2000

const rest: FaceValues = {
  "face.breath": 0,
  "face.eyeOpenness": 1,
  "face.mouthOpenness": 0,
}

const channels = Object.keys(faceProfile.channels) as FaceChannel[]

/**
 * @experimental Draws the face profile on a 2D canvas, on its own clock, and
 * ignores every other channel. It keeps the frames it receives and plays them
 * with a playhead, interpolating between two consecutive frames by each
 * channel's interpolation. The playhead trails the newest frame by up to a
 * tick, and plays any backlog at twice the speed until it catches up. A draw
 * that throws stops the drawing and is thrown again from the next `render`,
 * so the runtime detaches the renderer.
 */
export function createCanvasRenderer(options: {
  readonly context: FaceContext
  readonly tickHz: number
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void } {
  const {
    context,
    tickHz,
    now = () => performance.now(),
    requestFrame = (draw) => requestAnimationFrame(draw),
  } = options
  const maxLag = (maxLagMs * tickHz) / 1000
  let frames: Frame[] = []
  let position = 0
  let drawnAt: number | undefined
  let failure: { readonly error: unknown } | undefined
  let drawing = false
  let stopped = false

  function draw() {
    if (stopped) return
    try {
      const time = now()
      const elapsed =
        drawnAt === undefined ? 0 : ((time - drawnAt) * tickHz) / 1000
      drawnAt = time
      const newest = frames.at(-1)!.tick
      const speed = newest - position > 1 ? catchUpSpeed : 1
      position = Math.min(
        newest,
        position + Math.min(elapsed * speed, maxTicksPerDraw)
      )
      const from = Math.floor(position)
      frames = frames.slice(from - frames[0]!.tick)
      const [a, b = a] = frames as [Frame, Frame?]
      const values = Object.fromEntries(
        channels.map((channel) => {
          const start = a.channels[channel] ?? rest[channel]
          const end = b.channels[channel] ?? start
          const { interpolation } = faceProfile.channels[channel]
          return [
            channel,
            interpolate(interpolation, start, end, position - from),
          ]
        })
      ) as FaceValues
      drawFace(context, values)
    } catch (error) {
      failure = { error }
      return
    }
    requestFrame(draw)
  }

  return {
    capabilities: { channels },
    render(frame) {
      if (failure) throw failure.error
      if (frames.length === 0 || frame.tick - position > maxLag) {
        frames = []
        position = frame.tick
      }
      frames.push(frame)
      if (drawing) return
      drawing = true
      requestFrame(draw)
    },
    stop() {
      stopped = true
    },
  }
}
