import type { Intent, Intents } from "@openpet/core"
import { describe, expect, test } from "vitest"
import {
  createIntentParser,
  type AnchoredIntent,
  type DroppedIntent,
} from "../src/index.ts"

const declared: Intents = {
  feel: ["curious", "pleased", "calm"],
  look: ["user", "work"],
  do: ["brighten"],
}

type Part =
  | string
  | { readonly tag: string; readonly gives: Intent | DroppedIntent["reason"] }

function feel(
  emotion: "curious" | "pleased" | "calm",
  level: "slightly" | "clearly" | "strongly"
): Intent {
  return { verb: "feel", emotion, level }
}

const look = (target: "user" | "work"): Intent => ({ verb: "look", target })

const doing = (clip: string): Intent => ({ verb: "do", clip })

function expectFrom(parts: readonly Part[]) {
  let stripped = ""
  const intents: AnchoredIntent[] = []
  const dropped: DroppedIntent[] = []
  for (const part of parts) {
    if (typeof part === "string") stripped += part
    else if (typeof part.gives === "string")
      dropped.push({
        offset: stripped.length,
        tag: part.tag,
        reason: part.gives,
      })
    else intents.push({ offset: stripped.length, intent: part.gives })
  }
  const input = parts.map((p) => (typeof p === "string" ? p : p.tag)).join("")
  return { input, stripped, intents, dropped }
}

function run(chunks: readonly string[], intents: Intents | undefined) {
  const parser = createIntentParser(intents)
  const calls = [...chunks.map((chunk) => parser.push(chunk)), parser.end()]
  return {
    releases: calls.map((call) => call.text),
    stripped: calls.map((call) => call.text).join(""),
    intents: calls.flatMap((call) => call.intents),
    dropped: calls.flatMap((call) => call.dropped),
  }
}

const sample = expectFrom([
  "Let me look 👀 ",
  { tag: "<feel curious clearly/>", gives: feel("curious", "clearly") },
  "at this café ",
  { tag: "<feel joyful clearly />", gives: "undeclared" },
  "字幕",
  { tag: "<feel calm wildly>", gives: "unknown level" },
  { tag: '<feel emotion="pleased" level="slightly"/>', gives: "malformed" },
  " Array<T>, a < b, <feeling> and <document>. ",
  { tag: '<look at="user"/>', gives: "malformed" },
  "🎉",
  { tag: "<look user/>", gives: look("user") },
  "then ",
  { tag: "<look away />", gives: "undeclared" },
  { tag: "<look  work >", gives: look("work") },
  { tag: "<look sky/>", gives: "undeclared" },
  { tag: "<do wave/>", gives: "undeclared" },
  "and ",
  { tag: "<do brighten/>", gives: doing("brighten") },
  { tag: "</feel>", gives: "malformed" },
  "Done",
  { tag: "<feel  pleased   strongly  >", gives: feel("pleased", "strongly") },
  "!",
])

describe("a stream split anywhere", () => {
  test("in one chunk, every tag is stripped, read and anchored", () => {
    const result = run([sample.input], declared)
    expect(result.stripped).toBe(sample.stripped)
    expect(result.intents).toEqual(sample.intents)
    expect(result.dropped).toEqual(sample.dropped)
  })

  test("in two chunks at every split point, gives the same result and never leaks a tag", () => {
    for (let split = 0; split <= sample.input.length; split++) {
      const result = run(
        [sample.input.slice(0, split), sample.input.slice(split)],
        declared
      )
      expect(result.stripped, `split at ${split}`).toBe(sample.stripped)
      expect(result.intents, `split at ${split}`).toEqual(sample.intents)
      expect(result.dropped, `split at ${split}`).toEqual(sample.dropped)
      let shown = ""
      for (const release of result.releases) {
        shown += release
        expect(sample.stripped.startsWith(shown), `split at ${split}`).toBe(
          true
        )
      }
    }
  })

  test("one code unit at a time, gives the same result", () => {
    const result = run(
      [...sample.input].flatMap((c) => c.split("")),
      declared
    )
    expect(result.stripped).toBe(sample.stripped)
    expect(result.intents).toEqual(sample.intents)
    expect(result.dropped).toEqual(sample.dropped)
  })
})

describe("a tag that gives no intent is dropped with its reason", () => {
  const cases: readonly {
    name: string
    parts: readonly Part[]
    intents?: Intents
  }[] = [
    {
      name: "an emotion the creature doesn't declare",
      parts: ["a ", { tag: "<feel puzzled clearly/>", gives: "undeclared" }],
    },
    {
      name: "a word outside the vocabulary",
      parts: ["a ", { tag: "<feel joy clearly/>", gives: "undeclared" }],
    },
    {
      name: "an unknown level",
      parts: ["a ", { tag: "<feel calm very/>", gives: "unknown level" }, "b"],
    },
    {
      name: "both wrong",
      parts: [{ tag: "<feel joy very/>", gives: "undeclared" }],
    },
    {
      name: "one word",
      parts: ["a", { tag: "<feel calm/>", gives: "malformed" }],
    },
    {
      name: "three words",
      parts: [{ tag: "<feel calm clearly now>", gives: "malformed" }],
    },
    { name: "no words", parts: [{ tag: "<feel>", gives: "malformed" }] },
    {
      name: "a closing feel tag",
      parts: [{ tag: "</feel calm clearly>", gives: "malformed" }],
    },
    {
      name: "a tag left open at the end of the stream",
      parts: ["a ", { tag: "<feel curious", gives: "unclosed" }],
    },
    {
      name: "a bare tag name at the end of the stream",
      parts: ["a ", { tag: "<feel", gives: "unclosed" }],
    },
    {
      name: "a tag cut by a newline, which stays as text",
      parts: ["a ", { tag: "<feel curious", gives: "unclosed" }, "\nclearly>"],
    },
    {
      name: "a look with no target",
      parts: ["a", { tag: "<look/>", gives: "malformed" }, "b"],
    },
    {
      name: "a look with two targets",
      parts: ["a", { tag: "<look user work/>", gives: "malformed" }],
    },
    {
      name: "a look with an attribute",
      parts: ["a", { tag: "<look target=user/>", gives: "malformed" }],
    },
    {
      name: "a closing look",
      parts: ["a", { tag: "</look>", gives: "malformed" }, "b"],
    },
    {
      name: "a look at a target the creature doesn't declare",
      parts: ["a", { tag: "<look away/>", gives: "undeclared" }],
    },
    {
      name: "any look tag when the creature declares no targets",
      parts: ["a", { tag: "<look user/>", gives: "undeclared" }],
      intents: { feel: ["curious"] },
    },
    {
      name: "a do with no clip",
      parts: ["a", { tag: "<do/>", gives: "malformed" }, "b"],
    },
    {
      name: "a do with two clips",
      parts: ["a", { tag: "<do brighten wave/>", gives: "malformed" }],
    },
    {
      name: "a do with an attribute",
      parts: ["a", { tag: '<do clip="brighten"/>', gives: "malformed" }],
    },
    { name: "a closing do", parts: [{ tag: "</do>", gives: "malformed" }] },
    {
      name: "a do of a clip the creature doesn't declare",
      parts: ["a", { tag: "<do wave/>", gives: "undeclared" }],
    },
    {
      name: "any do tag when the creature declares no clip for do",
      parts: ["a", { tag: "<do brighten/>", gives: "undeclared" }],
      intents: { feel: ["curious"], look: ["user"] },
    },
    {
      name: "an unclosed do",
      parts: ["a ", { tag: "<do brighten", gives: "unclosed" }],
    },
    {
      name: "an unclosed look",
      parts: ["a", { tag: "<look at user", gives: "unclosed" }],
    },
    {
      name: "any feel tag when the creature declares no emotions",
      parts: ["a", { tag: "<feel curious clearly/>", gives: "undeclared" }],
      intents: {},
    },
    {
      name: "any feel tag when the creature declares an empty list",
      parts: ["a", { tag: "<feel curious clearly/>", gives: "undeclared" }],
      intents: { feel: [] },
    },
  ]
  for (const { name, parts, intents } of cases) {
    test(name, () => {
      const expected = expectFrom(parts)
      const result = run([expected.input], intents ?? declared)
      expect(result.stripped).toBe(expected.stripped)
      expect(result.intents).toEqual([])
      expect(result.dropped).toEqual(expected.dropped)
    })
  }

  test.each([undefined, {}, { feel: [] }])(
    "any feel tag when the creature declares nothing: %o",
    (nothing) => {
      const result = run(["a<feel curious clearly/>"], nothing)
      expect(result.stripped).toBe("a")
      expect(result.dropped).toEqual([
        { offset: 1, tag: "<feel curious clearly/>", reason: "undeclared" },
      ])
    }
  )
})

describe("the 64 code unit cap", () => {
  test("a tag of 64 code units is read", () => {
    const tag = "<feel curious clearly" + " ".repeat(42) + ">"
    expect(tag).toHaveLength(64)
    const result = run(["a" + tag + "b"], declared)
    expect(result.stripped).toBe("ab")
    expect(result.intents).toEqual([
      { offset: 1, intent: feel("curious", "clearly") },
    ])
  })

  test("64 code units with no > are dropped as unclosed, and what follows is text", () => {
    const held = "<feel curious clearly" + " ".repeat(43)
    expect(held).toHaveLength(64)
    const result = run(["a" + held + "> b"], declared)
    expect(result.stripped).toBe("a> b")
    expect(result.intents).toEqual([])
    expect(result.dropped).toEqual([
      { offset: 1, tag: held, reason: "unclosed" },
    ])
  })
})

describe("offsets count UTF-16 code units of the stripped text", () => {
  const neighbours = ["emoji 👩‍💻", "combining é", "CJK 字幕", "astral 𝒳"]
  for (const before of neighbours) {
    test(before, () => {
      const result = run(
        [`${before}<feel calm slightly/>${before}<feel joy clearly/>!`],
        declared
      )
      expect(result.stripped).toBe(`${before}${before}!`)
      const [intent] = result.intents
      const [dropped] = result.dropped
      expect(result.stripped.slice(0, intent?.offset)).toBe(before)
      expect(result.stripped.slice(0, dropped?.offset)).toBe(before + before)
    })
  }
})

describe("the stream ends normally, with an error or cut off by the user, all through end()", () => {
  test("mid-text: nothing is left to release", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("Hello wor").text).toBe("Hello wor")
    expect(parser.end()).toEqual({ text: "", intents: [], dropped: [] })
  })

  test("mid-prefix: the held prefix is released as text", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("Hello <fe").text).toBe("Hello ")
    expect(parser.end()).toEqual({ text: "<fe", intents: [], dropped: [] })
  })

  test("mid-prefix on a lone <: it is released as text", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("a <").text).toBe("a ")
    expect(parser.end().text).toBe("<")
  })

  test("mid-tag: the held tag is dropped as unclosed", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("Hello <feel curi").text).toBe("Hello ")
    expect(parser.end()).toEqual({
      text: "",
      intents: [],
      dropped: [{ offset: 6, tag: "<feel curi", reason: "unclosed" }],
    })
  })

  test("pushing after the end releases nothing", () => {
    const parser = createIntentParser(declared)
    parser.push("<fe")
    parser.end()
    for (const chunk of ["el", "more<do brighten/><look sky/>", "<feel"]) {
      expect(parser.push(chunk)).toEqual({ text: "", intents: [], dropped: [] })
    }
    expect(parser.end()).toEqual({ text: "", intents: [], dropped: [] })
  })

  test("a second < starts a tag and leaves the first in the text", () => {
    for (const part of [
      { tag: "<feel curious clearly/>", gives: feel("curious", "clearly") },
      { tag: "<feel", gives: "unclosed" },
    ] as const) {
      const { input, stripped, intents, dropped } = expectFrom(["<", part])
      for (let split = 0; split <= input.length; split++) {
        const result = run(
          [input.slice(0, split), input.slice(split)],
          declared
        )
        expect(result).toMatchObject({ stripped, intents, dropped })
      }
    }
  })

  test("ending twice releases nothing more", () => {
    const parser = createIntentParser(declared)
    parser.push("a <fe")
    parser.end()
    expect(parser.end()).toEqual({ text: "", intents: [], dropped: [] })
  })
})

describe("held text is released as soon as it can't be a tag", () => {
  test("a <f, then o", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("a <f").text).toBe("a ")
    expect(parser.push("o").text).toBe("<fo")
  })

  test("a <, then a space", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("a <").text).toBe("a ")
    expect(parser.push(" b").text).toBe("< b")
  })

  test("text that can't be a tag is released in the same call", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("a < b, Array<T>, <feeling>, <document>").text).toBe(
      "a < b, Array<T>, <feeling>, <document>"
    )
  })

  test("a closing prefix is held until it can't be a tag", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("</").text).toBe("")
    expect(parser.push("d").text).toBe("")
    expect(parser.push("o").text).toBe("")
    expect(parser.push("g").text).toBe("</dog")
  })

  test("a full tag name is held until the next character", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("<feel").text).toBe("")
    expect(parser.push("s").text).toBe("<feels")
  })

  test("upper case is text", () => {
    const parser = createIntentParser(declared)
    expect(parser.push("<Feel calm clearly/>").text).toBe(
      "<Feel calm clearly/>"
    )
  })
})
