import { createHash } from "node:crypto"
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { format, resolveConfig } from "prettier"

// Provisional: the current release on 2026-12-21. A new version changes this
// line and the hashes.
const version = "18.0.0"
const hashes = {
  "ucd/auxiliary/GraphemeBreakProperty.txt":
    "0839dcb79e4ac639ecd538b1abf7c9d22e3f9dd265b7e182d33627aa4d75b45a",
  "ucd/emoji/emoji-data.txt":
    "80d00f8e616a0ef27fd6b8de3b758c06383b5d917e2977709578e68baf733bf1",
  "ucd/emoji/emoji-variation-sequences.txt":
    "ff1707564aa1f1b2fcf4ec92d609d4cb26940bc0d4dcf07f5328ad6879e84da3",
  "emoji/emoji-sequences.txt":
    "1823dce71f3dd9cb0ad1976797baee4ffbdc1909756f43af8ce4c57f732843a4",
}
const output = fileURLToPath(
  new URL("../packages/agent-kit/src/unicode.ts", import.meta.url)
)

/**
 * The code points of each row of a data file, by the row's property.
 * @param {keyof typeof hashes} file
 */
async function load(file) {
  const url = `https://www.unicode.org/Public/${version}/${file}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} gave HTTP ${response.status}.`)
  const text = await response.text()
  const hash = createHash("sha256").update(text).digest("hex")
  if (hash !== hashes[file]) throw new Error(`${url} changed: ${hash}.`)
  /** @type {Map<string, string[]>} */
  const rows = new Map()
  for (const line of text.replace(/#.*/g, "").split("\n")) {
    const [codes = "", property] = line.split(";").map((part) => part.trim())
    if (property) rows.set(property, [...(rows.get(property) ?? []), codes])
  }
  return rows
}

/** @param {string[] | undefined} rows */
function codePoints(rows = []) {
  return rows.flatMap((codes) => {
    const [first = 0, last = first] = codes
      .split("..")
      .map((code) => parseInt(code, 16))
    return Array.from({ length: last - first + 1 }, (_, i) => first + i)
  })
}

export async function generateUnicode() {
  const breaks = await load("ucd/auxiliary/GraphemeBreakProperty.txt")
  const properties = await load("ucd/emoji/emoji-data.txt")
  const variations = await load("ucd/emoji/emoji-variation-sequences.txt")
  const sequences = await load("emoji/emoji-sequences.txt")

  const emoji = new Set(codePoints(properties.get("Emoji")))
  const bases = new Set(codePoints(properties.get("Emoji_Modifier_Base")))
  const varying = new Set(codePoints([...variations.values()].flat()))
  /** @type {Map<number, string | undefined>} */
  const kinds = new Map()
  // Hangul, Indic conjuncts and controls are left out: their rules decide only
  // boundaries between characters that no emoji contains.
  for (const code of codePoints(breaks.get("Extend"))) kinds.set(code, "X")
  for (const code of codePoints(breaks.get("SpacingMark"))) kinds.set(code, "S")
  for (const code of codePoints(breaks.get("Prepend"))) kinds.set(code, "Q")
  for (const code of codePoints(properties.get("Extended_Pictographic"))) {
    const kind = (bases.has(code) ? 2 : 0) + (varying.has(code) ? 1 : 0)
    kinds.set(code, emoji.has(code) ? ["E", "V", "B", "W"][kind] : "P")
  }

  let ranges = ""
  let next = 0
  for (const first of [...kinds.keys()].sort((a, b) => a - b)) {
    if (first < next) continue
    const kind = kinds.get(first)
    let end = first + 1
    while (kinds.get(end) === kind) end++
    ranges += kind
    if (first > next) ranges += (first - next).toString(36)
    if (end > first + 1) ranges += "." + (end - first - 1).toString(36)
    next = end
  }

  const flags = (sequences.get("RGI_Emoji_Flag_Sequence") ?? []).map((codes) =>
    codes.split(" ").map((code) => parseInt(code, 16) - 0x1f1e6 + 65)
  )
  const letters = Array.from({ length: 26 }, (_, i) => 65 + i)
  const regions = letters.map((letter) =>
    String.fromCharCode(
      ...flags
        .filter(([first]) => first === letter)
        .map(([, second = 0]) => second)
    )
  )

  const source = `// Generated from Unicode ${version} by pnpm generate:unicode.

/**
 * Ranges of code points in order. Each is its kind, then in base 36 the gap
 * since the last range and, after a dot, its length less one. X extends a
 * grapheme, S is a spacing mark, Q a prepended mark and P a pictograph that is
 * no emoji. The rest are emoji: E alone, V with variation sequences, B with
 * skin tones and W with both.
 */
export const ranges = ${JSON.stringify(ranges)}

/** The second letters of the flags' region codes, by first letter from A to Z. */
export const regions = ${JSON.stringify(regions.join(" "))}
`
  return format(source, {
    ...(await resolveConfig(output)),
    filepath: output,
  })
}

if (import.meta.main) writeFileSync(output, await generateUnicode())
