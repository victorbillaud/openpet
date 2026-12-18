import assert from "node:assert/strict"
import {
  checkCorpus,
  order,
  prompt,
  protocol,
  settings,
  tasks,
  type Corpus,
  type RecordedTask,
  type Reply,
} from "./corpus.ts"

function reply(response: unknown): string {
  assert(response && typeof response === "object")
  assert(
    "model" in response && response.model === settings.model,
    "Unexpected model"
  )
  assert(
    "stop_reason" in response && response.stop_reason === "end_turn",
    "Incomplete or refused reply"
  )
  assert("content" in response && Array.isArray(response.content))
  let text = ""
  for (const block of response.content) {
    assert(
      block?.type === "text" && typeof block.text === "string",
      "Expected a text block"
    )
    text += block.text
  }
  assert(text.trim(), "Empty reply")
  return text
}

export async function record(
  send: typeof fetch,
  key: string | undefined,
  progress: (id: string, reply: Reply) => void
): Promise<Corpus> {
  if (!key?.trim())
    throw new Error("The maintainer must set ANTHROPIC_API_KEY.")
  assert.equal(
    protocol.promptHash,
    "bc1b9616e865d6f61dc17881196b11c8927aa72c9d30733eaa6f3f9d92cdf6d2",
    "The demo prompt changed."
  )
  const headers = {
    "content-type": "application/json",
    "anthropic-version": protocol.apiVersion,
    "x-api-key": key,
  }
  const recorded: RecordedTask[] = []
  for (const [i, task] of tasks.entries()) {
    const replies: Reply[] = []
    for (const condition of order(i)) {
      const response = await send("https://api.anthropic.com/v1/messages", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(120_000),
        headers,
        body: JSON.stringify({
          ...settings,
          messages: [{ role: "user", content: task.task }],
          ...(condition === "prompted" ? { system: prompt } : {}),
        }),
      }).catch(() => {
        throw new Error(
          `Messages request failed or timed out on task ${task.id}.`
        )
      })
      if (!response.ok)
        throw new Error(`Messages API returned HTTP ${response.status}.`)
      const body: unknown = await response.json().catch(() => {
        throw new Error("Could not read the Messages response.")
      })
      const text = reply(body)
      if (text.includes(key)) throw new Error("Unsafe reply.")
      const entry = { condition, text }
      replies.push(entry)
      progress(task.id, entry)
    }
    recorded.push({ ...task, replies })
  }
  const corpus = { ...protocol, tasks: recorded }
  checkCorpus(corpus)
  return corpus
}
