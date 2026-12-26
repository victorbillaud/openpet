import { readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"

const here = dirname(fileURLToPath(import.meta.url))
const folder = join(here, "..", "..", ".github", "workflows")

const read = (file: string) => readFileSync(join(folder, file), "utf8")

/** Each job of a workflow, by its id. */
function jobsOf(workflow: string) {
  const [, jobs = ""] = workflow.split(/^jobs:\n/m)
  return Object.fromEntries(
    jobs
      .split(/^(?= {2}[\w-]+:$)/m)
      .map((job) => [/^ {2}([\w-]+):/.exec(job)?.[1] ?? "", job])
  )
}

describe.each(readdirSync(folder))("%s", (file) => {
  test("pins every action by commit, with its version beside it", () => {
    const used = [...read(file).matchAll(/uses: (.*)/g)].map(([, use]) => use)
    expect(used).not.toEqual([])
    for (const use of used) {
      expect(use).toMatch(/^(\.\/\S+|\S+@[\da-f]{40} # v\d+\.\d+\.\d+)$/)
    }
  })

  test("lets a job write only if that job asks", () => {
    expect(read(file)).toMatch(/^permissions:\n {2}contents: read\n\n/m)
  })
})

describe("ci.yml", () => {
  const { passed, ...others } = jobsOf(read("ci.yml"))
  const names = Object.keys(others).filter(Boolean)

  test("CI passed waits for every other job, and runs even if one fails", () => {
    expect(passed).toContain(`needs: [${names.join(", ")}]`)
    expect(passed).toMatch(/^ {4}if: always\(\)$/m)
  })

  test("CI passed fails unless every other job succeeds", () => {
    const allGreen = names.map(() => "success").join(" ")
    expect(passed).toContain(
      `if: join(needs.*.result, ' ') != '${allGreen}'\n        run: exit 1`
    )
  })
})

describe("release.yml", () => {
  const release = read("release.yml")
  const { check, pack, publish } = jobsOf(release)

  test("only publish can prove to npm who it is", () => {
    expect(publish).toContain("id-token: write")
    expect(release.match(/id-token/g)).toHaveLength(1)
  })

  test("only publish enters the environment, and no job reads a secret", () => {
    expect(publish).toMatch(/^ {4}environment: npm$/m)
    expect(release.match(/environment:/g)).toHaveLength(1)
    expect(release).not.toContain("secrets.")
  })

  test("it runs on main only", () => {
    expect(release).toMatch(/^on:\n {2}push:\n {4}branches: \[main\]\n\n/m)
  })

  test("nothing publishes before CI and the proof of the packed files", () => {
    expect(publish).toContain("needs: [check, pack]")
    expect(check).toContain("uses: ./.github/workflows/ci.yml")
    expect(pack).toContain("pnpm check:pack --from")
  })
})
