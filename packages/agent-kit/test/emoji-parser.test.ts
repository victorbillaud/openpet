import {
  emotions,
  type Emotion,
  type FeelLevel,
  type Intent,
  type Intents,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import { createIntentParser, type EmojiDisplay } from "../src/index.ts"

const intents: Intents = {
  feel: ["pleased", "curious", "calm"],
  look: ["user"],
  do: ["brighten"],
  emoji: {
    "😄": { emotion: "pleased", level: "clearly" },
    "🙂": { emotion: "pleased", level: "slightly" },
    "👍": { emotion: "calm", level: "clearly" },
    "❤️": { emotion: "calm", level: "strongly" },
    "👩‍💻": { emotion: "curious", level: "clearly" },
    "🇫🇷": { emotion: "curious", level: "slightly" },
    "1️⃣": { emotion: "curious", level: "strongly" },
    "😟": { emotion: "concerned", level: "clearly" },
  },
}

function run(
  chunks: readonly string[],
  emojiDisplay: EmojiDisplay | undefined,
  declared = intents
) {
  const parser = createIntentParser(declared, { emojiDisplay })
  const calls = [...chunks.map((chunk) => parser.push(chunk)), parser.end()]
  const late = parser.end()
  expect(late).toEqual({ text: "", intents: [], dropped: [] })
  return {
    text: calls.map((call) => call.text).join(""),
    intents: calls.flatMap((call) => call.intents),
    dropped: calls.flatMap((call) => call.dropped),
  }
}

/** Reads the input whole, at every split and one code unit at a time. */
function read(input: string, display?: EmojiDisplay, declared?: Intents) {
  const whole = run([input], display, declared)
  for (let split = 0; split <= input.length; split++)
    expect(
      run([input.slice(0, split), input.slice(split)], display, declared),
      `split at ${split}`
    ).toEqual(whole)
  expect(run(input.split(""), display, declared)).toEqual(whole)
  return whole
}

const feel = (emotion: Emotion, level: FeelLevel): Intent => ({
  verb: "feel",
  emotion,
  level,
})
const grin = feel("pleased", "clearly")
const smile = feel("pleased", "slightly")
const thumb = feel("calm", "clearly")
const heart = feel("calm", "strongly")
const coder = feel("curious", "clearly")
const look: Intent = { verb: "look", target: "user" }

/** One feel per anchor, in order. */
const at = (...anchors: readonly (readonly [number, Intent])[]) =>
  anchors.map(([offset, intent]) => ({ offset, intent }))

describe("a run of one emoji is one feel, at its first copy", () => {
  test.each([
    ["😄😄😄", at([2, grin]), "", at([0, grin])],
    ["😄 😄", at([2, grin], [5, grin]), " ", at([0, grin], [1, grin])],
    ["😄\n😄", at([2, grin], [5, grin]), "\n", at([0, grin], [1, grin])],
    ["😄a😄", at([2, grin], [5, grin]), "a", at([0, grin], [1, grin])],
    ["😄🙂", at([2, grin], [4, smile]), "", at([0, grin], [0, smile])],
    [
      "😄🙂😄",
      at([2, grin], [4, smile], [6, grin]),
      "",
      at([0, grin], [0, smile], [0, grin]),
    ],
    ["😄🚀😄", at([2, grin], [6, grin]), "🚀", at([0, grin], [2, grin])],
    ["❤️❤️", at([2, heart]), "", at([0, heart])],
  ])("%s", (input, kept, stripped, strippedAt) => {
    expect(read(input)).toEqual({ text: input, intents: kept, dropped: [] })
    expect(read(input, "strip")).toEqual({
      text: stripped,
      intents: strippedAt,
      dropped: [],
    })
  })

  test("a tag ends it, even a dropped one", () => {
    expect(read("😄<look user/>😄")).toEqual({
      text: "😄😄",
      intents: at([2, grin], [2, look], [4, grin]),
      dropped: [],
    })
    expect(read("😄<look user/>😄", "strip")).toEqual({
      text: "",
      intents: at([0, grin], [0, look], [0, grin]),
      dropped: [],
    })
    expect(read("😄<feel pleased clearly/>").intents).toEqual(
      at([2, grin], [2, grin])
    )
    expect(read("<feel pleased clearly/>😄").intents).toEqual(
      at([0, grin], [2, grin])
    )
    expect(read("😄<look sky/>😄")).toEqual({
      text: "😄😄",
      intents: at([2, grin], [4, grin]),
      dropped: [{ offset: 2, tag: "<look sky/>", reason: "undeclared" }],
    })
  })
})

describe("offsets count the text finally shown", () => {
  test("kept", () => {
    expect(read("A😄😄<look user/>B", "keep")).toEqual({
      text: "A😄😄B",
      intents: at([3, grin], [5, look]),
      dropped: [],
    })
  })

  test("stripped", () => {
    expect(read("A😄😄<look user/>B", "strip")).toEqual({
      text: "AB",
      intents: at([1, grin], [1, look]),
      dropped: [],
    })
  })

  test("a drop before an intent loses neither", () => {
    expect(read("a<look sky/>b<look user/>c")).toEqual({
      text: "abc",
      intents: at([2, look]),
      dropped: [{ offset: 1, tag: "<look sky/>", reason: "undeclared" }],
    })
  })

  test("drops move with the text", () => {
    const input = "a 😄 b<do wave/> 👍<look/>c"
    const drops = (first: number, second: number) => [
      { offset: first, tag: "<do wave/>", reason: "undeclared" },
      { offset: second, tag: "<look/>", reason: "malformed" },
    ]
    expect(read(input)).toEqual({
      text: "a 😄 b 👍c",
      intents: at([4, grin], [9, thumb]),
      dropped: drops(6, 9),
    })
    expect(read(input, "strip")).toEqual({
      text: "a b c",
      intents: at([2, grin], [4, thumb]),
      dropped: drops(3, 4),
    })
  })
})

describe("a match is one whole grapheme", () => {
  test.each([
    ["a variation selector", "🙂\ufe0f"],
    ["a text selector", "🙂\ufe0e"],
    ["a missing variation selector", "❤"],
    ["a skin tone", "👍🏽"],
    ["a combining mark", "😄\u0301"],
    ["a spacing mark", "😄\u0903"],
    ["a mark new in Unicode 18.0", "😄\u{1d127}"],
    ["a prepended mark", "\u0600😄"],
    ["a joined emoji at the start", "👩\u200d👩\u200d👧"],
    ["a joined emoji at the end", "👩\u200d😄"],
    ["a longer joined emoji", "👩‍💻\u200d😄"],
    ["another joined emoji", "👩‍🚀"],
    ["an open joiner", "😄\u200d"],
    ["flags off by one letter", "🇪🇫🇷🇪"],
    ["a digit", "1"],
    ["half an emoji", "\ud83d"],
    ["the other half", "\ude04"],
    ["halves the wrong way round", "\ude04\ud83d"],
  ])("%s is text", (_, input) => {
    for (const text of [input, `a${input}b`])
      for (const display of ["keep", "strip"] as const)
        expect(read(text, display)).toEqual({ text, intents: [], dropped: [] })
  })

  test.each([
    ["after a joiner that joins nothing", "a\u200d😄", 4],
    ["after a joiner with a mark behind it", "👧\u200d\u0301\u200d😄", 7],
    ["after a spacing mark and a joiner", "👧\u0903\u200d😄", 6],
    ["after two joiners", "👧\u200d\u200d😄", 6],
    ["after two flags", "🇪🇸🇫🇷", 8],
    ["after a flag and a letter", "🇪🇸🇪a😄", 9],
    ["before another skin", "👍👍🏽", 2],
    ["a whole joined emoji", "👩‍💻", 5],
    ["a keycap", "1️⃣", 3],
  ])("%s it matches", (_, input, offset) => {
    const { text, intents } = read(input)
    expect(text).toBe(input)
    expect(intents.map((anchored) => anchored.offset)).toEqual([offset])
  })

  test("a tag inside a grapheme doesn't part it, since the text shows it whole", () => {
    expect(read("👍<look user/>🏽")).toEqual({
      text: "👍🏽",
      intents: at([2, look]),
      dropped: [],
    })
    const split = "👩<look user/>\u200d💻!"
    expect(read(split)).toEqual({
      text: "👩‍💻!",
      intents: at([2, look], [5, coder]),
      dropped: [],
    })
    expect(read(split, "strip")).toEqual({
      text: "!",
      intents: at([0, look], [0, coder]),
      dropped: [],
    })
    expect(read("\ud83d<look user/>\ude04", "strip")).toEqual({
      text: "",
      intents: at([0, look], [0, grin]),
      dropped: [],
    })
  })

  // A mismatch after a Node upgrade means the pinned Unicode data is older.
  test("agrees with the host's segmenter next to every assigned character", () => {
    const grinOnly: Intents = {
      feel: ["pleased"],
      emoji: { "😄": { emotion: "pleased", level: "clearly" } },
    }
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" })
    const characters: string[] = []
    for (let code = 0x80; code <= 0x10ffff; code++) {
      const character = String.fromCodePoint(code)
      if (
        character !== "😄" &&
        !/[\p{Cn}\p{Co}\p{Cs}\p{Ideographic}]/u.test(character)
      )
        characters.push(character)
    }
    for (const place of [
      (character: string) => `😄${character}`,
      (character: string) => `${character}😄`,
      (character: string) => `${character}\u200d😄`,
    ]) {
      const wanted: number[] = []
      let input = ""
      for (const character of characters) {
        const text = place(character)
        for (const { segment, index } of segmenter.segment(text))
          if (segment === "😄") wanted.push(input.length + index + 2)
        input += text + "\n"
      }
      const found = createIntentParser(grinOnly).push(input).intents
      expect(found.map(({ offset }) => offset)).toEqual(wanted)
    }
  })
})

describe("text waits only while it could still be a mapped emoji", () => {
  test("until the next character or the end", () => {
    const parser = createIntentParser(intents)
    expect(parser.push("Hi \ud83d").text).toBe("Hi ")
    expect(parser.push("\ude04")).toEqual({
      text: "",
      intents: [],
      dropped: [],
    })
    expect(parser.push("!")).toEqual({
      text: "😄!",
      intents: at([5, grin]),
      dropped: [],
    })
    expect(parser.push("👩").text).toBe("")
    expect(parser.push("\u200d").text).toBe("")
    expect(parser.push("🚀").text).toBe("👩‍🚀")
    expect(parser.push("🚀").text).toBe("🚀")
    parser.push("😄")
    expect(parser.end()).toEqual({
      text: "😄",
      intents: at([15, grin]),
      dropped: [],
    })
  })

  test("a tag after it waits with it", () => {
    const parser = createIntentParser(intents)
    expect(parser.push("😄<look user/>").intents).toEqual([])
    expect(parser.push(".").intents).toEqual(at([2, grin], [2, look]))
  })
})

describe("strip skips one space where two would meet", () => {
  test.each([
    ["Done 😄 now", "Done now", 5],
    ["Done 😄  now", "Done  now", 5],
    ["Done 😄😄 now", "Done now", 5],
    ["Done😄 now", "Done now", 4],
    ["Done 😄now", "Done now", 5],
    ["Done 😄, now", "Done , now", 5],
    ["Done 😄", "Done ", 5],
    ["😄 Done", " Done", 0],
    ["Done\n😄 now", "Done\n now", 5],
    ["Done 😄\nnow", "Done \nnow", 5],
    ["Done 😄\tnow", "Done \tnow", 5],
    ["Done\t😄 now", "Done\t now", 5],
    ["Done\u00a0😄 now", "Done\u00a0 now", 5],
    ["Done 😄\u00a0now", "Done \u00a0now", 5],
  ])("%j", (input, text, offset) => {
    expect(read(input, "strip")).toEqual({
      text,
      intents: at([offset, grin]),
      dropped: [],
    })
    expect(read(input).text).toBe(input)
  })

  test("across tags and further emoji", () => {
    expect(read("a 😄<look user/> b", "strip")).toEqual({
      text: "a b",
      intents: at([2, grin], [2, look]),
      dropped: [],
    })
    expect(read("a 😄 <look user/>b", "strip")).toEqual({
      text: "a b",
      intents: at([2, grin], [2, look]),
      dropped: [],
    })
    expect(read("a 😄 👍 b", "strip")).toEqual({
      text: "a b",
      intents: at([2, grin], [2, thumb]),
      dropped: [],
    })
  })
})

describe("an emoji in code is text", () => {
  const fires: readonly (readonly [string, string])[] = [
    ["after a code span", "`a` 😄"],
    ["after a longer span with a backtick in it", "`` a ` b `` 😄"],
    ["after an escaped backtick", "\\`a 😄"],
    ["after a span that ends in a backslash", "`a\\` 😄"],
    ["in the paragraph after an open span", "`a\n\n😄"],
    ["in the item after an open span", "- `a\n- 😄"],
    ["after a heading with an open span", "# `a\n😄"],
    ["in a heading that cuts an open span", "`a\n# 😄"],
    ["below an underlined heading", "`a\n---\n😄"],
    ["after a fence", "```js\na\n```\n😄"],
    [
      "after a fence with spaces and a carriage return",
      "~~~\r\na\r\n~~~  \r\n😄",
    ],
    ["after a fence longer than its opener", "```\na\n`````\n😄"],
    ["after a span of three backticks", "```a``` 😄"],
    ["after a list that held an open fence", "- ```\n  a\n\n😄"],
    ["after a quote that held an open fence", "> ```\n> a\n\n😄"],
    ["in an indented line that goes on a paragraph", "a\n    😄"],
    [
      "in a list whose fence ends at a wide space",
      "- ```\n  a\n\u3000\u3000😄",
    ],
    ["in a nested list", "- a\n\n    - 😄"],
    ["in a list item's second paragraph", "10. a\n\n    😄"],
    ["three spaces in", "   😄"],
    ["after indented code", "    a\n😄"],
    ["in an item whose quote held an empty item", "- > -\n\n    😄"],
  ]
  test.each(fires)("but it fires %s", (_, input) => {
    expect(read(input)).toEqual({
      text: input,
      intents: at([input.length, grin]),
      dropped: [],
    })
    expect(read(input, "strip").text).toBe(input.slice(0, -2))
  })

  const code: readonly (readonly [string, string])[] = [
    ["a code span", "a `😄` b"],
    ["a longer span with a backtick in it", "`` ` 😄 `` b"],
    ["a span over two lines", "`a\n😄` b"],
    ["a span whose text ends in a backslash", "`a \\😄` b"],
    ["an open span", "it`s done 😄"],
    ["an open span on the next line", "`a\n😄"],
    ["an open span after other lengths", "`a `` 😄"],
    ["a fence", "```js\n😄\n```"],
    ["a fence's info", "~~~ 😄\na\n~~~"],
    ["a backtick fence's info", "``` 😄\na\n```"],
    ["a fence that cuts a paragraph", "a\n```\n😄\n```"],
    ["a fence that cuts an open span", "a\n    ```\n``` 😄\n```"],
    ["an open fence", "```\na\n\n😄"],
    ["a fence with a shorter one in it", "````\n```\n😄\n````"],
    ["a fence with tildes in it", "```\n~~~\n😄\n```"],
    ["a fence with its marker in the text", "```\n``` a\n😄\n```"],
    ["a fence with its marker far in", "```\n    ```\n😄\n```"],
    ["a fence in a list", "1. a\n   ```\n   😄\n   ```"],
    ["a fence in a quote", "> ```\n> 😄\n> ```"],
    ["indented code", "    😄"],
    ["code a tab in", "a\n\n\t😄"],
    ["indented code after a heading", "# a\n    😄"],
    ["indented code in a list", "- a\n\n      😄"],
    ["indented code that starts an item", "-     😄"],
    ["indented code in a quote", ">     😄"],
    ["indented code after an empty item and a blank line", "10)\n\n    😄"],
  ]
  test.each(code)("in %s", (_, input) => {
    for (const display of ["keep", "strip"] as const)
      expect(read(input, display)).toEqual({
        text: input,
        intents: [],
        dropped: [],
      })
  })

  test("but an indented line goes on a paragraph of one emoji", () => {
    expect(read("😄\n    😄").intents).toEqual(at([2, grin], [9, grin]))
  })

  test("and ends a run", () => {
    expect(read("😄`😄`😄").intents).toEqual(at([2, grin], [8, grin]))
  })

  test("while tags there are read as before", () => {
    expect(read("`😄<look user/>` <look user/>", "strip")).toEqual({
      text: "`😄` ",
      intents: at([3, look], [5, look]),
      dropped: [],
    })
  })

  test("by the text the tags leave", () => {
    const fenced = "<look user/>```\n😄\n```"
    expect(read(fenced).intents).toEqual(at([0, look]))
  })
})

describe("an emoji that gives no feel", () => {
  test("in a tag belongs to that tag", () => {
    for (const [tag, reason] of [
      ["<feel 😄 clearly/>", "undeclared"],
      ["<feel 😄", "unclosed"],
      ["<look 😄 user/>", "malformed"],
    ] as const)
      expect(read(`a${tag}`)).toEqual({
        text: "a",
        intents: [],
        dropped: [{ offset: 1, tag, reason }],
      })
  })

  test("whose emotion isn't declared stays in the text with no drop", () => {
    for (const display of ["keep", "strip"] as const)
      expect(read("a 😟 b 🚀 c", display)).toEqual({
        text: "a 😟 b 🚀 c",
        intents: [],
        dropped: [],
      })
  })

  test("without a map, or with none active, the parser reads tags only", () => {
    const input = "a 😄 \ud83d<feel calm clearly/>` 😃 <do wave/>\n    b<"
    const tagsOnly = { ...intents, emoji: undefined }
    const parser = createIntentParser(tagsOnly)
    const parts = [parser.push(input), parser.end()]
    expect(parts).toEqual([
      {
        text: "a 😄 \ud83d` 😃 \n    b",
        intents: at([6, thumb]),
        dropped: [{ offset: 11, tag: "<do wave/>", reason: "undeclared" }],
      },
      { text: "<", intents: [], dropped: [] },
    ])
    for (const [emoji, declared] of [
      [{}, tagsOnly.feel],
      [intents.emoji, ["hesitant"]],
      ["default", undefined],
    ] as const)
      for (const emojiDisplay of ["keep", "strip"] as const) {
        const silent = createIntentParser(
          { ...tagsOnly, feel: declared, emoji },
          { emojiDisplay }
        )
        expect(silent.push("a 😄 \ud83d").text).toBe("a 😄 \ud83d")
      }
  })
})

test("a custom map replaces the default one", () => {
  const feel = Object.keys(emotions) as Emotion[]
  const input = "😃 😞 😌"
  expect(read(input, "keep", { feel, emoji: "default" }).intents).toHaveLength(
    3
  )
  const own: Intents = {
    feel,
    emoji: { "🙂": { emotion: "calm", level: "slightly" } },
  }
  expect(read(input, "keep", own).intents).toEqual([])
})
