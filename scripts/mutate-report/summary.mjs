// Turns a profile written by profile.mjs into the tables of README.md.
//
//   node scripts/mutate-report/summary.mjs <profile.jsonl> [<earlier.jsonl>]
//
// With a second profile, it also compares the mutations both have by name.
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"

/** @typedef {import("./profile.mjs").RunTiming} RunTiming */
/** @typedef {import("./profile.mjs").ModuleTiming} ModuleTiming */
/**
 * @typedef {{
 *   index: number, name: string, projects: string[], edited: string[],
 *   verdict: string, failed: string[], wallMs: number, writeMs: number,
 *   selectMs: number, restoreMs: number, reached: Record<string, number>,
 *   whole: Record<string, number>, runs: RunTiming[],
 * }} Checked
 */
/** @typedef {{ warm: RunTiming, copyMs: number, startupMs: number, maxWorkers: number, mutations: number }} Start */

/** @param {string} path */
function load(path) {
  const bytes = readFileSync(path)
  const text = path.endsWith(".gz") ? gunzipSync(bytes).toString() : `${bytes}`
  /** @type {(Start | Checked)[]} */
  const lines = text
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
  // Several instances each wrote a first line, so every one of them counts.
  const starts = lines.flatMap((line) => ("warm" in line ? [line] : []))
  const [start] = starts
  if (!start) throw new Error(`${path} has no first line.`)
  return {
    start,
    starts,
    checked: lines.flatMap((line) => ("warm" in line ? [] : [line])),
  }
}

/** @param {number} ms */
const s = (ms) => (ms / 1000).toFixed(1)
/** @param {readonly number[]} values */
const sum = (values) => values.reduce((a, b) => a + b, 0)
/**
 * @param {readonly number[]} sorted
 * @param {number} share
 */
const quantile = (sorted, share) =>
  sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0
/**
 * @param {string[]} head
 * @param {(string | number)[][]} rows
 */
function table(head, rows) {
  console.log(`| ${head.join(" | ")} |`)
  console.log(`| ${head.map(() => "---").join(" | ")} |`)
  for (const row of rows) console.log(`| ${row.join(" | ")} |`)
  console.log()
}
/**
 * @template T
 * @param {readonly T[]} items
 * @param {(item: T) => string} key
 */
function groupBy(items, key) {
  /** @type {Map<string, T[]>} */
  const groups = new Map()
  for (const item of items) {
    const group = groups.get(key(item)) ?? []
    group.push(item)
    groups.set(key(item), group)
  }
  return [...groups]
}

/** @param {RunTiming} run */
const firstFailMs = (run) => run.firstFailMs ?? run.ms
/** @param {RunTiming} run */
const decidedMs = (run) => run.decidedMs ?? run.ms

/**
 * What still ran when the run was decided, and so what the wait was for.
 * @param {RunTiming} run
 */
function heldBy(run) {
  const { decidedMs: at } = run
  if (at === null) return undefined
  return run.modules
    .filter((m) => m.endMs !== null && m.endMs > at)
    .sort((a, b) => (b.endMs ?? 0) - (a.endMs ?? 0))[0]
}

/** @param {Checked} checked */
function killersOf(checked) {
  const run = checked.runs.at(-1)
  return checked.projects.map((project) =>
    run?.failures.find((failure) => failure.project === project)
  )
}

const [path, earlierPath] = process.argv.slice(2)
if (!path) {
  console.error("Usage: summary.mjs <profile.jsonl> [<earlier.jsonl>]")
  process.exit(1)
}
const { start, starts, checked } = load(path)

const total = sum(checked.map((m) => m.wallMs))
const first = checked.map((m) => m.runs[0]).filter((run) => run !== undefined)
const reruns = checked.flatMap((m) => m.runs.slice(1))
console.log(`## Totals\n`)
table(
  ["Part", "Seconds", "Share of the mutations' time"],
  [
    [
      "Copy, start Vitest, list the tests",
      s(sum(starts.map((start) => start.startupMs - start.warm.ms))),
      "",
    ],
    [
      "Warm run of every listed project",
      s(sum(starts.map((start) => start.warm.ms))),
      "",
    ],
    [`${checked.length} mutations`, s(total), "100%"],
    ...[
      /** @type {const} */ ([
        "Write, select and restore",
        sum(checked.map((m) => m.writeMs + m.selectMs + m.restoreMs)),
      ]),
      /** @type {const} */ ([
        "Until the first failure",
        sum(first.map(firstFailMs)),
      ]),
      /** @type {const} */ ([
        "From the first failure until every listed project has failed",
        sum(first.map((run) => decidedMs(run) - firstFailMs(run))),
      ]),
      /** @type {const} */ ([
        "After the verdict is known, until Vitest returns",
        sum(first.map((run) => run.ms - decidedMs(run))),
      ]),
      /** @type {const} */ ([
        "Whole-project reruns",
        sum(reruns.map((run) => run.ms)),
      ]),
    ].map(([part, ms]) => [
      `· ${part}`,
      s(ms),
      `${Math.round((100 * ms) / total)}%`,
    ]),
  ]
)
console.log(
  `Vitest ran with ${start.maxWorkers} workers. Verdicts: ${groupBy(
    checked,
    (m) => m.verdict
  )
    .map(([verdict, group]) => `${group.length} ${verdict}`)
    .join(", ")}. Whole-project reruns: ${reruns.length}.\n`
)

console.log(`## Distribution of the time per mutation\n`)
const walls = checked.map((m) => m.wallMs).sort((a, b) => a - b)
table(
  ["Fastest", "10%", "Median", "Mean", "90%", "Slowest"],
  [
    [
      s(walls[0] ?? 0),
      s(quantile(walls, 0.1)),
      s(quantile(walls, 0.5)),
      s(total / walls.length),
      s(quantile(walls, 0.9)),
      s(walls.at(-1) ?? 0),
    ],
  ]
)
const edges = [0, 1, 2, 3, 5, 8, 12, 20, 40, Infinity]
table(
  ["Seconds", "Mutations", "Their total, s", "Share of the time"],
  edges.slice(0, -1).flatMap((from, i) => {
    const to = edges[i + 1] ?? Infinity
    const inside = walls.filter((ms) => ms >= from * 1000 && ms < to * 1000)
    if (!inside.length) return []
    return [
      [
        to === Infinity ? `${from} and more` : `${from} to ${to}`,
        inside.length,
        s(sum(inside)),
        `${Math.round((100 * sum(inside)) / total)}%`,
      ],
    ]
  })
)

/**
 * @param {string} title
 * @param {(m: Checked) => string} key
 */
function byGroup(title, key) {
  console.log(`## ${title}\n`)
  table(
    [
      "",
      "Mutations",
      "Total, s",
      "Mean, s",
      "Mean until the first failure, s",
      "Mean wait after the verdict, s",
      "Share of the time",
    ],
    groupBy(checked, key)
      .map(([name, group]) => ({
        name,
        group,
        ms: sum(group.map((m) => m.wallMs)),
      }))
      .sort((a, b) => b.ms - a.ms)
      .map(({ name, group, ms }) => {
        const runs = group
          .map((m) => m.runs[0])
          .filter((run) => run !== undefined)
        return [
          name,
          group.length,
          s(ms),
          s(ms / group.length),
          s(sum(runs.map(firstFailMs)) / group.length),
          s(sum(runs.map((run) => run.ms - decidedMs(run))) / group.length),
          `${Math.round((100 * ms) / total)}%`,
        ]
      })
  )
}
byGroup("By the projects a mutation lists", (m) => m.projects.join(", "))
byGroup("By the file a mutation edits", (m) => m.edited.join(", "))

console.log(`## The 20 slowest mutations\n`)
table(
  [
    "Mutation",
    "Projects",
    "Total, s",
    "Test files run of the projects'",
    "First failure, s",
    "Verdict known, s",
    "Wait after it, s",
    "What the wait was for",
    "Rerun, s",
  ],
  [...checked]
    .sort((a, b) => b.wallMs - a.wallMs)
    .slice(0, 20)
    .map((m) => {
      const run = m.runs[0]
      if (!run) return [m.name]
      const held = heldBy(run)
      return [
        m.name,
        m.projects.join(", "),
        s(m.wallMs),
        `${run.specs} of ${sum(Object.values(m.whole))}`,
        s(firstFailMs(run)),
        s(decidedMs(run)),
        s(run.ms - decidedMs(run)),
        held ? held.file : "",
        m.runs[1] ? s(m.runs[1].ms) : "",
      ]
    })
)

console.log(`## What Vitest was finishing after the verdict\n`)
const waits = first.flatMap((run) => {
  const held = heldBy(run)
  return held ? [{ file: held.file, ms: run.ms - decidedMs(run) }] : []
})
table(
  ["Last test file to end", "Mutations", "Total wait, s", "Mean wait, s"],
  groupBy(waits, (wait) => wait.file)
    .map(([file, group]) => ({ file, group, ms: sum(group.map((w) => w.ms)) }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 12)
    .map(({ file, group, ms }) => [
      file,
      group.length,
      s(ms),
      s(ms / group.length),
    ])
)

console.log(`## What catches the mutations\n`)
const killers = checked.flatMap((m) =>
  killersOf(m).flatMap((killer) => (killer ? [{ m, killer }] : []))
)
const byTimeout = checked.filter((m) => {
  const run = m.runs.at(-1)
  return (
    m.verdict === "caught" &&
    m.projects.some((project) => {
      const failures =
        run?.failures.filter((failure) => failure.project === project) ?? []
      return failures.length > 0 && failures.every((f) => f.timedOut)
    })
  )
})
console.log(
  `${killers.length} first failures, one per listed project, come from ${
    new Set(killers.map(({ killer }) => `${killer.project} ${killer.file}`))
      .size
  } test files. ${killers.filter(({ killer }) => killer.timedOut).length} of them are test timeouts. Mutations with a project whose every recorded failure is a timeout: ${byTimeout.length}.\n`
)
for (const m of byTimeout) console.log(`- ${m.name} (${m.projects.join(", ")})`)
if (byTimeout.length) console.log()
table(
  ["Test file that fails first", "Project", "Mutations"],
  groupBy(killers, ({ killer }) => `${killer.file} | ${killer.project}`)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 25)
    .map(([key, group]) => [key, group.length])
)
const diffs = killers
  .filter(({ killer }) => killer.diffLength > 20_000)
  .sort((a, b) => b.killer.diffLength - a.killer.diffLength)
if (diffs.length) {
  console.log(`First failures with a diff over 20,000 characters:\n`)
  table(
    ["Mutation", "Test", "Diff, characters", "Test time, s"],
    diffs
      .slice(0, 15)
      .map(({ m, killer }) => [
        m.name,
        `${killer.file} › ${killer.test}`,
        killer.diffLength,
        s(killer.testMs),
      ])
  )
}

console.log(`## The warm run, with no mutation\n`)
table(
  [
    "Project",
    "Test files",
    "Tests",
    "Importing and collecting, s",
    "Running tests, s",
  ],
  groupBy(start.warm.modules, (m) => m.project)
    .map(([project, modules]) => {
      const ended = modules.filter((m) => m.endMs !== null)
      return {
        project,
        ended,
        collect: sum(ended.map((m) => m.collectMs)),
        tests: sum(ended.map((m) => m.testsMs)),
      }
    })
    .filter(({ ended }) => ended.length)
    .sort((a, b) => b.collect + b.tests - (a.collect + a.tests))
    .map(({ project, ended, collect, tests }) => [
      project,
      ended.length,
      sum(ended.map((m) => m.passed + m.failed)),
      s(collect),
      s(tests),
    ])
)
table(
  ["Slowest test files", "Project", "Importing and collecting, s", "Tests, s"],
  start.warm.modules
    .filter((m) => m.endMs !== null)
    .sort((a, b) => b.collectMs + b.testsMs - (a.collectMs + a.testsMs))
    .slice(0, 15)
    .map((m) => [m.file, m.project, s(m.collectMs), s(m.testsMs)])
)
table(
  ["Slowest tests", "Seconds"],
  [...start.warm.tests]
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 12)
    .map((t) => [`${t.file} › ${t.name}`, s(t.ms)])
)

if (earlierPath) {
  const earlier = load(earlierPath)
  const before = new Map(earlier.checked.map((m) => [m.name, m]))
  const shared = checked.filter((m) => before.has(m.name))
  const added = checked.filter((m) => !before.has(m.name))
  /** @param {readonly Checked[]} group */
  const wall = (group) => sum(group.map((m) => m.wallMs))
  const sharedBefore = shared.flatMap((m) => before.get(m.name) ?? [])
  console.log(`## Against the earlier profile\n`)
  table(
    ["", "Mutations", "Earlier, s", "Now, s", "Earlier mean, s", "Now mean, s"],
    [
      [
        "In both",
        shared.length,
        s(wall(sharedBefore)),
        s(wall(shared)),
        s(wall(sharedBefore) / shared.length),
        s(wall(shared) / shared.length),
      ],
      [
        "New",
        added.length,
        "",
        s(wall(added)),
        "",
        s(wall(added) / added.length),
      ],
      [
        "All",
        `${earlier.checked.length} then ${checked.length}`,
        s(wall(earlier.checked)),
        s(total),
        s(wall(earlier.checked) / earlier.checked.length),
        s(total / checked.length),
      ],
    ]
  )
  table(
    [
      "Projects, mutations in both",
      "Mutations",
      "Earlier mean, s",
      "Now mean, s",
      "Earlier wait after the verdict, s",
      "Now wait after the verdict, s",
    ],
    groupBy(shared, (m) => m.projects.join(", "))
      .sort((a, b) => wall(b[1]) - wall(a[1]))
      .map(([projects, group]) => {
        const earlierGroup = group.flatMap((m) => before.get(m.name) ?? [])
        /** @param {readonly Checked[]} of */
        const wait = (of) =>
          sum(
            of.map((m) => (m.runs[0] ? m.runs[0].ms - decidedMs(m.runs[0]) : 0))
          ) / of.length
        return [
          projects,
          group.length,
          s(wall(earlierGroup) / group.length),
          s(wall(group) / group.length),
          s(wait(earlierGroup)),
          s(wait(group)),
        ]
      })
  )
  const warmBefore = new Map(
    earlier.start.warm.modules.map((m) => [`${m.project} ${m.file}`, m])
  )
  table(
    ["Test file", "Project", "Earlier, s", "Now, s"],
    start.warm.modules
      .filter((m) => m.endMs !== null)
      .map((m) => {
        const was = warmBefore.get(`${m.project} ${m.file}`)
        return {
          m,
          now: m.collectMs + m.testsMs,
          then: was ? was.collectMs + was.testsMs : null,
        }
      })
      .sort((a, b) => b.now - (b.then ?? 0) - (a.now - (a.then ?? 0)))
      .slice(0, 15)
      .map(({ m, now, then }) => [
        m.file,
        m.project,
        then === null ? "new" : s(then),
        s(now),
      ])
  )
}
