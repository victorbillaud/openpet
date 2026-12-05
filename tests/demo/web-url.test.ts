import { describe, expect, test } from "vitest"
import { formatSession, isSeed, parseSession } from "../../demos/web/url.ts"

const fixtures = ["error-streak", "feel-tags"]
const parse = (search: string) => parseSession(search, fixtures, () => 1234)

describe("the web demo's URL", () => {
  test("plays a known replay at its seed", () => {
    expect(parse("?seed=42&replay=error-streak")).toEqual({
      session: { scenario: "error-streak", seed: 42 },
    })
  })

  test("defaults a replay to seed 7 and live to a random seed", () => {
    expect(parse("?replay=feel-tags")).toEqual({
      session: { scenario: "feel-tags", seed: 7 },
    })
    expect(parse("")).toEqual({ session: { seed: 1234 } })
  })

  test("goes live on an unknown replay and names it", () => {
    expect(parse("?replay=nope")).toEqual({
      session: { seed: 1234 },
      unknownReplay: "nope",
    })
    expect(parse("?replay=nope&seed=3")).toEqual({
      session: { seed: 3 },
      unknownReplay: "nope",
    })
  })

  test("falls back to the default seed for anything but a signed 32-bit integer", () => {
    for (const seed of ["", "x", "1.5", "2147483648", "-2147483649", "7abc"]) {
      expect(
        parse(`?replay=error-streak&seed=${seed}`).session.seed,
        seed
      ).toBe(7)
    }
    expect(parse("?replay=error-streak&seed=2147483647").session.seed).toBe(
      2147483647
    )
    expect(parse("?replay=error-streak&seed=-2147483648").session.seed).toBe(
      -2147483648
    )
  })

  test("tells a seed by the same rule", () => {
    expect(isSeed(0)).toBe(true)
    expect(isSeed(-2147483648)).toBe(true)
    expect(isSeed(2147483648)).toBe(false)
    expect(isSeed(1.5)).toBe(false)
    expect(isSeed(Number.NaN)).toBe(false)
  })

  test("reads back every session it writes", () => {
    for (const session of [
      { seed: 7 },
      { seed: -2147483648 },
      { scenario: "error-streak", seed: 0 },
      { scenario: "feel-tags", seed: 2147483647 },
    ]) {
      expect(parse(formatSession(session))).toEqual({ session })
    }
  })

  test("writes the seed before the replay", () => {
    expect(formatSession({ scenario: "error-streak", seed: 7 })).toBe(
      "?seed=7&replay=error-streak"
    )
    expect(formatSession({ seed: 9 })).toBe("?seed=9")
  })
})
