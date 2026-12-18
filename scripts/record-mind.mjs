import { existsSync, writeFileSync } from "node:fs"
import { corpusFile } from "../tests/mind/corpus.ts"
import { record } from "../tests/mind/recording.ts"

if (!import.meta.main || process.env.CI) {
  throw new Error("Run the mind recording manually outside CI.")
}
if (existsSync(corpusFile)) throw new Error("The mind corpus already exists.")

const corpus = await record(
  fetch,
  process.env.ANTHROPIC_API_KEY,
  (id, reply) => {
    console.log(JSON.stringify({ id, ...reply }))
  }
)
writeFileSync(corpusFile, JSON.stringify(corpus, null, 2) + "\n", {
  flag: "wx",
})
