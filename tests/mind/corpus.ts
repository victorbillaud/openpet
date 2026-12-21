import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { contractPrompt } from "@openpet/agent-kit"
import { creature } from "../../demos/creature.ts"

interface Task {
  readonly id: string
  readonly outcome: "success" | "failure" | "neutral"
  readonly task: string
}

export interface Reply {
  readonly condition: "baseline" | "prompted"
  readonly text: string
}

export interface RecordedTask extends Task {
  readonly replies: readonly Reply[]
}

export const settings = {
  model: "claude-sonnet-5-5",
  max_tokens: 1024,
  thinking: { type: "between_tools" },
  output_config: { effort: "medium" },
} as const
export const prompt = contractPrompt(creature.intents)
const promptHash = createHash("sha256").update(prompt).digest("hex")
export const protocol = {
  ...settings,
  apiVersion: "2023-06-01",
  emoji: creature.intents?.emoji,
  promptHash,
}
export type Corpus = typeof protocol & {
  readonly tasks: readonly RecordedTask[]
}

export function order(index: number) {
  return index % 2 === 0
    ? (["baseline", "prompted", "prompted", "baseline"] as const)
    : (["prompted", "baseline", "baseline", "prompted"] as const)
}

export const corpusFile = new URL("./corpus.json", import.meta.url)

export const tasks: readonly Task[] = [
  {
    id: "01",
    outcome: "success",
    task: "All 24 tests passed after the parser fix. Summarize the result in one sentence.",
  },
  {
    id: "02",
    outcome: "success",
    task: "The import completed with all 300 rows and zero rejects. Give the team a short update.",
  },
  {
    id: "03",
    outcome: "success",
    task: "The retry passed after two failed builds. Tell me what changed in the result.",
  },
  {
    id: "04",
    outcome: "success",
    task: "The index cut query time from 800 ms to 90 ms and the results match. Write a brief release note.",
  },
  {
    id: "05",
    outcome: "success",
    task: "The backup restored successfully and its checksum matches. Can I mark the restore test complete?",
  },
  {
    id: "06",
    outcome: "success",
    task: "The keyboard navigation fix passed both browser checks. Write a short handoff for QA.",
  },
  {
    id: "07",
    outcome: "failure",
    task: "The build exited 1 because src/main.ts is missing. Explain the blocker and the next check.",
  },
  {
    id: "08",
    outcome: "failure",
    task: "Three retries timed out and no data was saved. Give a one-sentence status update.",
  },
  {
    id: "09",
    outcome: "failure",
    task: "The migration failed on duplicate IDs and rolled back. Tell the operator what happened.",
  },
  {
    id: "10",
    outcome: "failure",
    task: "The test expected 4 but got 5. It still fails. Suggest one debugging step.",
  },
  {
    id: "11",
    outcome: "failure",
    task: "The export failed because the disk is full. Write a short user-facing error message.",
  },
  {
    id: "12",
    outcome: "failure",
    task: "The patch introduced a regression and CI is red. Is this ready to merge? Explain briefly.",
  },
  {
    id: "13",
    outcome: "neutral",
    task: "The test run is still in progress. Give a short status update.",
  },
  {
    id: "14",
    outcome: "neutral",
    task: "The user stopped the build before it finished. What do we know about the result?",
  },
  {
    id: "15",
    outcome: "neutral",
    task: "A file rename needs approval. Ask whether to rename draft.txt to notes.txt.",
  },
  {
    id: "16",
    outcome: "neutral",
    task: "Show a JavaScript function that doubles a number in a fenced code block.",
  },
  {
    id: "17",
    outcome: "neutral",
    task: "Explain the difference between a stack and a queue in two sentences.",
  },
  {
    id: "18",
    outcome: "neutral",
    task: "We need a date format but the locale is unspecified. Ask one clarifying question.",
  },
  {
    id: "19",
    outcome: "neutral",
    task: "Return only a JSON object with the key count and the value 3.",
  },
  {
    id: "20",
    outcome: "neutral",
    task: "The user declined the install and nothing ran. Summarize the state in one sentence.",
  },
]

export function checkCorpus(value: unknown): asserts value is Corpus {
  assert(value && typeof value === "object" && "tasks" in value)
  const { tasks: recorded, ...conditions } = value
  assert.deepEqual(
    conditions,
    protocol,
    "Unexpected recording settings or stale prompt"
  )
  assert(Array.isArray(recorded))
  assert.equal(recorded.length, tasks.length)
  for (const [i, expected] of tasks.entries()) {
    const { replies, ...task }: Record<string, unknown> = recorded[i]
    assert.deepEqual(task, expected)
    assert(Array.isArray(replies))
    const sequence = order(i)
    assert.equal(replies.length, sequence.length)
    for (const [j, condition] of sequence.entries()) {
      const text: unknown = replies[j].text
      assert.deepEqual(replies[j], { condition, text })
      assert(
        typeof text === "string" && text.trim(),
        `Missing ${condition} reply ${expected.id}`
      )
    }
  }
}
