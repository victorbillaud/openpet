import { createIntentParser, type DroppedIntent } from "@openpet/agent-kit"
import type { Intent } from "@openpet/core"
import { creature } from "../../demos/creature.ts"

const tag = /<\/?(feel|look|do)(?=[\s/>]|$)/gi
const words = new Intl.Segmenter("en", { granularity: "word" })
const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" })

interface Cue {
  offset: number
  rawOffset: number
  tag: string
  verb: Intent["verb"]
  status: "accepted" | "leaked" | DroppedIntent["reason"]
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

export function inspectReply(raw: string) {
  const parser = createIntentParser(creature.intents)
  const cues: Cue[] = []
  const accepted: Intent[] = []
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
      accepted.push(intent)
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

  const ranges = codeRanges(raw)
  const leaks = [...text.matchAll(tag)]
  for (const match of leaks) {
    const offset = match.index
    const verb = match[1]!.toLowerCase() as Intent["verb"]
    const next = cues.find(
      (cue) => cue.offset > offset && cue.status !== "leaked"
    )
    const rawOffset = offset + (next ? next.rawOffset - next.offset : removed)
    const written = text.slice(offset).match(/^[^>\n]*>?/)![0]
    cues.push({ offset, rawOffset, verb, tag: written, status: "leaked" })
  }
  const details = cues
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
    text,
    accepted,
    cues: details,
    leaks: leaks.length,
    openings: [...raw.matchAll(tag)],
  }
}
