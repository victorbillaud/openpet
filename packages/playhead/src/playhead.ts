import {
  presentationDelayMs,
  type BlendMode,
  type ChannelMeta,
  type ClipEvent,
  type Frame,
  type Renderer,
} from "@openpet/contract"
import { interpolate } from "./interpolate.ts"

/**
 * Provisional: neither a canvas nor the browser reports when a draw is seen,
 * so it stays 0 until the web demo's sync page is filmed. Its value is then
 * how late the sync page's flash comes after the click it should meet.
 */
const latencyMs = 0

/** The value a channel starts from when the frame lacks it. */
const rests: Readonly<Record<BlendMode, (meta: ChannelMeta) => number>> = {
  add: ({ range: [min, max] }) => Math.min(max, Math.max(min, 0)),
  min: (meta) => meta.range[1],
}

/** The newest of `timed` due at `playhead`, and those after it. */
function fromNewestDue<T extends { readonly timeMs: number }>(
  timed: T[],
  playhead: number
): T[] {
  let passed = 0
  while (timed[passed + 1] && timed[passed + 1]!.timeMs <= playhead) passed++
  return passed > 0 ? timed.slice(passed) : timed
}

/**
 * @experimental Plays the channels it is given on frame time and gives `draw`
 * their values at the playhead, by the same ids, and the clip that shows
 * there, if any. The clip's `size` is 1 as authored, and its `progress` runs
 * from 0 to 1 over its length, linear on frame time. A clip that arrives late
 * joins partway, and the newest of two that overlap shows. A channel the frame
 * lacks starts from its rest and moves to the next frame's value if that frame
 * has it. Its rest is the value of its range closest to 0 for `add`, and the
 * top of its range for `min`. When only the next frame lacks it, it holds its
 * value until that frame's time. The playhead presents engine time T at T plus
 * the clock offset plus `presentationDelayMs`, never earlier, where the offset
 * is the smallest difference it has seen between a frame's arrival on `now`
 * and its time. It draws nothing until its first frame is due. It interpolates
 * between the two frames around it by each channel's interpolation, and holds
 * the newest frame once it has passed it. After a stall it jumps to the
 * present. Across a skipped gap it holds the last frame, then cuts to the wake
 * frame at that frame's time. A draw that throws stops the drawing and is
 * thrown again from the next `render`, so the runtime detaches the renderer.
 */
export function createPlayhead<Id extends string>(options: {
  readonly channels: Readonly<Record<Id, ChannelMeta>>
  readonly draw: (
    values: Readonly<Record<NoInfer<Id>, number>>,
    clip:
      | {
          readonly name: string
          readonly size: number
          readonly progress: number
        }
      | undefined
  ) => void
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void } {
  const {
    channels,
    draw,
    now = () => performance.now(),
    requestFrame = (callback) => requestAnimationFrame(callback),
  } = options
  const played = Object.entries<ChannelMeta>(channels).map(([id, meta]) => ({
    id,
    rest: rests[meta.blend](meta),
    interpolation: meta.interpolation,
  }))
  let frames: Frame[] = []
  let clips: ClipEvent[] = []
  let offset = Infinity
  let msPerTick = Infinity
  let spans = 0
  let failure: { readonly error: unknown } | undefined
  let drawing = false
  let stopped = false

  const playheadAt = (time: number) =>
    time - offset - presentationDelayMs + latencyMs

  function dropBefore(playhead: number) {
    frames = fromNewestDue(frames, playhead)
    clips = fromNewestDue(clips, playhead)
  }

  function clipAt(playhead: number) {
    const [clip] = clips
    if (!clip) return undefined
    const { name, size, lengthMs } = clip.payload
    const progress = (playhead - clip.timeMs) / lengthMs
    return progress >= 0 && progress < 1 ? { name, size, progress } : undefined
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
          played.map(({ id, rest, interpolation }) => {
            const start = a.channels[id] ?? rest
            const end = b?.channels[id] ?? start
            return [id, interpolate(interpolation, start, end, t)]
          })
        ) as Record<Id, number>
        draw(values, clipAt(playhead))
      }
    } catch (error) {
      failure = { error }
      return
    }
    requestFrame(play)
  }

  return {
    contract: 1,
    capabilities: { channels: Object.keys(channels), events: [] },
    render(frame, events) {
      if (stopped) return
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
      for (const event of events) if (event.kind === "clip") clips.push(event)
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
