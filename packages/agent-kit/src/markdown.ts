/** The width a line needs to stay in a list item, or a quote's marker. */
type Container = number | ">"

/** What the lines so far leave open. */
interface Open {
  readonly containers: readonly Container[]
  readonly fence?:
    { readonly marker: string; readonly depth: number } | undefined
  readonly paragraph: boolean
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
  // The current line up to `read`, once something visible fixed its blocks.
  let current: { code: boolean; span: number } | undefined
  let read = 0
  return {
    /** Takes the text in order. */
    add(text: string) {
      const [end = "", ...lines] = text.split("\n")
      line += end
      for (const next of lines) {
        open = closeLine(open, line.replace(/\r$/, ""))
        line = next
        current = undefined
        read = 0
      }
    },
    /** Whether an emoji that comes next is code. */
    inCode(): boolean {
      const { code, span } = current ?? readLine(open, line + "x")
      current = { code, span: spanAfter(span, line.slice(read)) }
      read = line.length
      return code || current.span > 0
    },
  }
}

function closeLine(open: Open, line: string): Open {
  const { containers, fence, paragraph, span, content } = readLine(open, line)
  return {
    containers,
    fence,
    paragraph,
    span: paragraph ? spanAfter(span, content) : 0,
  }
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
  let text = line
  for (let at = text.indexOf("\t"); at >= 0; at = text.indexOf("\t"))
    text = text.slice(0, at) + " ".repeat(4 - (at % 4)) + text.slice(at + 1)
  return text
}

function readLine(open: Open, line: string): Line {
  let rest = untabbed(line)
  let kept = 0
  for (const container of open.containers) {
    const inside =
      container === ">" ? /^ {0,3}> ?/.exec(rest)?.[0].length : container
    if (inside === undefined) break
    if (container !== ">" && rest.slice(0, inside).trim()) break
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
    if (indent < 0) return { ...block, content: "" }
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
    if (item && !(follows && (Number(number) !== 1 || !inner.trim()))) {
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
      // Backticks later on this line would make its marker a code span.
      span: text.span,
      code: marker[0] === "~",
      content,
    }
  }
}
