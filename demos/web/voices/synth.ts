import type { Syllable } from "@openpet/contract"

export type Knobs = Readonly<Record<string, number>>
type Feeling = { energy: number; pleasantness: number }

interface Tone {
  hz: number
  rate: number
  energy: number
  warmth: number
  accent: boolean
  fall: number
}

type Sample = (seconds: number, progress: number) => number

interface Voice<K extends Knobs> {
  name: string
  color: string
  personality: string
  feeling: string
  technique: string
  baseHz: number
  knobs: K
  sound: (tone: Tone, knobs: K) => Sample
}

function voice<K extends Knobs>(design: Voice<K>): Voice<Knobs> {
  return {
    ...design,
    sound: (tone, knobs) => design.sound(tone, { ...design.knobs, ...knobs }),
  }
}

const tau = 2 * Math.PI
const { sin, exp } = Math
const ratio = (steps: number) => 2 ** (steps / 12)

const mallow = voice({
  name: "Mallow",
  color: "#b75031",
  personality: "A pocket fox hums into the cuff of your sleeve.",
  feeling:
    "Energy quickens the purr. A good mood fills out the hum and softens the fall.",
  technique: "Additive purr",
  baseHz: 310,
  knobs: { roundness: 0.62, scoop: 0.64, purr: 0.4 },
  sound(
    { hz, rate, warmth, energy, accent, fall },
    { roundness, scoop, purr }
  ) {
    let phase = 0
    return (t, u) => {
      const trill = sin(tau * (18 + 5 * energy) * t)
      const arch = sin(Math.PI * u ** 0.73)
      const bend = scoop * ((accent ? 2 : 1) * arch - 3 * exp(-65 * t))
      phase +=
        ((tau * hz) / rate) * ratio(bend - fall * u * u + 0.16 * purr * trill)
      const open = arch * (1 - 0.75 * roundness) * (1 + 0.22 * energy)
      const hum =
        sin(phase) +
        (0.18 + 0.42 * warmth + open) * sin(2 * phase) +
        (0.09 + 0.4 * purr) * (1 - arch) * sin(0.5 * phase)
      const fuzz =
        open * ((0.7 - 0.28 * warmth) * sin(3 * phase) + 0.2 * sin(4 * phase))
      return (hum + fuzz) * (1 + 0.25 * purr * trill)
    }
  },
})

const puddle = voice({
  name: "Puddle",
  color: "#267481",
  personality: "A pond sprite blows two bubbles for every good idea.",
  feeling:
    "Energy brings the bubbles closer together. The second rises with delight or sinks with doubt.",
  technique: "Paired water drops",
  baseHz: 405,
  knobs: { buoyancy: 0.62, twin: 0.55, depth: 0.46 },
  sound({ hz, rate, warmth, energy, accent, fall }, { buoyancy, twin, depth }) {
    let first = 0
    let second = 0
    return (t, u) => {
      const rise = 0.65 + 0.68 * buoyancy * (1 - exp(-55 * t))
      const speed = ((tau * hz) / rate) * ratio(-fall * u) * (1.2 - 0.5 * depth)
      first += speed * rise
      const delay = u - (0.46 - 0.1 * energy)
      second += speed * (0.8 + 0.53 * warmth + 0.34 * delay)
      const reply = Math.max(0, delay)
      return (
        sin(first) * exp(-3.7 * u) +
        twin * (accent ? 1.4 : 1) * sin(second) * 9 * reply * exp(-5 * reply)
      )
    }
  },
})

const balsa = voice({
  name: "Balsa",
  color: "#936412",
  personality: "A busy dormouse taps out a tune on an acorn shell.",
  feeling:
    "Energy sharpens the tap. The shell rings warmly when pleased and goes dull when weary.",
  technique: "Struck wood",
  baseHz: 333,
  knobs: { hollowness: 0.58, mallet: 0.4, sustain: 0.48 },
  sound(
    { hz, rate, warmth, energy, accent, fall },
    { hollowness, mallet, sustain }
  ) {
    let phase = 0
    const strike = (0.15 + mallet) * (1 + 0.4 * energy) * (accent ? 1.4 : 1)
    const decay = 3.6 - 2 * sustain - warmth
    return (t, u) => {
      phase += ((tau * hz) / rate) * ratio(1.7 * exp(-100 * t) - fall * u)
      const shell = sin(phase * (2.03 + 0.7 * hollowness)) * exp(-29 * t)
      const tap = sin(phase * 4.18) * exp(-77 * t)
      return sin(phase) * exp(-decay * u) + strike * (shell + 0.48 * tap)
    }
  },
})

const wisp = voice({
  name: "Wisp",
  color: "#407452",
  personality: "A shy reed bird whistles through a curled leaf.",
  feeling:
    "Energy speeds up the flutter. The whistle steadies with delight or trails off in a sigh.",
  technique: "Breath & whistle",
  baseHz: 478,
  knobs: { air: 0.32, vibrato: 0.54, reed: 0.34 },
  sound({ hz, rate, warmth, energy, accent, fall }, { air, vibrato, reed }) {
    let seed = Math.round(hz * 1000)
    let phase = 0
    let wind = 0
    let previous = 0
    const radius = exp((-tau * 170) / rate)
    const pole = 2 * radius * Math.cos((tau * (950 + 700 * reed)) / rate)
    return (t, u) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const noise = seed / 2 ** 31 - 1
      const puff = pole * wind - radius * radius * previous + noise
      previous = wind
      wind = puff
      const flutter = sin(tau * (7.5 + 2.8 * energy) * t) * (1 - 0.6 * warmth)
      const bend = vibrato * flutter + (accent ? 1.6 : 0.7) * sin(Math.PI * u)
      phase += ((tau * hz) / rate) * ratio(bend - fall * u * u)
      const breath =
        puff * air * (rate / 48000) ** -1.5 * (0.011 + 0.038 * exp(-80 * t))
      const whistle = sin(phase) + 0.32 * reed * sin(phase * 3)
      return (
        breath + whistle * (1 - exp(-90 * t)) * (1 - 0.45 * (1 - warmth) * u)
      )
    }
  },
})

const moth = voice({
  name: "Moth",
  color: "#865184",
  personality: "A velvet moth flaps a tiny chord into the room.",
  feeling:
    "Energy speeds up the wings. Every other note rises with delight or droops in a sulk.",
  technique: "Windowed grains",
  baseHz: 295,
  knobs: { flutter: 0.49, spread: 0.72, overlap: 0.52 },
  sound({ hz, warmth, energy, accent, fall }, { flutter, spread, overlap }) {
    const pulse = 14 + 17 * flutter + 5 * energy
    const width = 1.05 + 0.95 * overlap
    const interval = spread * (10 * warmth - 3)
    return (t, u) => {
      const beat = t * pulse + 0.35
      const current = Math.floor(beat)
      let sum = 0
      for (let wing = Math.max(0, current - 1); wing <= current; wing++) {
        const age = beat - wing
        if (age >= width) continue
        const pitch = (wing % 2 ? interval : 0) - fall * u * 0.5
        const phase = (tau * hz * ratio(pitch) * age) / pulse
        const grain = sin(phase) + (accent ? 0.38 : 0.18) * sin(phase * 2)
        sum += sin((Math.PI * age) / width) ** 2 * grain
      }
      return sum
    }
  },
})

const bobbin = voice({
  name: "Bobbin",
  color: "#505ea1",
  personality: "A wind-up radio rewinds each chirp before letting go.",
  feeling:
    "Energy brightens the buzz. Good news pulls it into tune. Bad news lets the motor sag.",
  technique: "FM & tape wobble",
  baseHz: 254,
  knobs: { spring: 0.58, wobble: 0.3, rewind: 0.63 },
  sound(
    { hz, rate, warmth, energy, accent, fall },
    { spring, wobble, rewind }
  ) {
    let phase = 0
    const depth = (0.18 + 1.1 * spring) * (1 + 0.35 * energy)
    return (t, u) => {
      const motor = wobble * (sin(tau * 8 * t) + 0.25 * sin(tau * 26 * t))
      const slide = 5 * rewind * (u - 0.6) + motor - fall * u * u
      phase += ((tau * hz) / rate) * ratio(slide)
      const modulator = sin(phase * (2 + 0.08 * (1 - warmth)))
      const index = depth * (0.3 + (accent ? 1.4 : 1) * u)
      return sin(phase + index * modulator) * (1 - rewind * (1 - u))
    }
  },
})

export const voices = [mallow, puddle, balsa, wisp, moth, bobbin]

export function synthesize(
  samples: Float32Array,
  rate: number,
  voice: Voice<Knobs>,
  knobs: Knobs,
  { role, pitchStep }: Syllable,
  { energy, pleasantness }: Feeling
) {
  const accent = role === "emphasized"
  const sample = voice.sound(
    {
      hz: voice.baseHz * ratio(pitchStep + 3.5 * energy + 1.4 * pleasantness),
      rate,
      energy,
      accent,
      warmth: (1 + pleasantness) / 2,
      fall: (role === "ending" ? 3.6 : 1) * (1 - 0.85 * pleasantness),
    },
    knobs
  )
  const attack = rate * (0.009 - 0.003 * energy)
  const release = rate * (role === "ending" ? 0.048 : 0.026)
  const last = samples.length - 1
  let sum = 0
  let peak = 0
  for (let i = 0; i <= last; i++) {
    const edge = Math.min(1, i / attack, (last - i) / release)
    const value = sample(i / rate, i / last) * edge * edge * (3 - 2 * edge)
    sum += value * value
    peak = Math.max(peak, Math.abs(value))
    samples[i] = value
  }
  const rms = Math.sqrt(sum / samples.length)
  const level = (accent ? 0.07 : 0.055) * 2 ** (energy / 2)
  const gain = Math.min(level / rms, 0.32 / peak)
  for (let i = 0; i <= last; i++) samples[i] = samples[i]! * gain
}
