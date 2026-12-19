import "./page.css"
import { drawFace } from "@openpet/renderer-canvas"
import { voiceDefaults, type Voice } from "@openpet/renderer-web-audio"
import { Button } from "@ui-sdk/react/button"
import { Toggle } from "@ui-sdk/react/toggle"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { fitToDevicePixels } from "./fit.ts"
import { scenarios } from "./listen/scenarios.ts"
import {
  createTunedVoice,
  pinPresets,
  pinSliders,
  voicePresets,
  voiceSliders,
  type Pins,
  type SliderRange,
} from "./listen/tuning.ts"
import { startRun } from "./run.ts"
import { SoundToggle, useSound } from "./sound-toggle.tsx"

const seed = 7
const names = Object.keys(scenarios)

/** Whether `a` and `b` hold the same values under the same keys. */
const sameValues = <T extends object>(a: T, b: T) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(
    ([key, value]) => (b as Record<string, unknown>)[key] === value
  )

function Presets({
  label,
  presets,
  active,
  onPick,
}: {
  readonly label: string
  readonly presets: readonly { readonly name: string; readonly hint: string }[]
  /** The preset the sliders match, if any. */
  readonly active: string | undefined
  readonly onPick: (name: string) => void
}) {
  const hint =
    presets.find(({ name }) => name === active)?.hint ?? "Your own settings."
  return (
    <div className="presets" role="group" aria-label={label}>
      {presets.map(({ name, hint }) => (
        <Toggle
          key={name}
          title={hint}
          pressed={name === active}
          onPressedChange={() => onPick(name)}
        >
          {name}
        </Toggle>
      ))}
      <p className="hint">{hint}</p>
    </div>
  )
}

function Setting({
  range: { label, min, max, step, hint },
  value,
  shown,
  onValue,
}: {
  readonly range: SliderRange
  readonly value: number
  /** Replaces the value's text. */
  readonly shown?: string
  readonly onValue: (value: number) => void
}) {
  return (
    <Slider
      className="setting"
      value={value}
      min={min}
      max={max}
      step={step}
      format={{ useGrouping: false }}
      onValueChange={(next) => onValue(next as number)}
    >
      <span>{label}</span>
      <SliderValue>{shown}</SliderValue>
      <SliderControl>
        <SliderTrack>
          <SliderIndicator />
          <SliderThumb aria-label={label} />
        </SliderTrack>
      </SliderControl>
      <p className="hint">{hint}</p>
    </Slider>
  )
}

function Listen() {
  const [name, setName] = useState(names[0]!)
  const [restarts, setRestarts] = useState(0)
  const { sound, on: soundOn, turn: turnSound } = useSound()
  const [voice, setVoice] = useState<Voice>(voiceDefaults)
  const [pins, setPins] = useState<Pins>({})
  const [failure, setFailure] = useState<string>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const tuned = useRef<ReturnType<typeof createTunedVoice>>(undefined)

  useEffect(() => fitToDevicePixels(canvas.current!), [])
  useEffect(() => tuned.current?.tune(voice), [voice])
  useEffect(() => tuned.current?.pin(pins), [pins])

  const tuningAtRunStart = useEffectEvent(() => ({ voice, pins }))

  // Babble speaks a few texts a loop and drops what comes while sound is off,
  // so turning sound on restarts the scenario: its first text always speaks.
  const onSound = (on: boolean) => {
    turnSound(on)
    if (on) setRestarts((count) => count + 1)
  }

  useEffect(() => {
    setFailure(undefined)
    const fixture = scenarios[name]!
    const context = canvas.current!.getContext("2d")!
    const audio = createTunedVoice({
      output: sound.output,
      ...tuningAtRunStart(),
    })
    tuned.current = audio
    let looped = false
    const run = startRun({
      draws: { canvas: (values) => drawFace(context, values) },
      shown: "canvas",
      audio: {
        renderer: audio,
        onError: (error) =>
          setFailure(`The sound failed and was detached: ${String(error)}`),
      },
      seed,
      onViewError: (_, error) =>
        setFailure(`The canvas failed and was detached: ${String(error)}`),
      replay: {
        fixture,
        watch({ elapsedMs }) {
          if (looped || elapsedMs <= fixture.seconds * 1000) return
          looped = true
          setRestarts((count) => count + 1)
        },
      },
    })
    return () => {
      tuned.current = undefined
      run.stop()
    }
  }, [name, restarts, sound])

  return (
    <>
      <header>
        <h1>openpet: listen</h1>
        <SegmentedControl
          aria-label="Scenario"
          value={name}
          onValueChange={(value) => value !== null && setName(value)}
        >
          <SegmentedControlIndicator />
          {names.map((scenario) => (
            <SegmentedControlItem key={scenario} value={scenario}>
              {scenario}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <Button
          className="action"
          onClick={() => setRestarts((count) => count + 1)}
        >
          Restart
        </Button>
        <SoundToggle on={soundOn} onSound={onSound} />
      </header>
      <main>
        <div className="views">
          <canvas ref={canvas} aria-label="The creature" />
        </div>
        <section className="tuning">
          <h2>Voice</h2>
          <Presets
            label="Voice presets"
            presets={voicePresets}
            active={
              voicePresets.find((preset) => sameValues(preset.voice, voice))
                ?.name
            }
            onPick={(picked) =>
              setVoice(voicePresets.find(({ name }) => name === picked)!.voice)
            }
          />
          {(Object.keys(voiceSliders) as (keyof Voice)[]).map((option) => (
            <Setting
              key={option}
              range={voiceSliders[option]}
              value={voice[option]}
              onValue={(value) =>
                setVoice((current) => ({ ...current, [option]: value }))
              }
            />
          ))}
          <h2>Mood, for the sound alone</h2>
          <Presets
            label="Mood presets"
            presets={pinPresets}
            active={
              pinPresets.find((preset) => sameValues(preset.pins, pins))?.name
            }
            onPick={(picked) =>
              setPins(pinPresets.find(({ name }) => name === picked)!.pins)
            }
          />
          {(Object.keys(pinSliders) as (keyof Pins)[]).map((channel) => (
            <Setting
              key={channel}
              range={pinSliders[channel]}
              value={pins[channel] ?? 0}
              shown={pins[channel] === undefined ? "the creature's" : undefined}
              onValue={(value) =>
                setPins((current) => ({ ...current, [channel]: value }))
              }
            />
          ))}
        </section>
      </main>
      <footer>
        <p>
          The {name} scenario at seed {seed}, on a loop. Its inputs reach the
          creature on the frames they fall in, so two loops can babble
          differently. These scenarios are for listening only.{" "}
          <a href="./">Back to the creature</a>.{failure && ` ${failure}`}
        </p>
      </footer>
    </>
  )
}

createRoot(document.getElementById("root")!).render(<Listen />)
