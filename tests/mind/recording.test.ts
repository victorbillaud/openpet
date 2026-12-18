import { expect, test, vi } from "vitest"
import { checkCorpus, prompt, tasks } from "./corpus.ts"
import { record } from "./recording.ts"

const block = { type: "text", text: " one " }
const response = {
  model: "claude-sonnet-5-5",
  stop_reason: "end_turn",
  content: [block, { ...block, text: "two " }],
}

test("80 independent calls preserve order, settings and raw text", async () => {
  const send = vi.fn<typeof fetch>(async () => Response.json(response))
  const progress = vi.fn()
  const corpus = await record(send, "offline", progress)
  checkCorpus(corpus)
  expect(send).toHaveBeenCalledTimes(80)
  expect(progress).toHaveBeenCalledTimes(80)
  for (const [i, { id, task }] of tasks.entries()) {
    const order = i % 2 === 0 ? "BPPB" : "PBBP"
    for (const [j, letter] of [...order].entries()) {
      const [url, options] = send.mock.calls[i * 4 + j]!
      expect(url).toBe("https://api.anthropic.com/v1/messages")
      expect(options).toMatchObject({
        method: "POST",
        redirect: "error",
        headers: {
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
          "x-api-key": "offline",
        },
        signal: expect.any(AbortSignal),
      })
      expect(JSON.parse(String(options!.body))).toStrictEqual({
        model: "claude-sonnet-5-5",
        max_tokens: 1024,
        thinking: { type: "between_tools" },
        output_config: { effort: "medium" },
        messages: [{ role: "user", content: task }],
        ...(letter === "P" ? { system: prompt } : {}),
      })
      const expected = {
        condition: letter === "P" ? "prompted" : "baseline",
        text: " one two ",
      }
      expect(corpus.tasks[i]!.replies[j]).toStrictEqual(expected)
      expect(progress).toHaveBeenNthCalledWith(i * 4 + j + 1, id, expected)
    }
  }
})

test.each([
  { model: "other" },
  { stop_reason: "max_tokens" },
  { stop_reason: "refusal" },
  { stop_reason: null },
  { content: [] },
  { content: [{ ...block, text: " " }] },
  { content: [block, { ...block, type: "tool_use" }] },
  { content: [{ type: "thinking", thinking: "" }, block] },
  { content: [block, { type: "redacted_thinking" }] },
  { content: [block, { type: "text" }] },
  { content: [{ ...block, text: "offline" }] },
])("reject an invalid reply %j", async (change) => {
  const send = vi.fn(async () => Response.json({ ...response, ...change }))
  const progress = vi.fn()
  await expect(record(send, "offline", progress)).rejects.toThrow()
  expect(send).toHaveBeenCalledTimes(1)
  expect(progress).not.toHaveBeenCalled()
})

test("fail closed before sending when the key is absent", async () => {
  const send = vi.fn()
  await expect(record(send, undefined, vi.fn())).rejects.toThrow(
    /ANTHROPIC_API_KEY/
  )
  expect(send).not.toHaveBeenCalled()
})

test("abort a partial recording on HTTP, JSON, timeout or transport errors without exposing details", async () => {
  for (const fail of [
    async () => new Response("offline", { status: 429 }),
    async () => new Response("offline"),
    async () => {
      throw new DOMException("offline", "TimeoutError")
    },
    async () => {
      throw new Error("offline")
    },
  ]) {
    const send = vi
      .fn<typeof fetch>(fail)
      .mockResolvedValueOnce(Response.json(response))
    const progress = vi.fn()
    await expect(record(send, "offline", progress)).rejects.toThrow(
      /^((?!offline).)*$/
    )
    expect(send).toHaveBeenCalledTimes(2)
    expect(progress).toHaveBeenCalledTimes(1)
  }
})

test("do not send requests if the demo prompt changed", async () => {
  vi.resetModules()
  vi.doMock("@openpet/agent-kit", () => ({ contractPrompt: () => "changed" }))
  try {
    const { record } = await import("./recording.ts")
    const send = vi.fn()
    await expect(record(send, "offline", vi.fn())).rejects.toThrow(
      /prompt changed/
    )
    expect(send).not.toHaveBeenCalled()
  } finally {
    vi.doUnmock("@openpet/agent-kit")
    vi.resetModules()
  }
})
