import { readFileSync } from "node:fs"
import { expect, test } from "vitest"
import { report, score } from "./checks.ts"
import { checkCorpus, corpusFile } from "./corpus.ts"

test("the recorded mind replies pass the hard checks", () => {
  const corpus: unknown = JSON.parse(readFileSync(corpusFile, "utf8"))
  checkCorpus(corpus)
  const result = score(corpus.tasks)
  process.stdout.write(report(result) + "\n")
  expect(result.failures).toEqual([])
})
