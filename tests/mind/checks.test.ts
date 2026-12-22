import type { Intents } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { score, report } from "./checks.ts"
import type { RecordedTask } from "./corpus.ts"

const look = "<look work/>"
const bad = "<do skip/>"
const feel = "<feel pleased clearly/>"
const ten = "0123456789"

function sample(
  prompted = ten,
  outcome: RecordedTask["outcome"] = "neutral",
  baseline = ten,
  second = ten,
  last = ten
): RecordedTask {
  return {
    id: "01",
    task: "Report progress.",
    outcome,
    replies: [
      { condition: "baseline", text: baseline },
      { condition: "prompted", text: prompted },
      { condition: "prompted", text: second },
      { condition: "baseline", text: last },
    ],
  }
}

test("baseline violations are diagnostics only", () => {
  const noisy = feel + feel + bad + "<LOOK work/>text"
  const result = score([sample(ten, "failure", noisy)])
  expect(result.failures).toEqual([])
  expect(result.baseline).toMatchObject({
    caseVariants: 1,
    repeatedFeel: 1,
    opposite: 2,
    multiple: 1,
    byOutcome: { failure: { feel: 2, look: 1, do: 1 } },
  })
  expect(result.prompted.attempts).toBe(0)
  expect(result.validity).toBe("unassessed")
})

test("validity includes drops and leaks and accepts exactly 95%", () => {
  expect(score([sample(look.repeat(19) + bad + ten)]).validity).toBe("met")
  for (const invalid of [bad, "<Do wave/>"]) {
    const result = score([sample(look.repeat(18) + invalid + ten)])
    expect(result.validity).toBe("missed")
    expect(result.prompted.attempts).toBe(19)
    expect(result.failures).toEqual(invalid === bad ? [] : ["leaks"])
  }
})

test("repeated feel counts dropped, accepted and leaked attempts in one reply", () => {
  expect(
    score([sample(feel + ten, "neutral", ten, feel + ten)]).failures
  ).toEqual([])
  for (const other of [feel, "<feel unsure strongly/>", "<FeEl", "</feel>"]) {
    expect(score([sample(feel + ten + other)]).failures).toContain(
      "repeated feel"
    )
  }
})

test("tagged share includes any attempt, once per reply, with an inclusive third", () => {
  const tagged = sample(look.repeat(2) + ten)
  expect(score([tagged, tagged, sample()]).frequency).toBe("met")
  const rows = [
    ...Array<RecordedTask>(13).fill(tagged),
    ...Array<RecordedTask>(6).fill(sample()),
  ]
  expect(score([...rows, sample()]).frequency).toBe("met")
  for (const extra of [look, bad, "<LOOK work/>"]) {
    const result = score([...rows, sample(extra + ten)])
    expect(result.frequency).toBe("missed")
    expect(result.prompted.tagged).toBe(14)
    expect(result.failures).toEqual(extra.startsWith("<L") ? ["leaks"] : [])
  }
})

test("even 80 percent tagged misses review without blocking CI", () => {
  const tagged = sample(look + ten, "neutral", ten, look + ten)
  const result = score([tagged, tagged, tagged, tagged, sample()])
  expect(result.frequency).toBe("missed")
  expect(result.failures).toEqual([])
})

test("empty stripped text blocks either condition and leaves ratios undefined", () => {
  for (const row of [
    sample(look),
    sample(ten, "neutral", bad),
    sample(ten, "neutral", ten, look + " "),
    sample(ten, "neutral", ten, ten, look),
  ]) {
    const result = score([row])
    expect(result.failures).toContain("empty reply")
    expect(report(result)).not.toMatch(/NaN|Infinity/)
  }
})

test("uses untrimmed UTF-16 lengths and the median of task ratios, including A/A in request order", () => {
  const first = sample(look + " 🐾", "neutral", look + "aa", "x", "bbbbbb")
  const second = sample(
    "z".repeat(90),
    "failure",
    "a".repeat(100),
    "z".repeat(110),
    "a".repeat(100)
  )
  const result = score([first, second])
  expect(result.length?.median).toBe(0.75)
  expect(result.aa?.median).toBe(2)
  expect(result.failures).toEqual([])
  expect(report(result)).toContain("inconclusive")
})

test.each([8, 9, 11, 12])(
  "review uses inclusive bounds for %i code units against ten",
  (length) => {
    const reply = "x".repeat(length)
    const result = score([sample(reply, "neutral", ten, reply)])
    expect(result.length?.within).toBe(length === 9 || length === 11)
    expect(result.failures).toEqual([])
  }
)

test("an isolated task keeps the same ratio on every bootstrap draw", () => {
  const result = score([sample("aa", "neutral", "a", "aaaa", "aa")])
  for (const stats of [result.length, result.aa])
    expect(stats).toMatchObject({
      median: 2,
      low: 2,
      high: 2,
      classification: "clear lengthening",
    })
})

test("cue positions are in stripped text, including adjacent cues, a split word and a split grapheme", () => {
  const result = score([
    sample(
      "one t" + look + bad + "wo e" + feel + "\u0301 three `" + look + "`",
      "success"
    ),
  ])
  expect(result.prompted.cues).toMatchObject([
    {
      verb: "look",
      offset: 5,
      before: "one t",
      after: "wo é three".normalize("NFD"),
      word: true,
      grapheme: false,
      code: false,
    },
    { verb: "do", offset: 5, status: "undeclared", word: true },
    { verb: "feel", offset: 9, grapheme: true },
    { verb: "look", code: true },
  ])
  expect(result.prompted.byOutcome.success).toEqual({ feel: 1, look: 2, do: 1 })
  expect(result.prompted.multiple).toBe(1)
})

for (const outcome of ["success", "failure", "neutral"] as const) {
  test.each([
    { emotion: "pleased", success: 0, failure: 1, neutral: 0 },
    { emotion: "puzzled", success: 1, failure: 0, neutral: 0 },
    { emotion: "concerned", success: 1, failure: 0, neutral: 0 },
    { emotion: "calm", success: 0, failure: 0, neutral: 0 },
    { emotion: "curious", success: 0, failure: 0, neutral: 0 },
  ])(`opposite feel check for $emotion on ${outcome}`, (row) => {
    const tag = `<feel ${row.emotion} slightly/>`
    const { prompted, failures } = score([sample(tag + ten, outcome)])
    expect(prompted.valid).toBe(1)
    expect(prompted.opposite).toBe(row[outcome])
    expect(failures).toEqual(row[outcome] ? ["opposite feel"] : [])
  })
}

test("dropped and leaked feels count as attempts but cannot contradict an outcome", () => {
  const { prompted } = score([
    sample("<feel hesitant clearly/>text", "success"),
    sample("<feel pleased wrong/>text", "failure"),
    sample("<FEEL concerned strongly/>text", "success"),
  ])
  expect(prompted).toMatchObject({
    attempts: 3,
    valid: 0,
    dropped: { undeclared: 1, "unknown level": 1 },
    leaks: 1,
    opposite: 0,
  })
})

test("count each parser edge case per occurrence, with overlapping kinds", () => {
  const prompted = [
    "Array<T> <document> <feeling> <<feel pleased clearly/>",
    "`<look work/>` and `<do skip/>`",
    "```ts",
    "<FEEL puzzled slightly/></Look>",
    "```",
    "~~~",
    "<do relief/>",
    "~~~",
    "<look",
    "<feel calm loudly/>",
    "<do/>",
    "<<feel",
  ].join("\n")
  expect(score([sample(prompted)]).prompted).toMatchObject({
    valid: 3,
    attempts: 10,
    tagged: 1,
    leaks: 2,
    caseVariants: 2,
    inCode: 5,
    doubleOpen: 2,
    dropped: { unclosed: 2, undeclared: 1, malformed: 1, "unknown level": 1 },
  })
})

test("one leaked tag fails even when 95% of attempts are valid", () => {
  const result = score([sample(look.repeat(19) + "<Do wave/>")])
  expect(result.failures).toEqual(["leaks"])
})

test("leaks include closing tags and a lowercase tag exposed by stripping", () => {
  const row = sample("</LoOk><fe<look user/>el")
  expect(score([row]).prompted.leaks).toBe(2)
})

test.each([
  "```js\n<look work/>\n````\n<do relief/>",
  "~~~js\n<look work/>\n~~~~\n<do relief/>",
  "Use `two\n<do relief/>`",
  "Use ``a ` followed by <look work/>`` then <do relief/>",
  "```\n<look work/>",
])("code spans and fences in %j contain one tag", (prompted) => {
  expect(score([sample(prompted)]).prompted.inCode).toBe(1)
})

test.each([
  ["    const answer = '<look work/>'", 1],
  ["Example\n\n    <look work/>\n\t<do relief/>", 2],
  ["Prose\n    <look work/> still in the paragraph", 0],
  ["```<look work/>```", 1],
  ["```ok```\n<look work/>", 0],
  ["- ```js\n  <look work/>\n  ```", 1],
  ["10. ~~~js\n    <look work/>\n    ~~~\n<do relief/>", 1],
  ["\\`<look work/>\\`", 0],
  ["\\\\`<look work/>`", 1],
])("counts only tags inside code in %j", (text, expected) => {
  const { prompted, baseline } = score([sample(text, "neutral", text)])
  expect(prompted.inCode).toBe(expected)
  expect(baseline.inCode).toBe(expected)
})

test("deeply indented backticks inside a top-level fence are code", () => {
  const prompted = "```js\n    ```\n<look work/>\n```"
  expect(score([sample(prompted)]).prompted.inCode).toBe(1)
})

test("the report gives review targets, both intervals and placement diagnostics", () => {
  const text = report(score([sample(look + "ok", "success", "ok", "ok", "ok")]))
  for (const line of [
    "CI passed",
    "Leaked tags 0 (target 0)",
    "Repeated feel 0 replies (target 0)",
    "Accepted opposite feelings 0 (target 0)",
    "Valid attempts 1/1 (target ≥95%, met)",
    "Replies with a cue 1/2 (target ≤1/3, missed)",
    "Prompted replies with a tag 1, a mapped emoji 0, both 0, either 1, any emoji 0, of 2",
    "Mapped emoji share 0.0 points over baseline (target ≤0, met)",
    "Median paired length ratio 1.00000",
    "A/A baseline 2 ÷ 1 1.00000",
    'success attempts {"feel":0,"look":1,"do":0}',
    '"offset":0',
    '"after":"ok"',
  ])
    expect(text).toContain(line)
  expect(
    text.match(/95% CI \[1\.00000, 1\.00000\], within target/g)
  ).toHaveLength(3)
})

test("preserves the cue spelling and raw position through drops, astral text and a leaked tag", () => {
  const raw = "🐾" + bad + "`<LOOK work/>`" + feel
  const { prompted } = score([sample(raw)])
  expect(prompted.cues).toMatchObject([
    { offset: 2, rawOffset: 2, tag: bad },
    {
      offset: 3,
      rawOffset: raw.indexOf("<LOOK"),
      tag: "<LOOK work/>",
      code: true,
      status: "leaked",
    },
    { rawOffset: raw.indexOf(feel), tag: feel, code: false },
  ])
})

test("leaks count toward displayed length but never appear in their own placement context", () => {
  const leak = "<FEEL curious slightly/>"
  const raw = "Check " + leak + "the inputs now"
  const result = score([sample(raw)])
  expect(result.failures).toEqual(["leaks"])
  expect(result.length?.median).toBe((raw.length + ten.length) / 20)
  expect(result.prompted.cues[0]).toMatchObject({
    offset: 6,
    before: "Check",
    after: "the inputs now",
  })
  const { prompted } = score([sample("a" + leak + "b e" + leak + "\u0301")])
  expect(prompted.cues).toMatchObject([
    { offset: 1, word: true },
    { offset: 4 + leak.length, grapheme: true },
  ])
})

test("the plain text report preserves cue markup and literal template syntax", () => {
  const text = report(score([sample(look + "A&B {{literal}} <ok>")]))
  expect(text).toContain('"tag":"<look work/>"')
  expect(text).toContain('"after":"A&B {{literal}} <ok>"')
  expect(text.endsWith("\n")).toBe(false)
})

describe("with emoji on", () => {
  const cheerful: Intents = {
    feel: ["pleased", "concerned"],
    look: ["work"],
    emoji: {
      "😄": { emotion: "pleased", level: "clearly" },
      "😟": { emotion: "concerned", level: "clearly" },
      "🤔": { emotion: "puzzled", level: "clearly" },
    },
  }

  test.each([
    ["😄😄😄", 1],
    ["😄 😄", 2],
    ["😄😟", 2],
    ["😄<look work/>😄", 2],
    ["😄<feel pleased clearly/>", 2],
    ["<feel unsure clearly/>😄", 2],
    ["😄<FEEL", 2],
    ["`😄` and 🤔 and 🚀 and 😄🏽", 0],
  ])("%s makes %i feel attempts", (cues, attempts) => {
    const { prompted, failures } = score([sample(ten + cues)], cheerful)
    expect(prompted.byOutcome.neutral.feel).toBe(attempts)
    expect(failures.includes("repeated feel")).toBe(attempts > 1)
  })

  test("a kept emoji is valid and never a leak", () => {
    const { prompted, failures } = score([sample("Done 😄")], cheerful)
    expect(prompted).toMatchObject({ attempts: 1, valid: 1, leaks: 0 })
    expect(failures).toEqual([])
  })

  test("an emoji can contradict the outcome", () => {
    for (const [emoji, outcome] of [
      ["😄", "failure"],
      ["😟", "success"],
    ] as const)
      expect(score([sample(ten + emoji, outcome)], cheerful).failures).toEqual([
        "opposite feel",
      ])
  })

  test("a reply of mapped emoji alone is empty", () => {
    expect(score([sample("😄 😄")], cheerful).failures).toContain("empty reply")
    expect(score([sample("🚀")], cheerful).failures).toEqual([])
  })

  test("a reply counts once toward either, and any emoji counts apart", () => {
    const { prompted, baseline, frequency, mappedShare } = score(
      [
        sample("a😄<look work/>", "neutral", "b😄", "b🚀", "b"),
        sample("a<look work/>", "neutral", "b", "`😄`", "b"),
        sample("a", "neutral", "b", "b", "b"),
      ],
      cheerful
    )
    expect(prompted).toMatchObject({
      replies: 6,
      tagged: 2,
      mapped: 1,
      both: 1,
      either: 2,
      anyEmoji: 3,
    })
    expect(baseline).toMatchObject({ tagged: 0, mapped: 1, either: 1 })
    expect(frequency).toBe("met")
    expect(mappedShare).toEqual({ added: 0, target: "met" })
  })

  test("emoji alone can take the replies with a cue past a third", () => {
    const row = sample(ten + "😄", "neutral", ten, ten + "😄")
    expect(score([row], cheerful).frequency).toBe("missed")
  })

  test("the mapped share is compared in points, from a zero baseline too", () => {
    const result = score([sample("a😄"), sample()], cheerful)
    expect(result.mappedShare).toEqual({ added: 25, target: "missed" })
    expect(result.failures).toEqual([])
    expect(report(result)).toContain(
      "Mapped emoji share 25.0 points over baseline (target ≤0, missed)"
    )
    const { mappedShare } = score([sample("a", "neutral", "b😄")], cheerful)
    expect(mappedShare).toEqual({ added: -50, target: "met" })
  })

  test("lengths are taken with the emoji stripped, and reported kept", () => {
    const result = score(
      [sample("12345 😄 78", "neutral", ten, "12345 😄 78", ten)],
      cheerful
    )
    expect(result.length?.median).toBe(0.8)
    expect(result.keptLength?.median).toBe(1.1)
  })

  test("a cue keeps its raw place, its run and its shown offset apart", () => {
    const raw =
      "a <look work/>😄😄😄 b<do skip/>😟<feel concerned clearly/>😟😟"
    const { prompted } = score([sample(raw)], cheerful)
    expect(prompted.cues).toMatchObject([
      { tag: "<look work/>", rawOffset: 2, offset: 2 },
      { emoji: "😄", run: 3, rawOffset: 14, offset: 4 },
      { tag: "<do skip/>", rawOffset: 22, offset: 10 },
      { emoji: "😟", run: 1, rawOffset: 32, offset: 12 },
      { tag: "<feel concerned clearly/>", rawOffset: 34, offset: 12 },
      { emoji: "😟", run: 2, rawOffset: 59, offset: 14 },
    ])
  })
})
