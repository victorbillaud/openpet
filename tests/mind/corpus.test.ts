import { createHash } from "node:crypto"
import { expect, test } from "vitest"
import { contractPrompt } from "@openpet/agent-kit"
import { creature } from "../../demos/creature.ts"
import { checkCorpus, tasks } from "./corpus.ts"

const recorded = tasks.map((task, i) => ({
  ...task,
  replies: [...(i % 2 === 0 ? "BPPB" : "PBBP")].map((letter) => ({
    condition: letter === "B" ? "baseline" : "prompted",
    text: "ok",
  })),
}))
const corpus = {
  model: "claude-sonnet-5-5",
  apiVersion: "2023-06-01",
  max_tokens: 1024,
  thinking: { type: "between_tools" },
  output_config: { effort: "medium" },
  emoji: "default",
  promptHash:
    "41e4fd1bb6b853f8f842d088b5ad0a8c819027dd1c3438ad225dc0da05aecd47",
  tasks: recorded,
}

test("replay needs the exact UTF-8 prompt and twenty approved tasks", () => {
  expect(corpus.promptHash).toBe(
    createHash("sha256").update(contractPrompt(creature.intents)).digest("hex")
  )
  expect(tasks).toHaveLength(20)
  expect(new Set(tasks.map((task) => task.id)).size).toBe(20)
  expect(new Set(tasks.map((task) => task.task)).size).toBe(20)
  expect(tasks.map((t) => t.outcome)).toEqual([
    ...Array(6).fill("success"),
    ...Array(6).fill("failure"),
    ...Array(8).fill("neutral"),
  ])
  checkCorpus(corpus)
})

test.each([
  { model: "other" },
  { apiVersion: "old" },
  { max_tokens: 2048 },
  { thinking: { type: "adaptive" } },
  { output_config: { effort: "low" } },
  { temperature: 0 },
  { emoji: undefined },
  { promptHash: "old" },
  { tasks: recorded.slice(1) },
  { tasks: [...recorded, recorded[0]] },
])("reject stale or incomplete recording conditions %j", (change) => {
  expect(() => checkCorpus({ ...corpus, ...change })).toThrow()
})

test("reject changed tasks, missing or extra replies and out-of-order conditions", () => {
  const { replies } = recorded[0]!
  for (const change of [
    { id: "02" },
    { task: "Different" },
    { outcome: "failure" },
    { replies: undefined },
    { replies: replies.slice(1) },
    { replies: [...replies, replies[0]] },
    { replies: recorded[1]!.replies },
  ]) {
    const changed = [{ ...recorded[0], ...change }, ...recorded.slice(1)]
    expect(() => checkCorpus({ ...corpus, tasks: changed })).toThrow()
  }
})

test("every reply must be raw visible text in its assigned condition", () => {
  for (const i of [0, 1, 2, 3]) {
    for (const change of [
      { text: " " },
      { text: 42 },
      { text: undefined },
      { condition: "other" },
      { thinking: "extra" },
    ]) {
      const changed = structuredClone(corpus)
      Object.assign(changed.tasks[0]!.replies[i]!, change)
      expect(() => checkCorpus(changed)).toThrow()
    }
  }
})
