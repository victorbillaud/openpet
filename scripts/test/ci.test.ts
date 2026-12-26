import { readFileSync } from "node:fs"
import { expect, test } from "vitest"
import config from "../../vitest.config.ts"

const workflow = readFileSync(
  new URL("../../.github/workflows/ci.yml", import.meta.url),
  "utf8"
)
const jobs = workflow
  .split(/^ +projects: /m)
  .slice(1)
  .map((job) => [...job.matchAll(/--project (\S+)/g)].map(([, name]) => name!))
const projects = config.test!.projects!.map(
  (project) => (project as { test: { name: string } }).test.name
)

const runs = (filters: string[], project: string) =>
  filters.every((filter) => filter.startsWith("!"))
    ? !filters.includes(`!${project}`)
    : filters.includes(project)

test.each(projects)("exactly one CI job runs the %s project", (project) => {
  expect(jobs.filter((filters) => runs(filters, project))).toHaveLength(1)
})

test("the CI jobs name only projects that exist", () => {
  const named = jobs.flat().map((filter) => filter.replace("!", ""))
  expect(projects).toEqual(expect.arrayContaining(named))
})
