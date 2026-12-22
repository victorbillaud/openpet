import {
  faceProfile,
  presentationDelayMs,
  type Frame,
  type Renderer,
} from "@openpet/contract"
import {
  drawFace,
  faceChannels,
  type FaceContext,
  type FaceValues,
} from "./face.ts"
import { interpolate } from "./interpolate.ts"

/**
 * Provisional: neither a canvas nor the browser reports when a draw is seen,
 * so it stays 0 until the web demo's sync page is filmed. Its value is then
 * how late the sync page's flash comes after the click it should meet.
 */
const latencyMs = 0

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
 * @experimental Plays the face profile on frame time and gives `draw` its
 * values at the playhead. The playhead presents engine time T at T plus the
 * clock offset plus `presentationDelayMs`, never earlier, where the offset is
 * the smallest difference it has seen between a frame's arrival on `now` and
 * its time. It draws nothing until its first frame is due. It interpolates between the two frames around it by each
 * channel's interpolation, and holds the newest frame once it has passed it.
 * After a stall it jumps to the present. Across a skipped gap it holds the last
 * frame, then cuts to the wake frame at that frame's time. A draw that throws
 * stops the drawing and is thrown again from the next `render`, so the
 * runtime detaches the renderer.
 */
export function createPlayhead(options: {
  readonly draw: (values: FaceValues) => void
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void } {
  const {
    draw,
    now = () => performance.now(),
    requestFrame = (callback) => requestAnimationFrame(callback),
  } = options
  let frames: Frame[] = []
  let offset = Infinity
  let msPerTick = Infinity
  let spans = 0
  let failure: { readonly error: unknown } | undefined
  let drawing = false
  let stopped = false

  const playheadAt = (time: number) =>
    time - offset - presentationDelayMs + latencyMs

  function dropBefore(playhead: number) {
    let passed = 0
    while (frames[passed + 1] && frames[passed + 1]!.timeMs <= playhead) {
      passed++
    }
    if (passed > 0) frames = frames.slice(passed)
  }

  // Frame times are divisions, so two spans of one tick can differ in the
  // last bit. Half a tick of margin keeps that from reading as a gap. One
  // span alone can't tell a tick from a gap, so the first pair is held.
  const skipped = (a: Frame, b: Frame) =>
    spans < 2 || b.timeMs - a.timeMs > (b.tick - a.tick + 0.5) * msPerTick

  function play() {
    if (stopped) return
    try {
      const playhead = playheadAt(now())
      dropBefore(playhead)
      const [a, b] = frames as [Frame, Frame?]
      if (playhead >= a.timeMs) {
        const t =
          !b || skipped(a, b)
            ? 0
            : (playhead - a.timeMs) / (b.timeMs - a.timeMs)
        const values = Object.fromEntries(
          faceChannels.map((channel) => {
            const start = a.channels[channel] ?? rest[channel]
            const end = b?.channels[channel] ?? start
            const { interpolation } = faceProfile.channels[channel]
            return [channel, interpolate(interpolation, start, end, t)]
          })
        ) as FaceValues
        draw(values)
      }
    } catch (error) {
      failure = { error }
      return
    }
    requestFrame(play)
  }

  return {
    contract: 1,
    capabilities: { channels: faceChannels, events: [] },
    render(frame) {
      if (failure) throw failure.error
      const arrival = now()
      offset = Math.min(offset, arrival - frame.timeMs)
      const previous = frames.at(-1)
      if (previous) {
        spans++
        msPerTick = Math.min(
          msPerTick,
          (frame.timeMs - previous.timeMs) / (frame.tick - previous.tick)
        )
      }
      frames.push(frame)
      dropBefore(playheadAt(arrival))
      if (drawing) return
      drawing = true
      requestFrame(play)
    },
    stop() {
      stopped = true
    },
  }
}
