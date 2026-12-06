import type { ChannelMeta, Frame } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import {
  claimDefaults,
  createState,
  msToTicks,
  step,
  type Behavior,
  type Creature,
  type EngineState,
  type StepInput,
} from "../src/index.ts"

const sum: ChannelMeta = {
  range: [0, 10],
  blend: "add",
  interpolation: "linear",
}
const lid: ChannelMeta = {
  range: [0, 1],
  blend: "min",
  interpolation: "linear",
}
const gap = msToTicks(claimDefaults.gapMs, 60)

function counting(
  name: string,
  channels: Record<string, ChannelMeta>,
  write: (
    count: number,
    holding: boolean
  ) => { values: Record<string, number>; claim?: number },
  layer: { claims?: string[]; base?: true } = {}
): Behavior<number> {
  return {
    name,
    channels,
    ...layer,
    init: () => 0,
    step: (count, { holding }) => ({
      state: count + 1,
      ...write(count, holding),
    }),
  }
}

function constant(
  name: string,
  channel: string,
  meta: ChannelMeta,
  value: number
) {
  return counting(name, { [channel]: meta }, () => ({
    values: { [channel]: value },
  }))
}

function claimant(
  name: string,
  options: {
    ticks: number
    askAt?: number
    tries?: number
    value?: number
    channels?: string[]
  }
) {
  const {
    ticks,
    askAt = 0,
    tries = Infinity,
    value = 0.2,
    channels = ["body.lid"],
  } = options
  const meta = Object.fromEntries(channels.map((channel) => [channel, lid]))
  return counting(
    name,
    meta,
    (count, holding) => ({
      values: Object.fromEntries(channels.map((c) => [c, holding ? value : 1])),
      ...(!holding && count >= askAt && count < askAt + tries
        ? { claim: ticks }
        : {}),
    }),
    { claims: channels }
  )
}

function run(
  creature: Creature,
  ticks: number,
  inputs: Record<number, Partial<StepInput>> = {}
) {
  let state = createState(creature, { seed: 1, tickHz: 60 })
  const states: EngineState[] = [state]
  const frames = []
  for (let i = 0; i < ticks; i++) {
    const next = step(creature, state, {
      events: [],
      intents: [],
      shown: [],
      skippedTicks: 0,
      ...inputs[i],
    })
    frames.push(next.frame)
    state = next.state
    states.push(state)
  }
  return { frames, states }
}

const channel = (creature: Creature, name: string, ticks: number) =>
  run(creature, ticks).frames.map((frame) => frame.channels[name])

const bodyOf = (frame: Frame) =>
  Object.fromEntries(
    Object.entries(frame.channels).filter(([name]) => name.startsWith("body."))
  )

describe("blend modes", () => {
  test("add sums the proposals", () => {
    const creature = {
      behaviors: [
        constant("a", "body.x", sum, 0.25),
        constant("b", "body.x", sum, 0.5),
      ],
    }
    expect(channel(creature, "body.x", 1)).toEqual([0.75])
  })

  test("min keeps the smallest proposal", () => {
    const creature = {
      behaviors: [
        constant("a", "body.lid", lid, 0.7),
        constant("b", "body.lid", lid, 0.4),
      ],
    }
    expect(channel(creature, "body.lid", 1)).toEqual([0.4])
  })

  test("the result is clamped to the channel's range", () => {
    const narrow: ChannelMeta = {
      range: [0.2, 1],
      blend: "add",
      interpolation: "linear",
    }
    const over = {
      behaviors: [
        constant("a", "body.x", narrow, 0.75),
        constant("b", "body.x", narrow, 0.5),
      ],
    }
    const shut: ChannelMeta = {
      range: [0.2, 1],
      blend: "min",
      interpolation: "linear",
    }
    const under = { behaviors: [constant("a", "body.lid", shut, 0)] }
    expect(channel(over, "body.x", 1)).toEqual([1])
    expect(channel(under, "body.lid", 1)).toEqual([0.2])
  })

  test("a sum is the same whatever the behavior order, to the last bit", () => {
    const parts = [
      constant("a", "body.x", sum, 0.1),
      constant("b", "body.x", sum, 0.2),
      constant("c", "body.x", sum, 0.3),
    ]
    const orders = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ].map((order) =>
      JSON.stringify(run({ behaviors: order.map((i) => parts[i]!) }, 1).frames)
    )
    expect(new Set(orders).size).toBe(1)
    expect(JSON.parse(orders[0]!)[0].channels["body.x"]).toBe(0.1 + 0.2 + 0.3)
  })

  test("a channel whose writers are all frozen takes its rest value", () => {
    const meta = {
      "body.lid": lid,
      "body.x": sum,
      "body.low": {
        range: [0, 0.8],
        blend: "min",
        interpolation: "linear",
      } as const,
    }
    const writer = counting("writer", meta, () => ({
      values: { "body.lid": 1, "body.x": 0, "body.low": 0.8 },
    }))
    const { frames, states } = run(
      { behaviors: [writer, claimant("holder", { ticks: 5 })] },
      3
    )
    expect(states.map((state) => state.behaviors["writer"])).toEqual([
      0, 1, 1, 1,
    ])
    expect(frames[2]!.channels).toMatchObject({ "body.x": 0, "body.low": 0.8 })
  })
})

describe("claims", () => {
  test("the holder holds for exactly the ticks it asked for, after the tick it asked", () => {
    const seen: boolean[] = []
    const holder = claimant("holder", { askAt: 2, ticks: 3 })
    const watched: Behavior<number> = {
      ...holder,
      step: (count, input) => {
        seen.push(input.holding)
        return holder.step(count, input)
      },
    }
    run({ behaviors: [watched] }, 7)
    expect(seen).toEqual([false, false, false, true, true, true, false])
  })

  test("a claimed channel shows the holder's value", () => {
    const blink = constant("blink", "body.lid", lid, 1)
    const holder = claimant("holder", { ticks: 2, value: 0.3 })
    expect(channel({ behaviors: [blink, holder] }, "body.lid", 4)).toEqual([
      1, 0.3, 0.3, 1,
    ])
  })

  test("a claim freezes exactly the writers of its channels and leaves their state as it was", () => {
    const writer = counting(
      "writer",
      { "body.lid": lid, "body.x": sum },
      (count) => ({
        values: { "body.lid": 1, "body.x": count },
      })
    )
    const bystander = constant("bystander", "body.y", sum, 1)
    const { states } = run(
      { behaviors: [writer, bystander, claimant("holder", { ticks: 4 })] },
      6
    )
    const counts = (name: string) =>
      states.map((state) => state.behaviors[name])
    expect(counts("writer")).toEqual([0, 1, 1, 1, 1, 1, 2])
    expect(counts("bystander")).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  test("a reflex keeps stepping under a claim, and min keeps the lower of it and the holder", () => {
    const reflex = counting(
      "reflex",
      { "body.lid": lid },
      (count) => ({
        values: { "body.lid": [1, 0.6, 0.1, 0.6, 1][count % 5]! },
      }),
      { base: true }
    )
    const writer = constant("writer", "body.lid", lid, 1)
    const holder = claimant("holder", { ticks: 3, tries: 1, value: 0.3 })
    const { frames, states } = run({ behaviors: [reflex, writer, holder] }, 5)
    expect(frames.map((frame) => frame.channels["body.lid"])).toEqual([
      1, 0.3, 0.1, 0.3, 1,
    ])
    expect(states.map((state) => state.behaviors["reflex"])).toEqual([
      0, 1, 2, 3, 4, 5,
    ])
    expect(states.map((state) => state.behaviors["writer"])).toEqual([
      0, 1, 1, 1, 1, 2,
    ])
  })

  test("a held add channel sums the holder's proposal and the reflex's", () => {
    const reflex = counting(
      "reflex",
      { "body.x": sum },
      (count) => ({ values: { "body.x": count } }),
      { base: true }
    )
    const holder = counting(
      "holder",
      { "body.x": sum },
      (count, holding) => ({
        values: { "body.x": holding ? 5 : 0 },
        ...(count === 0 ? { claim: 3 } : {}),
      }),
      { claims: ["body.x"] }
    )
    expect(channel({ behaviors: [reflex, holder] }, "body.x", 5)).toEqual([
      0, 6, 7, 8, 4,
    ])
  })

  test("a claim is granted while a reflex of its channels is away from rest", () => {
    const reflex = counting(
      "reflex",
      { "body.lid": lid },
      () => ({ values: { "body.lid": 0.5 } }),
      { base: true }
    )
    const holder = claimant("holder", { ticks: 2, tries: 1, value: 0.2 })
    expect(channel({ behaviors: [reflex, holder] }, "body.lid", 4)).toEqual([
      0.5, 0.2, 0.2, 0.5,
    ])
  })

  test("a frozen writer resumes from where it stopped once the claim ends", () => {
    const writer = counting(
      "writer",
      { "body.lid": lid, "body.x": sum },
      (count) => ({
        values: { "body.lid": 1, "body.x": count },
      })
    )
    const holder = claimant("holder", { ticks: 3, tries: 1 })
    expect(channel({ behaviors: [writer, holder] }, "body.x", 7)).toEqual([
      0, 0, 0, 0, 1, 2, 3,
    ])
  })

  test("a second claimant waits for a busy group and its gap, then gets it", () => {
    const first = claimant("first", { ticks: 3, tries: 1, value: 0.2 })
    const second = claimant("second", { ticks: 2, value: 0.6 })
    expect(
      channel({ behaviors: [second, first] }, "body.lid", gap + 8)
    ).toEqual([1, ...Array(3).fill(0.2), ...Array(gap).fill(1), 0.6, 0.6, 1, 1])
  })

  test("two requests in one tick go to the lower name, even when they overlap only in part", () => {
    const alpha = claimant("alpha", {
      ticks: 2,
      value: 0.6,
      channels: ["body.lid", "body.other"],
    })
    const beta = claimant("beta", { ticks: 2, value: 0.2 })
    for (const behaviors of [
      [alpha, beta],
      [beta, alpha],
    ]) {
      expect(channel({ behaviors }, "body.lid", 3)).toEqual([1, 0.6, 0.6])
    }
  })

  test("a request is refused while a claimed channel is away from rest, then granted", () => {
    const blink = counting("blink", { "body.lid": lid }, (count) => ({
      values: { "body.lid": count < 3 ? 0.5 : 1 },
    }))
    const holder = claimant("holder", { ticks: 2, value: 0.1 })
    expect(channel({ behaviors: [blink, holder] }, "body.lid", 7)).toEqual([
      0.5, 0.5, 0.5, 1, 0.1, 0.1, 1,
    ])
  })

  test("a request waits while a writer of its channels is away from rest on any channel it writes", () => {
    const writer = counting(
      "writer",
      { "body.lid": lid, "body.x": sum },
      (count) => ({ values: { "body.lid": 1, "body.x": count < 2 ? 3 : 0 } })
    )
    const holder = claimant("holder", { ticks: 2, value: 0.1 })
    const { frames } = run({ behaviors: [writer, holder] }, 6)
    expect(frames.map(bodyOf)).toEqual([
      { "body.lid": 1, "body.x": 3 },
      { "body.lid": 1, "body.x": 3 },
      { "body.lid": 1, "body.x": 0 },
      { "body.lid": 0.1, "body.x": 0 },
      { "body.lid": 0.1, "body.x": 0 },
      { "body.lid": 1, "body.x": 0 },
    ])
  })

  test.each([
    ["clamped to rest", [-0.4]],
    ["cancelled to rest", [0.3, -0.3]],
  ])(
    "a request is refused while its channels read as rest only %s",
    (_, offsets) => {
      const mouth: ChannelMeta = {
        range: [0, 1],
        blend: "add",
        interpolation: "linear",
      }
      const writers = offsets.map((offset, i) =>
        constant(`writer${i}`, "body.mouth", mouth, offset)
      )
      const holder = counting(
        "holder",
        { "body.mouth": mouth },
        (_, holding) => ({
          values: { "body.mouth": holding ? 0.5 : 0 },
          ...(holding ? {} : { claim: 2 }),
        }),
        { claims: ["body.mouth"] }
      )
      expect(
        channel({ behaviors: [...writers, holder] }, "body.mouth", 3)
      ).toEqual([0, 0, 0])
    }
  )

  test("a held channel takes only its holder's value, even when another holder writes it", () => {
    const a = counting(
      "a",
      { "body.lid": lid, "body.x": sum },
      (_, holding) => ({
        values: { "body.lid": holding ? 0.2 : 1, "body.x": holding ? 0.25 : 0 },
        ...(holding ? {} : { claim: 3 }),
      }),
      { claims: ["body.lid"] }
    )
    const b = counting(
      "b",
      { "body.x": sum },
      (_, holding) => ({
        values: { "body.x": holding ? 0.5 : 0 },
        ...(holding ? {} : { claim: 3 }),
      }),
      { claims: ["body.x"] }
    )
    const { frames } = run({ behaviors: [a, b] }, 3)
    expect(frames.map(bodyOf)).toEqual([
      { "body.lid": 1, "body.x": 0 },
      { "body.lid": 0.2, "body.x": 0.5 },
      { "body.lid": 0.2, "body.x": 0.5 },
    ])
  })

  describe("the gap after a release", () => {
    const held = (values: (number | undefined)[], value = 0.2) =>
      values.flatMap((v, tick) => (v === value ? [tick] : []))

    test("refuses the holder's requests until the claim's last held tick plus the gap", () => {
      const holder = claimant("holder", { ticks: 2 })
      const values = channel({ behaviors: [holder] }, "body.lid", gap + 6)
      expect(held(values)).toEqual([1, 2, gap + 3, gap + 4])
    })

    test("refuses another behavior's claim on a shared channel, also on the last held tick", () => {
      const first = counting(
        "first",
        { "body.lid": lid },
        (count, holding) => ({
          values: { "body.lid": holding && count < 3 ? 0.2 : 1 },
          ...(count === 0 ? { claim: 3 } : {}),
        }),
        { claims: ["body.lid"] }
      )
      const second = counting(
        "second",
        { "body.lid": lid },
        (_, holding) => ({
          values: { "body.lid": holding ? 0.6 : 1 },
          ...(holding ? {} : { claim: 1 }),
        }),
        { base: true, claims: ["body.lid"] }
      )
      const values = channel(
        { behaviors: [first, second] },
        "body.lid",
        gap + 6
      )
      expect(held(values, 0.6)[0]).toBe(3 + gap + 1)
    })

    test("leaves a claim on a disjoint group alone", () => {
      const first = claimant("first", { ticks: 2, tries: 1 })
      const other = claimant("other", {
        ticks: 2,
        askAt: 2,
        tries: 1,
        channels: ["body.other"],
      })
      const values = channel({ behaviors: [first, other] }, "body.other", 6)
      expect(held(values)).toEqual([3, 4])
    })

    test("counts a skipped gap", () => {
      const holder = claimant("holder", { ticks: 2 })
      const { frames } = run({ behaviors: [holder] }, 5, {
        3: { skippedTicks: gap - 1 },
      })
      expect(held(frames.map((frame) => frame.channels["body.lid"]))).toEqual([
        1, 2, 4,
      ])
    })

    test("outlasts session.start", () => {
      const holder = claimant("holder", { ticks: 2 })
      const { frames } = run({ behaviors: [holder] }, gap + 6, {
        3: { events: [{ type: "session.start" }] },
      })
      expect(held(frames.map((frame) => frame.channels["body.lid"]))).toEqual([
        1,
        2,
        gap + 3,
        gap + 4,
      ])
    })
  })

  test("a behavior named __proto__ holds its claim", () => {
    const holder = claimant("__proto__", { ticks: 2 })
    expect(channel({ behaviors: [holder] }, "body.lid", 4)).toEqual([
      1, 0.2, 0.2, 1,
    ])
  })

  test.each([
    ["a behavior that claims nothing", undefined, 2, /claims nothing/],
    ["zero ticks", ["body.lid"], 0, /whole number of ticks/],
    ["a fraction of a tick", ["body.lid"], 1.5, /whole number of ticks/],
  ])("a request from %s is rejected", (_, claims, ticks, message) => {
    const asker = counting(
      "asker",
      { "body.lid": lid },
      () => ({ values: { "body.lid": 1 }, claim: ticks }),
      claims ? { claims } : {}
    )
    expect(() => run({ behaviors: [asker] }, 1)).toThrow(message)
  })

  test("a request while holding is rejected", () => {
    const greedy = counting(
      "greedy",
      { "body.lid": lid },
      () => ({ values: { "body.lid": 1 }, claim: 3 }),
      { claims: ["body.lid"] }
    )
    expect(() => run({ behaviors: [greedy] }, 2)).toThrow(/greedy.*holding/)
  })
})

describe("creating a creature", () => {
  const create = (behaviors: Behavior[]) =>
    createState({ behaviors }, { seed: 1, tickHz: 60 })

  test("accepts several writers of one channel that agree on its metadata", () => {
    expect(() =>
      create([
        constant("a", "body.x", sum, 0),
        constant("b", "body.x", { ...sum }, 0),
      ])
    ).not.toThrow()
  })

  test.each([
    ["range", { range: [0, 5], blend: "add", interpolation: "linear" }],
    ["blend mode", { range: [0, 10], blend: "min", interpolation: "linear" }],
  ] as const)(
    "rejects two writers that disagree on the %s, in either order, even with an empty name",
    (_, other) => {
      const first = constant("", "body.x", sum, 0)
      const second = constant("z", "body.x", other, 0)
      expect(() => create([first, second])).toThrow(/body.x/)
      expect(() => create([second, first])).toThrow(/body.x/)
    }
  )

  test("rejects a claim on a channel the behavior doesn't write", () => {
    const stray = counting(
      "stray",
      { "body.lid": lid },
      () => ({ values: {} }),
      {
        claims: ["body.other"],
      }
    )
    expect(() => create([stray])).toThrow(/stray claims body.other/)
  })

  test("accepts a claim on a channel a reflex writes", () => {
    const blink = counting(
      "blink",
      { "body.lid": lid },
      () => ({ values: {} }),
      {
        base: true,
      }
    )
    expect(() => create([blink, claimant("yawn", { ticks: 2 })])).not.toThrow()
  })

  test("accepts an overlay on a reflex's channel", () => {
    const breath: ChannelMeta = {
      range: [0, 2],
      blend: "add",
      interpolation: "linear",
    }
    const base = counting(
      "breathing",
      { "body.breath": breath },
      () => ({ values: {} }),
      {
        base: true,
      }
    )
    expect(() =>
      create([base, constant("sigh", "body.breath", breath, 0)])
    ).not.toThrow()
  })
})
