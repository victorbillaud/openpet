import type { AudioContextLike } from "../src/index.ts"

interface Automation {
  readonly ramp: boolean
  readonly value: number
  readonly time: number
}

/**
 * An AudioParam that keeps its automation events and tells its value at any
 * time, as the Web Audio spec defines setValueAtTime,
 * linearRampToValueAtTime and cancelScheduledValues. Before its first event
 * it holds `value`. With `withHold`, as on Chrome, it has a
 * cancelAndHoldAtTime that only counts its calls. It calls `called` after
 * each automation call.
 */
function fakeParam(value: number, withHold: boolean, called: () => void) {
  let events: Automation[] = []
  function add(automation: Automation) {
    const at = events.findIndex(({ time }) => time > automation.time)
    if (at === -1) events.push(automation)
    else events.splice(at, 0, automation)
    called()
  }
  return {
    value,
    holds: 0,
    cancels: 0,
    setValueAtTime(value: number, time: number) {
      add({ ramp: false, value, time })
    },
    linearRampToValueAtTime(value: number, time: number) {
      add({ ramp: true, value, time })
    },
    cancelScheduledValues(this: { cancels: number }, time: number) {
      this.cancels++
      events = events.filter((automation) => automation.time < time)
      called()
    },
    ...(withHold && {
      cancelAndHoldAtTime(this: { holds: number }) {
        this.holds++
      },
    }),
    valueAt(time: number) {
      const before = events
        .filter((automation) => automation.time <= time)
        .at(-1)
      if (!before) return this.value
      const after = events.find((automation) => automation.time > time)
      if (!after?.ramp) return before.value
      const progress = (time - before.time) / (after.time - before.time)
      return before.value + (after.value - before.value) * progress
    },
  }
}

export type FakeParam = ReturnType<typeof fakeParam>

interface FakeNode {
  readonly connected: FakeNode[]
  readonly gain?: FakeParam
}

/**
 * An AudioContext whose audio clock moves only when `advanceTo` moves it,
 * and only while it runs. Its state, latencies and timestamp can be set. It
 * keeps every node it creates, in order, and logs `suspend` and `resume`.
 * It fires `statechange` on every change of state.
 * An oscillator sounds from its start until its stop, and fires `ended` when
 * the clock reaches its stop. With `withHold`, its AudioParams have a
 * cancelAndHoldAtTime, as on Chrome, and without it, they don't, as on
 * Firefox. The audio thread can render a block between any two automation
 * calls, so after each one it keeps every note's level in `renders`, at
 * `renderAheadS` past the current time: the audio thread can have rendered
 * past the `currentTime` a page reads, as Chrome 158 did by about 6 ms.
 */
export function fakeAudioContext(
  options: { readonly withHold?: boolean; readonly renderAheadS?: number } = {}
) {
  const { withHold = false, renderAheadS = 0 } = options
  let currentTime = 0
  let state: AudioContextState = "running"
  let suspendedAt: number | undefined
  const log: string[] = []
  const stateListeners = new Set<() => void>()
  const params: FakeParam[] = []
  const renders: number[][] = []
  const param = (value: number) => {
    const created = fakeParam(value, withHold, () =>
      renders.push(
        oscillators.map((_, i) => heard(i, currentTime + renderAheadS))
      )
    )
    params.push(created)
    return created
  }
  const node = () => ({
    connected: [] as FakeNode[],
    connect(destination: object) {
      this.connected.push(destination as FakeNode)
    },
  })
  const destination = node()
  const oscillators: ReturnType<typeof oscillator>[] = []
  const filters: ReturnType<typeof filter>[] = []
  const gains: ReturnType<typeof gain>[] = []

  function oscillator() {
    const listeners: (() => void)[] = []
    return {
      ...node(),
      type: "sine",
      frequency: param(440),
      startTime: undefined as number | undefined,
      stopTime: undefined as number | undefined,
      ended: false,
      start(when: number) {
        this.startTime = when
      },
      stop(when: number) {
        this.stopTime = when
      },
      addEventListener(_type: "ended", listener: () => void) {
        listeners.push(listener)
      },
      fireEnded() {
        this.ended = true
        for (const listener of listeners) listener()
      },
      /** Whether it sounds at `time`. */
      soundsAt(time: number) {
        return (
          this.startTime !== undefined &&
          time >= this.startTime &&
          (this.stopTime === undefined || time < this.stopTime)
        )
      },
    }
  }
  function filter() {
    return { ...node(), type: "peaking", frequency: param(350), Q: param(1) }
  }
  function gain() {
    return { ...node(), gain: param(1) }
  }

  function enter(next: AudioContextState) {
    if (next === state) return
    state = next
    for (const listener of [...stateListeners]) listener()
  }

  /**
   * What the `i`th note sounds at `time`: while its oscillator sounds, the
   * product of the gains on its way to the destination, else 0.
   */
  function heard(i: number, time: number) {
    const sound = oscillators[i]!
    if (!sound.soundsAt(time)) return 0
    let level = 1
    let next = sound.connected[0]
    while (next !== destination) {
      if (next === undefined) return 0
      level *= next.gain?.valueAt(time) ?? 1
      next = next.connected[0]
    }
    return level
  }

  const context = {
    get state() {
      return state
    },
    get currentTime() {
      return currentTime
    },
    baseLatency: 0.005,
    outputLatency: 0.02 as number | undefined,
    getOutputTimestamp() {
      return { contextTime: currentTime - 0.02, performanceTime: 1000 }
    },
    destination,
    createOscillator() {
      const created = oscillator()
      oscillators.push(created)
      return created
    },
    createBiquadFilter() {
      const created = filter()
      filters.push(created)
      return created
    },
    createGain() {
      const created = gain()
      gains.push(created)
      return created
    },
    async suspend() {
      log.push("suspend")
      suspendedAt = currentTime
      enter("suspended")
    },
    async resume() {
      log.push("resume")
      enter("running")
    },
    addEventListener(_type: "statechange", listener: () => void) {
      stateListeners.add(listener)
    },
    removeEventListener(_type: "statechange", listener: () => void) {
      stateListeners.delete(listener)
    },
  } satisfies AudioContextLike

  return {
    context,
    oscillators,
    filters,
    gains,
    log,
    renders,
    /** Every cancelAndHoldAtTime call on any of its AudioParams. */
    holds: () => params.reduce((sum, { holds }) => sum + holds, 0),
    /** Every cancelScheduledValues call on any of its AudioParams. */
    cancels: () => params.reduce((sum, { cancels }) => sum + cancels, 0),
    /** The audio time `suspend` was called at. */
    suspendedAt: () => suspendedAt,
    /** Moves the context to `next`, firing `statechange` if it changes. */
    setState: enter,
    /**
     * Moves the audio clock to `time` if the context runs, and fires `ended`
     * for each oscillator stopped by then.
     */
    advanceTo(time: number) {
      if (state === "running") currentTime = time
      for (const created of oscillators) {
        const { stopTime, ended } = created
        if (!ended && stopTime !== undefined && stopTime <= currentTime) {
          created.fireEnded()
        }
      }
    },
    heard,
  }
}
