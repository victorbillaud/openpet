import { expect, test } from "vitest"
import { attentionDefaults, type AttentionTarget } from "../src/index.ts"
import {
  at,
  creatureWith,
  minHold,
  maxHold,
  run,
  ticks,
  type Tick,
} from "./attention-probe.ts"

const creature = creatureWith({}, { look: ["user", "work", "away"] })
const ask = (target: AttentionTarget): Tick => ({
  intents: [{ verb: "look", target }],
})
const speaking = { shown: [{ units: 1, ended: false }] }
const end = { shown: [{ units: 0, ended: true }] }
const turn = { events: [at("turn.started")] }
const approval = { events: [at("approval.requested")] }
const attention = (log: Record<number, Tick>, total = 1200) =>
  run(creature, total, log).states.map((state) => state.attention)
const allowance = ticks(15_000)

test("away blocks approvals and user looks, including waiting ones, but keeps work and drops intents under approval", () => {
  const all = attention({
    0: turn,
    1: ask("user"),
    2: { presence: "away" },
    200: ask("user"),
    400: approval,
    500: ask("away"),
    700: { presence: "unsure" },
  })
  expect(all[2]!.asked).toBeUndefined()
  expect(all.slice(0, 700).some(({ look }) => look.target === "user")).toBe(
    false
  )
  expect(all.slice(minHold, 700).every(({ look }) => look.rule === 3)).toBe(
    true
  )
  expect(all.slice(700 + minHold).every(({ look }) => look.rule === 1)).toBe(
    true
  )
})

test("leaving ends a user intent after the minimum", () => {
  const all = attention({ 0: ask("user"), [minHold + 1]: { presence: "away" } })
  expect(all[minHold * 2 - 1]!.look.target).toBe("user")
  expect(all[minHold * 2]!.look.target).toBe("away")
})

test.each(["here", "unsure"] as const)(
  "away holds one look through a gap and pays it on return to %s",
  (presence) => {
    const all = attention({
      0: turn,
      200: { presence: "away", events: [at("turn.ended")] },
      400: { skippedTicks: 2000, presence },
    })
    expect(all[399]!.owed).toBe(true)
    expect(all[400]!.look).toMatchObject({ target: "user", rule: 4 })
    expect(all[400 + maxHold]!.look.target).toBe("away")
    expect(all[400]!.owed).toBeUndefined()
  }
)

test("the first look during plain text faces the user, with breaks, even without babble or a turn", () => {
  const all = attention({ 0: speaking }, 3600)
  const looks = all.filter(({ look }) => look.rule === 6)
  expect(looks[0]!.look).toMatchObject({ target: "user", since: minHold })
  const direct = looks.filter(({ look }) => look.target === "user").length
  expect(direct).toBeGreaterThan(all.length / 2)
  expect(direct).toBeLessThan(looks.length)
  expect(all.at(-1)!.engagement).toBe(allowance)
})

test("speech beats the open turn, yields to a look and an approval, then resumes", () => {
  const all = attention(
    {
      0: turn,
      300: speaking,
      600: ask("work"),
      900: approval,
      1200: { events: [at("approval.granted")] },
      1500: end,
    },
    1800
  )
  expect(
    [200, 500, 600 + minHold, 1100, 1400, 1700].map((t) => all[t]!.look.rule)
  ).toEqual([3, 6, 2, 1, 6, 3])
  expect(all[1700]!.owed).toBe(true)
})

test("an end owes one look, even for text shown all at once and while away", () => {
  const all = attention({
    0: { presence: "away", shown: [{ units: 8, ended: true }] },
    400: { presence: "here" },
  })
  expect(all[399]!.owed).toBe(true)
  expect(all.slice(400).some(({ look }) => look.rule === 4)).toBe(true)
  expect(attention({ 0: end }).some(({ look }) => look.rule === 4)).toBe(false)
})

test("a gap preserves open text until its end, a cut never earns a look", () => {
  for (const cut of [
    { interrupted: true } as const,
    { events: [at("session.start")] },
    { skippedTicks: 1000, ...end },
  ]) {
    const all = attention({
      0: speaking,
      100: { skippedTicks: 1000 },
      200: cut,
    })
    expect(all[100]!.speaking).toBe(true)
    expect(all[200]!.speaking).toBe(false)
    expect(all[200]!.owed).toBeUndefined()
  }
})

test("only cumulative scheduled user ticks spend engagement, and lapse releases the intent after its minimum", () => {
  expect(attentionDefaults.noContactTimeoutMs).toBe(15_000)
  const dense: Record<number, Tick> = {}
  for (let t = 0; t < 5000; t++) dense[t] = ask("user")
  const all = attention(dense, 5000)
  let spent = 0
  for (const { look, engagement } of all) {
    if (look.target === "user") spent++
    expect(engagement).toBe(Math.max(0, allowance - spent))
  }
  expect(spent).toBeGreaterThanOrEqual(allowance)
  expect(spent).toBeLessThan(allowance + minHold)
  expect(all.at(-1)!.look.target).toBe("away")
})

test("only entering here, Stop and a new root start renew engagement", () => {
  const all = attention({
    0: { presence: "here", ...turn },
    100: ask("user"),
    200: speaking,
    210: speaking,
    220: { ...turn, presence: "here" },
    230: { events: [{ type: "turn.started", agent: "sub", id: "child" }] },
    240: approval,
    260: { skippedTicks: 500 },
    270: { events: [at("session.start")] },
    280: { presence: "away" },
    290: { presence: "unsure" },
  })
  const left = all[199]!.engagement
  expect(left).toBeLessThan(allowance)
  expect(all.slice(200, 270).every((a) => a.engagement === left)).toBe(true)
  expect(all[290]!.engagement).toBeLessThanOrEqual(left)
  for (const connection of [
    { presence: "here" } as const,
    { interrupted: true } as const,
    turn,
  ]) {
    const renewed = attention({
      0: ask("user"),
      300: approval,
      600: connection,
    })
    expect(renewed[599]!.engagement).toBeLessThan(allowance)
    expect(renewed[600]!.engagement).toBe(allowance)
  }
})

test("speaking can look after lapse, but waits for availability, and never reconnects", () => {
  const dense: Record<number, Tick> = {}
  for (let tick = 0; tick < 3000; tick++) dense[tick] = ask("user")
  const all = attention(
    {
      ...dense,
      3000: { presence: "away", ...speaking },
      3400: { presence: "unsure" },
      3800: speaking,
    },
    4000
  )
  expect(all[2999]!.engagement).toBe(0)
  expect(all.slice(3000, 3400).every((a) => a.look.target === "away")).toBe(
    true
  )
  expect(
    all.slice(3400).some((a) => a.look.rule === 6 && a.look.target === "user")
  ).toBe(true)
  expect(all.at(-1)!.engagement).toBe(0)
})

test("an open approval and a gap spend no user ticks", () => {
  const all = attention({ 0: approval, 200: { skippedTicks: 10000 } })
  expect(all.at(-1)!.engagement).toBe(allowance)
})

test("an end and a new text on the same tick keep the look due until both finish", () => {
  const all = attention({
    0: speaking,
    100: { shown: [...end.shown, ...speaking.shown] },
    400: end,
  })
  expect(all[350]).toMatchObject({ speaking: true, owed: true })
  expect(all[700]!.speaking).toBe(false)
  expect(all[700]!.owed).toBeUndefined()
})

test("speech waits for an approval even when both want the user", () => {
  const all = attention({ 0: { ...approval, ...speaking }, 300: ask("work") })
  expect(all.slice(minHold).every((a) => a.look.rule === 1)).toBe(true)
})

test("ending a text while already facing the user pays the debt once", () => {
  const all = attention({ 0: speaking, [minHold + 1]: end })
  expect(all[minHold]!.look.target).toBe("user")
  expect(all.slice(minHold).filter((a) => a.look.rule === 4)).toHaveLength(0)
  expect(all.at(-1)!.owed).toBeUndefined()
})

test("a text that ends in a skipped gap owes no look on return", () => {
  const all = attention({
    0: { presence: "away", ...speaking },
    300: { skippedTicks: 1000, ...end },
    500: { presence: "here" },
  })
  expect(all[300]!.owed).toBeUndefined()
  expect(all.every(({ look }) => look.target === "away")).toBe(true)
})

test("only a user look still current on wake can pay a debt saved while away", () => {
  const away = {
    0: speaking,
    [minHold + 1]: { presence: "away", ...end },
  } satisfies Record<number, Tick>
  const back = minHold + 4
  const before = attention(away, back).at(-1)!
  expect(before.owed).toBe(true)
  expect(before.look.target).toBe("user")
  const onReturn = (lived: number) =>
    attention(
      {
        ...away,
        [back]: { presence: "here", skippedTicks: lived - back },
      },
      back + 1
    )[back]!
  const current = onReturn(before.look.until - 1)
  expect(current.owed).toBeUndefined()
  expect(current.look.target).toBe("away")
  for (const lived of [before.look.until, before.look.until + maxHold]) {
    const expired = onReturn(lived)
    expect(expired.owed).toBeUndefined()
    expect(expired.look).toMatchObject({
      target: "user",
      rule: 4,
      since: lived,
    })
  }
})

test("work requested after a text end cannot bring back a paid look", () => {
  const log = {
    0: speaking,
    [minHold + 1]: end,
    [minHold + 2]: ask("work"),
  }
  const replaced = 2 * minHold
  const all = attention(log)
  expect(all[replaced - 1]).toMatchObject({
    owed: true,
    look: { target: "user" },
  })
  expect(all[replaced]!.look).toMatchObject({ target: "work", rule: 2 })
  expect(all[replaced]!.owed).toBeUndefined()
  expect(all.slice(replaced).some(({ look }) => look.target === "user")).toBe(
    false
  )
  for (const higher of [turn, speaking, { presence: "away" } as const]) {
    const waiting = attention({ ...log, [replaced]: higher }, replaced + 1)
    expect(waiting[replaced]!.owed).toBe(true)
  }
})
