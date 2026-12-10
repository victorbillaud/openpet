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
 * cancelAndHoldAtTime that only counts its calls.
 */
function fakeParam(value: number, withHold: boolean) {
  let events: Automation[] = []
  function add(automation: Automation) {
    const at = events.findIndex(({ time }) => time > automation.time)
    if (at === -1) events.push(automation)
    else events.splice(at, 0, automation)
  }
  return {
    value,
    holds: 0,
    setValueAtTime(value: number, time: number) {
      add({ ramp: false, value, time })
    },
    linearRampToValueAtTime(value: number, time: number) {
      add({ ramp: true, value, time })
    },
    cancelScheduledValues(time: number) {
      events = events.filter((automation) => automation.time < time)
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

/**
 * An AudioContext whose audio clock moves only when `advanceTo` moves it,
 * and only while it runs. Its state, latencies and timestamp can be set. It
 * keeps every node it creates, in order, and logs `suspend` and `resume`.
 * An oscillator sounds from its start until its stop, and fires `ended` when
 * the clock reaches its stop. With `withHold`, its AudioParams have a
 * cancelAndHoldAtTime, as on Chrome, and without it, they don't, as on
 * Firefox.
 */
export function fakeAudioContext(
  options: { readonly withHold?: boolean } = {}
) {
  const { withHold = false } = options
  let currentTime = 0
  let state: AudioContextState = "running"
  let suspendedAt: number | undefined
  const log: string[] = []
  const params: FakeParam[] = []
  const param = (value: number) => {
    const created = fakeParam(value, withHold)
    params.push(created)
    return created
  }
  const node = () => ({
    connected: [] as unknown[],
    connect(destination: unknown) {
      this.connected.push(destination)
    },
  })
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
    destination: node(),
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
      state = "suspended"
    },
    async resume() {
      log.push("resume")
      state = "running"
    },
  } satisfies AudioContextLike

  return {
    context,
    oscillators,
    filters,
    gains,
    log,
    /** Every cancelAndHoldAtTime call on any of its AudioParams. */
    holds: () => params.reduce((sum, { holds }) => sum + holds, 0),
    /** The audio time `suspend` was called at. */
    suspendedAt: () => suspendedAt,
    setState(next: AudioContextState) {
      state = next
    },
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
    /** What the `i`th note sounds at `time`: its gain while its oscillator sounds, else 0. */
    heard(i: number, time: number) {
      return oscillators[i]!.soundsAt(time) ? gains[i]!.gain.valueAt(time) : 0
    },
  }
}
