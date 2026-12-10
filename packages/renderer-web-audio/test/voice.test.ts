import type { Syllable, SyllableRole } from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { noteOf, voiceDefaults, type Voice } from "../src/index.ts"

const syllable = (role: SyllableRole, pitchStep = 0): Syllable => ({
  lengthMs: 100,
  role,
  pitchStep,
})

const neutral = { pleasantness: 0, energy: 0 }
const sweep = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]
const semitones = (hz: number, from: number) => 12 * Math.log2(hz / from)
const fallOf = ({
  pitchHz,
  endPitchHz,
}: {
  pitchHz: number
  endPitchHz: number
}) => semitones(pitchHz, endPitchHz)

function increasing(values: readonly number[]) {
  values
    .slice(1)
    .forEach((value, i) => expect(value).toBeGreaterThan(values[i]!))
}

describe("a note from a syllable and the affect", () => {
  test("at neutral affect, is the voice: its base pitch, formant and volume, and only an ending glides down by the glide", () => {
    const voice: Voice = {
      ...voiceDefaults,
      basePitchHz: 200,
      formantHz: 900,
      glideSemitones: 2,
      volume: 0.4,
    }
    expect(noteOf(syllable("passing"), neutral, voice)).toEqual({
      lengthS: 0.1,
      pitchHz: 200,
      endPitchHz: 200,
      filterHz: 900,
      peak: 0.4,
    })
    expect(noteOf(syllable("emphasized", 3), neutral, voice).endPitchHz).toBe(
      noteOf(syllable("emphasized", 3), neutral, voice).pitchHz
    )
    const ending = noteOf(syllable("ending", -2), neutral, voice)
    expect(semitones(ending.pitchHz, 200)).toBeCloseTo(-2, 9)
    expect(fallOf(ending)).toBeCloseTo(2, 9)
  })

  test("rises in pitch, loudness and brightness with energy, each monotonic", () => {
    const notes = sweep.map((energy) =>
      noteOf(syllable("passing"), { pleasantness: 0, energy }, voiceDefaults)
    )
    increasing(notes.map(({ pitchHz }) => pitchHz))
    increasing(notes.map(({ peak }) => peak))
    increasing(notes.map(({ filterHz }) => filterHz))
  })

  test("rises in pitch with pleasantness and falls less at an ending, each monotonic, and the fall never turns into a rise", () => {
    const notes = sweep.map((pleasantness) =>
      noteOf(syllable("ending"), { pleasantness, energy: 0 }, voiceDefaults)
    )
    increasing(notes.map(({ pitchHz }) => pitchHz))
    increasing(notes.map((note) => -fallOf(note)))
    for (const gain of [1, 10, 1000]) {
      const voice = { ...voiceDefaults, pleasantnessGain: gain }
      const note = noteOf(
        syllable("ending"),
        { pleasantness: 1, energy: 0 },
        voice
      )
      expect(note.endPitchHz).toBeLessThanOrEqual(note.pitchHz)
    }
  })

  test.each([1, 10, 1000])(
    "moves pitch and an ending's fall by less than 7 semitones for pleasantness ±1, with a pleasantness gain of %i",
    (pleasantnessGain) => {
      const voice = { ...voiceDefaults, pleasantnessGain }
      const still = noteOf(syllable("ending"), neutral, voice)
      for (const pleasantness of [-1, 1]) {
        const note = noteOf(
          syllable("ending"),
          { pleasantness, energy: 0 },
          voice
        )
        expect(Math.abs(semitones(note.pitchHz, still.pitchHz))).toBeLessThan(7)
        expect(Math.abs(fallOf(note) - fallOf(still))).toBeLessThan(7)
      }
    }
  )

  test.each(["energy", "pleasantness"] as const)(
    "scales the %s by its gain: a gain of 2 doubles it and a gain of 0 leaves the note neutral",
    (dimension) => {
      const gain = `${dimension}Gain` as const
      const at = (value: number, gainValue: number) =>
        noteOf(
          syllable("ending"),
          { ...neutral, [dimension]: value },
          { ...voiceDefaults, [gain]: gainValue }
        )
      const doubled = at(0.25, 2)
      const full = at(0.5, 1)
      expect(doubled.pitchHz).toBeCloseTo(full.pitchHz, 9)
      expect(doubled.endPitchHz).toBeCloseTo(full.endPitchHz, 9)
      expect(doubled.filterHz).toBeCloseTo(full.filterHz, 9)
      expect(doubled.peak).toBeCloseTo(full.peak, 9)
      expect(at(1, 0)).toEqual(
        noteOf(syllable("ending"), neutral, voiceDefaults)
      )
    }
  )

  test("keeps the peak within [0, 1] and the filter above 0, whatever the energy gain", () => {
    for (const energyGain of [1, 10, 1000]) {
      for (const energy of [-1, 1]) {
        const { peak, filterHz } = noteOf(
          syllable("passing"),
          { pleasantness: 0, energy },
          { ...voiceDefaults, energyGain, volume: 0.9 }
        )
        expect(peak).toBeGreaterThanOrEqual(0)
        expect(peak).toBeLessThanOrEqual(1)
        expect(filterHz).toBeGreaterThan(0)
      }
    }
  })
})
