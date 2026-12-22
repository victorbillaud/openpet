import { createIntentParser, type DroppedIntent } from "@openpet/agent-kit"
import type { Intent, Intents } from "@openpet/core"

const tag = /<\/?(feel|look|do)(?=[\s/>]|$)/gi
const anyEmoji = new RegExp("\\p{RGI_Emoji}", "gv")
const words = new Intl.Segmenter("en", { granularity: "word" })
const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" })

interface Cue {
  /** In the shown text, tags removed and emoji kept. */
  offset: number
  rawOffset: number
  verb: Intent["verb"]
}
interface TagCue extends Cue {
  tag: string
  status: "accepted" | "leaked" | DroppedIntent["reason"]
}
interface EmojiCue extends Cue {
  emoji: string
  /** How many copies in a row the one feel stands for. */
  run: number
  status: "accepted"
}

function codeRanges(raw: string) {
  const ranges: [number, number][] = []
  let fence: { marker: string; indent: number } | undefined
  let start = 0
  let proseStart = 0
  function spans(end: number) {
    const span = /(?<![\\`])(?:\\\\)*(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g
    for (const match of raw.slice(proseStart, end).matchAll(span)) {
      const at = proseStart + match.index
      ranges.push([at, at + match[0].length])
    }
  }
  for (const withBreak of raw.split(/(?<=\n)/)) {
    const line = withBreak.replace(/\r?\n$/, "")
    const next = start + withBreak.length
    if (fence) {
      const end = /^( *)(`{3,}|~{3,})[ \t]*$/.exec(line)
      if (
        end &&
        end[1]!.length <= fence.indent + 3 &&
        end[2]!.startsWith(fence.marker)
      )
        fence = undefined
      else ranges.push([start, next])
      proseStart = next
    } else if (start === proseStart && /^(?: {4}| {0,3}\t)/.test(line)) {
      ranges.push([start, next])
      proseStart = next
    } else {
      const content = line.replace(/^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/, "")
      const marker = /^ {0,3}(`{3,}(?!.*`)|~{3,})/.exec(content)?.[1]
      if (marker || !line.trim()) {
        spans(start)
        proseStart = next
        if (marker) fence = { marker, indent: line.length - content.length }
      }
    }
    start = next
  }
  spans(raw.length)
  return ranges
}

function read(raw: string, intents: Intents, emojiDisplay: "keep" | "strip") {
  const parser = createIntentParser(intents, { emojiDisplay })
  const parts = [parser.push(raw), parser.end()]
  return {
    text: parts.map((part) => part.text).join(""),
    intents: parts.flatMap((part) => part.intents),
  }
}

export function inspectReply(raw: string, intents: Intents) {
  const parser = createIntentParser({ ...intents, emoji: undefined })
  const cues: TagCue[] = []
  let text = ""
  let removed = 0
  // With one code unit per push, a closing bracket gives the exact end of an accepted tag.
  for (let i = 0; i <= raw.length; i++) {
    const part = i === raw.length ? parser.end() : parser.push(raw[i]!)
    text += part.text
    for (const { offset, intent } of part.intents) {
      cues.push({
        offset,
        rawOffset: offset + removed,
        tag: raw.slice(offset + removed, i + 1),
        verb: intent.verb,
        status: "accepted",
      })
      removed = i + 1 - offset
    }
    for (const drop of part.dropped) {
      const verb = drop.tag.match(/^<\/?(feel|look|do)/)![1] as Intent["verb"]
      cues.push({
        offset: drop.offset,
        rawOffset: drop.offset + removed,
        verb,
        tag: drop.tag,
        status: drop.reason,
      })
      removed += drop.tag.length
    }
  }

  const tags = [...cues]
  const tagsAt = (offset: number) => tags.filter((cue) => cue.offset === offset)
  /** Where the raw reply holds the shown character at an offset. */
  const rawAt = (offset: number) =>
    tags
      .filter((cue) => cue.offset <= offset)
      .reduce((at, cue) => at + cue.tag.length, offset)

  const ranges = codeRanges(raw)
  const leaks = [...text.matchAll(tag)]
  for (const match of leaks) {
    const offset = match.index
    const verb = match[1]!.toLowerCase() as Intent["verb"]
    const written = text.slice(offset).match(/^[^>\n]*>?/)![0]
    cues.push({
      offset,
      rawOffset: rawAt(offset),
      verb,
      tag: written,
      status: "leaked",
    })
  }

  const kept = read(raw, intents, "keep")
  const emoji: EmojiCue[] = []
  for (const [i, { offset }] of kept.intents.entries()) {
    // Only one emoji ends at an offset, and the tags there come after it.
    const here = kept.intents.filter((other) => other.offset === offset)
    const written = tagsAt(offset).filter((cue) => cue.status === "accepted")
    if (
      kept.intents[i - 1]?.offset === offset ||
      here.length === written.length
    )
      continue
    const { segment, index } = graphemes.segment(text).containing(offset - 1)!
    let run = 1
    for (
      let next = offset;
      !tagsAt(next).length &&
      graphemes.segment(text).containing(next)?.segment === segment;
      next += segment.length
    )
      run++
    emoji.push({
      offset,
      rawOffset: rawAt(index),
      verb: "feel",
      emoji: segment,
      run,
      status: "accepted",
    })
  }

  const details = [...cues, ...emoji]
    .sort((a, b) => a.rawOffset - b.rawOffset)
    .map((cue) => {
      const { offset, rawOffset } = cue
      const left = text.slice(0, offset)
      const right = text.slice(
        cue.status === "leaked" ? offset + cue.tag.length : offset
      )
      const context = left + right
      const segment = words.segment(context).containing(offset)
      const cluster = graphemes.segment(context).containing(offset)
      const before = left.match(/\S+/gu)?.slice(-3).join(" ") ?? ""
      const after = right.match(/\S+/gu)?.slice(0, 3).join(" ") ?? ""
      return {
        ...cue,
        before,
        after,
        word: !!segment?.isWordLike && segment.index < offset,
        grapheme: !!cluster && cluster.index < offset,
        code: ranges.some(
          ([start, end]) => start <= rawOffset && rawOffset < end
        ),
      }
    })
  return {
    kept: text,
    stripped: read(raw, intents, "strip").text,
    accepted: kept.intents.map(({ intent }) => intent),
    cues: details,
    leaks: leaks.length,
    anyEmoji: raw.match(anyEmoji)?.length ?? 0,
    openings: [...raw.matchAll(tag)],
  }
}
