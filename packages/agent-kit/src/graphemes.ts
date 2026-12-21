import { ranges, regions } from "./unicode.ts"

const starts: number[] = []
const ends: number[] = []
const kinds: string[] = []
for (const [, kind = "", gap, more] of ranges.matchAll(
  /([A-Z])([0-9a-z]*)\.?([0-9a-z]*)/g
)) {
  const start = (ends.at(-1) ?? 0) + (gap ? parseInt(gap, 36) : 0)
  starts.push(start)
  ends.push(start + 1 + (more ? parseInt(more, 36) : 0))
  kinds.push(kind)
}

const joiner = 0x200d
const isRegional = (code: number) => code >= 0x1f1e6 && code <= 0x1f1ff

/** The generated kind of a code point, or Z for the joiner and R for half a flag. */
function kindOf(code: number): string {
  if (code < 0xa9) return ""
  if (code === joiner) return "Z"
  if (isRegional(code)) return "R"
  let low = 0
  let high = starts.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (starts[middle]! <= code) low = middle + 1
    else high = middle
  }
  return low && code < ends[low - 1]! ? kinds[low - 1]! : ""
}

const isPictograph = (kind: string) => /[PEVBW]/.test(kind)

/**
 * @experimental Says for each code point of a text, in order, whether a
 * grapheme starts there (UAX #29). Exact at both ends of every emoji.
 */
export function createGraphemes(): (code: number) => boolean {
  let before = ""
  let oddFlag = false
  // Whether a pictograph and its extenders lead here, so a joiner may bind the
  // next one.
  let pictograph = false
  return (code) => {
    const kind = kindOf(code)
    const joins =
      /[XZS]/.test(kind) ||
      before === "Q" ||
      (before === "Z" && pictograph && isPictograph(kind)) ||
      (kind === "R" && before === "R" && oddFlag)
    oddFlag = kind === "R" && !(before === "R" && oddFlag)
    pictograph =
      isPictograph(kind) || (/[XZ]/.test(kind) && before !== "Z" && pictograph)
    before = kind
    return !joins
  }
}

const element = "(?:[EVBW]|[VW]F|[BW]M)"
const sequence = new RegExp(`^(?:DFK|${element}(?:Z${element})*)$`)
const nations = ["gbeng", "gbsct", "gbwls"].map((code) =>
  String.fromCodePoint(
    0x1f3f4,
    ...[...code].map((letter) => 0xe0000 + letter.charCodeAt(0)),
    0xe007f
  )
)

/**
 * @experimental Whether a text is exactly one valid emoji (UTS #51). Of the
 * flags spelled with tags, only the three recommended ones are known.
 */
export function isEmoji(text: string): boolean {
  const codes = [...text].map((character) => character.codePointAt(0)!)
  if (codes.length === 2 && codes.every(isRegional)) {
    const [first, second] = codes.map((code) => code - 0x1f1e6)
    return regions
      .split(" ")
      [first!]!.includes(String.fromCharCode(65 + second!))
  }
  const written = codes.map((code) => {
    if (code === 0xfe0f) return "F"
    if (code === 0x20e3) return "K"
    if (code >= 0x1f3fb && code <= 0x1f3ff) return "M"
    return /[0-9#*]/.test(String.fromCodePoint(code))
      ? "D"
      : kindOf(code) || "?"
  })
  return sequence.test(written.join("")) || nations.includes(text)
}
