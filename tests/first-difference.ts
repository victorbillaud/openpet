const context = 150

// Compare long texts with this, not `toBe`: Vitest's failure diff is quadratic
// in the differing lines and hangs for hours on a timeline of millions of
// characters.
export function firstDifference(
  actual: string,
  expected: string
): string | undefined {
  if (actual === expected) return undefined
  let at = 0
  while (actual[at] === expected[at]) at++
  const before = actual.slice(0, at)
  const lineStart = before.lastIndexOf("\n") + 1
  const around = (text: string) => {
    const lineEnd = text.indexOf("\n", at)
    const end = lineEnd === -1 ? text.length : lineEnd + 1
    return JSON.stringify(
      text.slice(Math.max(lineStart, at - context), Math.min(end, at + context))
    )
  }
  return [
    `line ${before.split("\n").length}, column ${at - lineStart + 1}:`,
    `  actual:   ${around(actual)}`,
    `  expected: ${around(expected)}`,
  ].join("\n")
}
