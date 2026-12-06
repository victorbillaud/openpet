import type { BlendMode, ChannelMeta, Frame, Renderer } from "@openpet/contract"
import { interpolate } from "@openpet/renderer-canvas"

// A copy of the canvas renderer's playhead, which `@openpet/renderer-canvas`
// doesn't export. tests/demo/web-playhead.test.ts fails if the two part ways.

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

const rests: Readonly<
  Record<BlendMode, (range: ChannelMeta["range"]) => number>
> = {
  add: () => 0,
  min: ([, max]) => max,
}

/** Where a channel rests when no behavior proposes it. */
export const restOf = ({ blend, range }: ChannelMeta) => rests[blend](range)

/**
 * The canvas renderer's playhead over any set of channels: it keeps the frames
 * it receives and calls `draw` on each display frame with the channels' values
 * at the playhead. A draw that throws stops the drawing and is thrown again
 * from the next `render`, so the runtime detaches the renderer.
 */
export function createPlayhead<Channel extends string>(options: {
  readonly channels: Readonly<Record<Channel, ChannelMeta>>
  readonly tickHz: number
  readonly draw: (values: Readonly<Record<Channel, number>>) => void
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void } {
  const {
    channels: metas,
    tickHz,
    draw: drawValues,
    now = () => performance.now(),
    requestFrame = (draw) => requestAnimationFrame(draw),
  } = options
  const channels = Object.keys(metas) as Channel[]
  const maxLag = (maxLagMs * tickHz) / 1000
  let frames: Frame[] = []
  let position = 0
  let drawnAt: number | undefined
  let interval = 0
  let catchingUp = false
  let failure: { readonly error: unknown } | undefined
  let drawing = false
  let stopped = false

  function draw() {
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
        channels.map((channel) => {
          const start = a.channels[channel] ?? restOf(metas[channel])
          const end = b.channels[channel] ?? start
          const { interpolation } = metas[channel]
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
      ) as Record<Channel, number>
      drawValues(values)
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
        position = frame.tick - 1
        catchingUp = false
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
