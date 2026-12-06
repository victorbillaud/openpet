import { faceProfile, type Frame, type Renderer } from "@openpet/contract"
import {
  drawFace,
  faceChannels,
  type FaceContext,
  type FaceValues,
} from "./face.ts"
import { interpolate } from "./interpolate.ts"

/** Provisional, no source: how much faster than real time it plays a backlog. */
const catchUpSpeed = 2

/**
 * Provisional, no source: the backlog, in ticks, past which it catches up. It
 * stops once the backlog is back to a tick. Steady playback trails by up to
 * two ticks, since the playhead can't know where in a tick it started.
 */
const catchUpFrom = 3

/** Provisional: the runtime's long gap, itself provisional. */
const maxLagMs = 2000

const rest: FaceValues = {
  "face.breath": 0,
  "face.eyeOpenness": 1,
  "face.mouthCurve": 0,
  "face.mouthOpenness": 0,
  "face.gazeX": 0,
  "face.gazeY": 0,
}

/**
 * @experimental Draws the face profile on a 2D canvas with
 * {@link createPlayhead}, and ignores every other channel.
 */
export function createCanvasRenderer(options: {
  readonly context: FaceContext
  readonly tickHz: number
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void } {
  const { context, ...clock } = options
  return createPlayhead({
    ...clock,
    draw: (values) => drawFace(context, values),
  })
}

/**
 * @experimental Plays the face profile on its own clock and gives `draw` its
 * values at the playhead. It keeps the frames it receives, interpolating
 * between two consecutive frames by each channel's interpolation. The
 * playhead moves at the display's pace and trails the newest frame by up to
 * two ticks. It plays a longer backlog at twice the speed until it is a tick
 * behind again. A draw that throws stops the drawing and is thrown again from
 * the next `render`, so the runtime detaches the renderer. `tickHz` is
 * provisional, since frames will carry engine time.
 */
export function createPlayhead(options: {
  readonly tickHz: number
  readonly draw: (values: FaceValues) => void
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void } {
  const {
    tickHz,
    draw,
    now = () => performance.now(),
    requestFrame = (callback) => requestAnimationFrame(callback),
  } = options
  const maxLag = (maxLagMs * tickHz) / 1000
  let frames: Frame[] = []
  let position = 0
  let drawnAt: number | undefined
  let interval = 0
  let catchingUp = false
  let failure: { readonly error: unknown } | undefined
  let drawing = false
  let stopped = false

  function play() {
    if (stopped) return
    try {
      const time = now()
      const elapsed =
        drawnAt === undefined ? 0 : ((time - drawnAt) * tickHz) / 1000
      // A stall stalls the drawing too. The draw after one moves only as far
      // as the draw before, so the backlog is played rather than skipped.
      const stalled = interval > 0 && elapsed > 2 * interval
      const step = stalled ? interval : elapsed
      interval = stalled ? 2 * interval : elapsed
      const newest = frames.at(-1)!.tick
      if (drawnAt === undefined) position = newest - 1
      drawnAt = time
      if (newest - position - step > catchUpFrom) catchingUp = true
      position = Math.min(
        position + step * (catchingUp ? catchUpSpeed : 1),
        catchingUp ? newest - 1 : newest
      )
      if (newest - position <= 1) catchingUp = false
      const from = Math.max(Math.floor(position), frames[0]!.tick)
      frames = frames.slice(from - frames[0]!.tick)
      const [a, b = a] = frames as [Frame, Frame?]
      const values = Object.fromEntries(
        faceChannels.map((channel) => {
          const start = a.channels[channel] ?? rest[channel]
          const end = b.channels[channel] ?? start
          const { interpolation } = faceProfile.channels[channel]
          return [
            channel,
            interpolate(
              interpolation,
              start,
              end,
              Math.max(0, position - from)
            ),
          ]
        })
      ) as FaceValues
      draw(values)
    } catch (error) {
      failure = { error }
      return
    }
    requestFrame(play)
  }

  return {
    capabilities: { channels: faceChannels },
    render(frame) {
      if (failure) throw failure.error
      if (frames.length === 0 || frame.tick - position > maxLag) {
        frames = []
        position = frame.tick - 1
        catchingUp = false
      }
      frames.push(frame)
      if (drawing) return
      drawing = true
      requestFrame(play)
    },
    stop() {
      stopped = true
    },
  }
}
