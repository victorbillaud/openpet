import {
  presentationDelayMs,
  type faceProfile,
  type Frame,
  type Renderer,
} from "@openpet/contract"

const drawn = [
  "face.breath",
  "face.eyeOpenness",
  "face.mouthCurve",
  "face.mouthOpenness",
  "face.gazeX",
] as const satisfies readonly (keyof typeof faceProfile.channels)[]

/** @experimental Provisional glyphs and thresholds, most open first. */
const eyes = [
  { from: 0.9, glyph: "◕" },
  { from: 0.3, glyph: "◒" },
  { from: -Infinity, glyph: "-" },
] as const

/**
 * @experimental Provisional glyphs and thresholds, most open first. `o` opens
 * below lipsync's lowest peak, 0.175 at the lowest energy, so every syllable
 * shows, and above its parted 0.04. No source.
 */
const openMouths = [
  { from: 0.7, glyph: "O" },
  { from: 0.15, glyph: "o" },
] as const

/**
 * @experimental Provisional glyphs and threshold, no source, all one column
 * wide. A closed mouth smiles or frowns once its curve is `beyond` from 0.
 */
const closedMouths = {
  smile: "‿",
  neutral: "_",
  frown: "⁀",
  beyond: 0.25,
} as const

/**
 * @experimental Provisional band edges, no source. Eased breath spends most of
 * its time near 0 and 1, so equal bands would hold the face still at either
 * end. The band above a full breath is reached only by an overlay such as a
 * sigh.
 */
const swells = [
  { from: 1.1, inner: 3 },
  { from: 0.6, inner: 2 },
  { from: 0.15, inner: 1 },
  { from: -Infinity, inner: 0 },
] as const

const maxSwell = 3

/**
 * @experimental Provisional threshold, no source. Every place attention looks
 * at is at least 0.17 from it, more than a dart, so a held look never
 * flickers.
 */
const glances = { beyond: 0.33 } as const

/**
 * @experimental Draws `face.eyeOpenness` as the eyes, `face.mouthOpenness` as
 * the mouth, `face.mouthCurve` as a closed mouth's smile or frown,
 * `face.breath` as the face swelling by up to three spaces, and `face.gazeX`
 * as the eyes and mouth sitting one column left or right, always in the same
 * width. An open mouth shows whatever its curve.
 */
export function textFace(frame: Frame): string {
  const read = (channel: (typeof drawn)[number], rest: number) =>
    frame.channels[channel] ?? rest
  const openness = read("face.eyeOpenness", 1)
  const mouthOpenness = read("face.mouthOpenness", 0)
  const curve = read("face.mouthCurve", 0)
  const breath = read("face.breath", 0)
  const gaze = read("face.gazeX", 0)
  const eye = eyes.find(({ from }) => openness >= from)?.glyph ?? "-"
  const mouth =
    openMouths.find(({ from }) => mouthOpenness >= from)?.glyph ??
    (curve >= closedMouths.beyond
      ? closedMouths.smile
      : curve <= -closedMouths.beyond
        ? closedMouths.frown
        : closedMouths.neutral)
  const swell = swells.find(({ from }) => breath >= from)?.inner ?? 0
  const inner = " ".repeat(swell)
  const outer = " ".repeat(maxSwell - swell)
  const shift = gaze < -glances.beyond ? 0 : gaze > glances.beyond ? 2 : 1
  const before = " ".repeat(shift)
  const after = " ".repeat(2 - shift)
  return `${outer}(${inner}${before}${eye}${mouth}${eye}${after}${inner})${outer}`
}

/** Provisional: a terminal doesn't report when a write is seen. */
const latencyMs = 0

/**
 * @experimental Writes the face through `write` whenever it changes, on frame
 * time: a frame's time T at T plus the clock offset plus
 * `presentationDelayMs`, never earlier, where the offset is the smallest
 * difference it has seen between a frame's arrival on `now` and its time. Of
 * the frames due at once, such as a stall's, it writes only the newest. A
 * `write` that throws is thrown again from the next `render`, so the runtime
 * detaches the renderer. The host owns the terminal and decides where the
 * text goes.
 */
export function createTextFaceRenderer(
  write: (text: string) => void,
  options: {
    readonly now?: () => number
    readonly schedule?: (present: () => void, delayMs: number) => void
  } = {}
): Renderer {
  const {
    now = () => performance.now(),
    schedule = (present, delayMs) => setTimeout(present, delayMs),
  } = options
  let queued: Frame[] = []
  let offset = Infinity
  let waking = false
  let shown: string | undefined
  let failure: { readonly error: unknown } | undefined

  const dueIn = (frame: Frame, time: number) =>
    frame.timeMs + offset + presentationDelayMs - latencyMs - time

  function wake(time: number) {
    waking = true
    schedule(present, Math.max(0, dueIn(queued[0]!, time)))
  }

  function present() {
    waking = false
    const time = now()
    const due = queued.findIndex((frame) => dueIn(frame, time) > 0)
    const count = due === -1 ? queued.length : due
    const newest = queued[count - 1]
    queued = queued.slice(count)
    if (newest) {
      const face = textFace(newest)
      if (face !== shown) {
        try {
          write(face)
        } catch (error) {
          failure = { error }
          return
        }
        shown = face
      }
    }
    if (queued.length > 0) wake(time)
  }

  return {
    contract: 1,
    capabilities: { channels: drawn, events: [] },
    render(frame) {
      if (failure) throw failure.error
      const arrival = now()
      offset = Math.min(offset, arrival - frame.timeMs)
      queued.push(frame)
      if (!waking) wake(arrival)
    },
  }
}
