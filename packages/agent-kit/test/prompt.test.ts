import { expect, test } from "vitest"
import { contractPrompt } from "../src/index.ts"

test("no choices give no prompt", () => {
  expect(contractPrompt()).toBe("")
  expect(contractPrompt({})).toBe("")
  expect(contractPrompt({ feel: [], look: [], do: [] })).toBe("")
})

test("the prompt uses each name once in declaration order and shows when to stay silent", () => {
  const intents = {
    feel: ["pleased", "curious", "pleased"],
    look: ["user", "work", "user"],
    do: ["brighten", "relief", "brighten"],
  } as const
  const prompt = contractPrompt(intents)
  expect(prompt)
    .toBe(`Compose your response exactly as you would without these instructions. Preserve its content, structure, detail and length.

You may annotate an exceptional moment with a cue for the creature. Silence is the default. Routine explanations, code, status updates and factual answers normally need no cue.

The following examples illustrate annotation syntax only.
When a cue helps, place it inline where it belongs. Match the text and the observed work. Use only the listed lowercase names. Keep tags in prose outside code.
feel expresses the tone your reply gives the user about the work. Use at most one feel per reply. Choose pleased, curious. Choose a level of slightly, clearly, strongly.
<feel pleased clearly/>All tests passed.
look directs attention. Choose user, work.
Which file should I open?<look user/>
do requests a clip. Choose brighten, relief.
Here is <do brighten/>the result.
The file is in src.
This reply has no tags because a routine fact needs no cue.`)
  expect(contractPrompt({ look: [], do: ["nod"] })).not.toMatch(
    /feel|look|brighten/
  )
  expect(contractPrompt(intents)).toBe(prompt)
})
