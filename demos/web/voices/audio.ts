import type { Renderer, Syllable } from "@openpet/contract"
import {
  createWebAudioRenderer,
  type ScheduledSound,
} from "@openpet/renderer-web-audio"
import type { Pins } from "../listen/tuning.ts"
import { synthesize, type Knobs, type voices } from "./synth.ts"

// As in the reference output, the audio thread may have rendered past currentTime.
const fadeLeadS = 0.02

export interface Settings {
  voice: (typeof voices)[number]
  knobs: Knobs
  pins: Pins
}

export function sketchAudio(
  context: AudioContext,
  settings: () => Settings
): Renderer & { stop(): void } {
  const live = new Set<ScheduledSound>()
  let syllableBeingRendered: Syllable
  let energy: number
  let pleasantness: number

  const renderer = createWebAudioRenderer({
    output: {
      get state() {
        return context.state === "running" ? "running" : "suspended"
      },
      get currentTime() {
        return context.currentTime
      },
      get baseLatency() {
        return context.baseLatency
      },
      get outputLatency() {
        return context.outputLatency
      },
      getOutputTimestamp: () => context.getOutputTimestamp?.() ?? {},
      schedule({ startS, lengthS }) {
        const { voice, knobs, pins } = settings()
        const rate = context.sampleRate
        const buffer = context.createBuffer(1, Math.round(lengthS * rate), rate)
        synthesize(
          buffer.getChannelData(0),
          rate,
          voice,
          knobs,
          syllableBeingRendered,
          {
            energy: pins["affect.energy"] ?? energy,
            pleasantness: pins["affect.pleasantness"] ?? pleasantness,
          }
        )
        const source = context.createBufferSource()
        source.buffer = buffer
        const fader = context.createGain()
        source.connect(fader).connect(context.destination)
        const start = Math.max(startS, context.currentTime + fadeLeadS)
        source.start(start)
        const sound: ScheduledSound = {
          stop() {
            if (context.currentTime + fadeLeadS > start)
              return sound.fade(0.015)
            if (live.delete(sound)) source.stop()
          },
          fade(seconds) {
            if (!live.delete(sound)) return
            const from = context.currentTime + fadeLeadS
            const end = Math.min(from + seconds, start + buffer.duration)
            if (from >= end) return
            fader.gain.setValueAtTime(1, from)
            fader.gain.linearRampToValueAtTime(0, end)
            source.stop(end)
          },
        }
        live.add(sound)
        source.onended = () => live.delete(sound)
        return sound
      },
    },
  })
  return {
    capabilities: renderer.capabilities,
    render(frame, events) {
      energy = frame.channels["affect.energy"] ?? 0
      pleasantness = frame.channels["affect.pleasantness"] ?? 0
      if (!events.length) renderer.render(frame, events)
      for (const event of events) {
        if (event.kind === "syllable") syllableBeingRendered = event.payload
        renderer.render(frame, [event])
      }
    },
    stop() {
      for (const sound of live) sound.stop()
    },
  }
}
