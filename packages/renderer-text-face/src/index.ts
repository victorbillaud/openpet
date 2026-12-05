import type { faceProfile, Frame, Renderer } from "@openpet/contract"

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

/** @experimental Provisional glyphs and thresholds, most open first. */
const openMouths = [
  { from: 0.7, glyph: "O" },
  { from: 0.3, glyph: "o" },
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
 * @experimental Provisional threshold, no source. The eyes and mouth sit one
 * column left once gaze x is below `-beyond`, one right above `beyond`, and in
 * the middle otherwise. Every place attention looks at is at least 0.17 from
 * it, more than a dart, so a held look never flickers.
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

/**
 * @experimental Writes the face through `write` whenever it changes. The host
 * owns the terminal and decides where the text goes.
 */
export function createTextFaceRenderer(
  write: (text: string) => void
): Renderer {
  let shown: string | undefined
  return {
    capabilities: { channels: drawn },
    render(frame) {
      const face = textFace(frame)
      if (face === shown) return
      shown = face
      write(face)
    },
  }
}
