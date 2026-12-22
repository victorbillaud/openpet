/** The width a line needs to stay in a list item, or a quote's marker. */
type Container = number | ">"

/** What the lines so far leave open. */
interface Open {
  readonly containers: readonly Container[]
  readonly fence?:
    { readonly marker: string; readonly depth: number } | undefined
  readonly paragraph: boolean
  /** Whether the last line opened a list item and left it empty. */
  readonly bare?: boolean
  /** The length of the backtick run that opened a code span, or 0. */
  readonly span: number
}

interface Line extends Open {
  /** Whether the whole line is code. */
  readonly code: boolean
  /** The line past its containers. */
  readonly content: string
}

/**
 * @experimental Follows which part of a streamed Markdown text is code: spans,
 * fences and indented blocks, in lists and quotes too (CommonMark). It never
 * looks ahead, so an open code span holds until its match or the end of its
 * paragraph.
 */
export function createCodeTracker() {
  let open: Open = { containers: [], paragraph: false, span: 0 }
  let line = ""
  // Past its first emoji, only a backtick can change the answer for a line.
  let code: boolean | undefined
  return {
    /** Takes the text in order. */
    add(text: string) {
      if (/[`\n]/.test(text)) code = undefined
      const [end = "", ...lines] = text.split("\n")
      line += end
      for (const next of lines) {
        open = closeLine(open, line.replace(/\r$/, ""))
        line = next
      }
    },
    /** Whether an emoji that comes next is code. */
    inCode(): boolean {
      if (code === undefined) {
        const read = closeLine(open, line + "x")
        code = read.code || read.span > 0
      }
      return code
    },
  }
}

function closeLine(open: Open, line: string): Line {
  const read = readLine(open, line)
  return { ...read, span: spanAfter(read.span, read.content) }
}

function spanAfter(span: number, text: string): number {
  let at = 0
  for (;;) {
    // A backslash escapes a backtick outside code only.
    const next = (span ? /`+/ : /\\.|`+/).exec(text.slice(at))
    if (!next) return span
    at += next.index + next[0].length
    if (next[0][0] === "\\") continue
    if (!span) span = next[0].length
    else if (next[0].length === span) span = 0
  }
}

/** Tabs as the spaces they stand for: a tab stop every four columns. */
function untabbed(line: string): string {
  return line.replace(/[^\t]*\t/g, (part) => {
    const width = part.length - 1
    return part.slice(0, width) + " ".repeat(4 - (width % 4))
  })
}

function readLine(open: Open, line: string): Line {
  let rest = untabbed(line)
  let kept = 0
  for (const container of open.containers) {
    const inside =
      container === ">" ? /^ {0,3}> ?/.exec(rest)?.[0].length : container
    if (inside === undefined) break
    if (container !== ">" && /[^ ]/.test(rest.slice(0, inside))) break
    rest = rest.slice(inside)
    kept++
  }
  const containers = open.containers.slice(0, kept)
  const block = { containers, paragraph: false, span: 0, code: false }
  const { fence } = open
  if (fence && kept >= fence.depth) {
    const end = /^ {0,3}(`{3,}|~{3,}) *$/.exec(rest)?.[1]
    return {
      ...block,
      fence: end?.startsWith(fence.marker) ? undefined : fence,
      code: true,
      content: rest,
    }
  }
  for (;;) {
    const indent = rest.search(/[^ ]/)
    const content = rest.slice(indent)
    // A blank line ends an item that is still empty.
    if (indent < 0) {
      const bare = containers.length > kept
      const inItem = !bare && kept === open.containers.length
      if (open.bare && inItem) containers.pop()
      return { ...block, bare, content: "" }
    }
    const continues = open.paragraph && containers.length === kept
    const text = {
      containers: continues ? open.containers : containers,
      paragraph: true,
      span: continues ? open.span : 0,
      code: false,
      content,
    }
    if (indent > 3) return continues ? text : { ...block, code: true, content }
    if (content[0] === ">") {
      containers.push(">")
      rest = content.replace(/^> ?/, "")
      continue
    }
    const follows = continues && kept === open.containers.length
    const breaks = /^([-*_])(?: *\1){2,} *$/.test(content)
    const underlines = follows && /^(?:=+|-+) *$/.test(content)
    if (breaks || underlines || /^#{1,6}(?: |$)/.test(content))
      return { ...block, content }
    const [item, number = "1"] =
      /^(?:[-+*]|(\d{1,9})[.)])(?= |$)/.exec(content) ?? []
    const inner = content.slice(item?.length)
    if (item && !(follows && (Number(number) !== 1 || !/[^ ]/.test(inner)))) {
      const gap = /^ {1,4}(?=[^ ])/.exec(inner)?.[0].length ?? 1
      containers.push(indent + item.length + gap)
      rest = inner.slice(gap)
      continue
    }
    const marker = /^(?:`{3,}(?=[^`]*$)|~{3,})/.exec(content)?.[0]
    if (!marker) return text
    return {
      ...block,
      fence: { marker, depth: containers.length },
      // Backticks later on this line would make a backtick marker a code span,
      // so it counts as one until the line ends.
      code: marker[0] === "~",
      content,
    }
  }
}
