import { faceProfile, type Frame, type Renderer } from "@openpet/contract"

/** @experimental Provisional glyphs and thresholds, most open first. */
const eyes = [
  { from: 0.9, glyph: "◕" },
  { from: 0.3, glyph: "◒" },
  { from: -Infinity, glyph: "-" },
] as const

/** @experimental Provisional glyphs and thresholds, most open first. */
const mouths = [
  { from: 0.7, glyph: "O" },
  { from: 0.3, glyph: "o" },
  { from: -Infinity, glyph: "‿" },
] as const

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
 * @experimental Draws `face.eyeOpenness` as the eyes, `face.mouthOpenness` as
 * the mouth and `face.breath` as the face swelling by up to three spaces, always
 * in the same width.
 */
export function textFace(frame: Frame): string {
  const read = (channel: keyof typeof faceProfile.channels, rest: number) =>
    frame.channels[channel] ?? rest
  const openness = read("face.eyeOpenness", 1)
  const mouthOpenness = read("face.mouthOpenness", 0)
  const breath = read("face.breath", 0)
  const eye = eyes.find(({ from }) => openness >= from)?.glyph ?? "-"
  const mouth = mouths.find(({ from }) => mouthOpenness >= from)?.glyph ?? "‿"
  const swell = swells.find(({ from }) => breath >= from)?.inner ?? 0
  const inner = " ".repeat(swell)
  const outer = " ".repeat(maxSwell - swell)
  return `${outer}(${inner}${eye}${mouth}${eye}${inner})${outer}`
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
    capabilities: { channels: Object.keys(faceProfile.channels) },
    render(frame) {
      const face = textFace(frame)
      if (face === shown) return
      shown = face
      write(face)
    },
  }
}
