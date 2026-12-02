import type { Frame, Renderer } from "@openpet/contract"

/** @experimental Provisional glyphs and thresholds, most open first. */
const eyes = [
  { from: 0.9, glyph: "◕" },
  { from: 0.3, glyph: "◒" },
  { from: -Infinity, glyph: "-" },
] as const

/**
 * @experimental Provisional band edges. Eased breath spends most of its time
 * near 0 and 1, so equal bands would hold the face still at either end.
 */
const swells = [
  { from: 0.85, inner: 2 },
  { from: 0.15, inner: 1 },
  { from: -Infinity, inner: 0 },
] as const

const maxSwell = 2

/**
 * @experimental Draws `body.eyeOpenness` as the eyes and `body.breath` as the
 * face swelling by up to two spaces, always in the same width.
 */
export function textFace(frame: Frame): string {
  const openness = frame.channels["body.eyeOpenness"] ?? 1
  const breath = frame.channels["body.breath"] ?? 0
  const eye = eyes.find(({ from }) => openness >= from)?.glyph ?? "-"
  const swell = swells.find(({ from }) => breath >= from)?.inner ?? 0
  const inner = " ".repeat(swell)
  const outer = " ".repeat(maxSwell - swell)
  return `${outer}(${inner}${eye}‿${eye}${inner})${outer}`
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
    render(frame) {
      const face = textFace(frame)
      if (face === shown) return
      shown = face
      write(face)
    },
  }
}
