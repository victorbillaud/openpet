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
/**
 * The most the output's resonant filter lifts a sawtooth's peak, over the
 * pitches and cutoffs energy times its gain reaches up to 4: an offline
 * simulation of the Web Audio biquad at Q 5.
 */
const resonanceLift = 1.49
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
    // The peak stops at its ceiling from energy 0.69.
    increasing(notes.slice(0, -2).map(({ peak }) => peak))
    increasing(notes.map(({ filterHz }) => filterHz))
  })

  test("rises in pitch with pleasantness and falls less at an ending, each monotonic, and the fall never turns into a rise", () => {
    const notes = sweep.map((pleasantness) =>
      noteOf(syllable("ending"), { pleasantness, energy: 0 }, voiceDefaults)
    )
    increasing(notes.map(({ pitchHz }) => pitchHz))
    increasing(notes.map((note) => -fallOf(note)))
    for (const glideSemitones of [0, 1, 3]) {
      for (const gain of [1, 10, 1000]) {
        const voice = {
          ...voiceDefaults,
          glideSemitones,
          pleasantnessGain: gain,
        }
        const note = noteOf(
          syllable("ending"),
          { pleasantness: 1, energy: 0 },
          voice
        )
        expect(note.endPitchHz).toBeLessThanOrEqual(note.pitchHz)
      }
    }
  })

  test.each([1, 2, 4, 10, 1000])(
    "moves pitch, an ending's fall and its end pitch, which both move, by less than 7 semitones for pleasantness ±1, with a pleasantness gain of %i",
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
        expect(
          Math.abs(semitones(note.endPitchHz, still.endPitchHz))
        ).toBeLessThan(7)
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

  test.each([1, 10, 1000])(
    "keeps the peak within 12 dB under the volume and under full scale through the filter, never falling with energy, and the filter above 0, with an energy gain of %i",
    (energyGain) => {
      for (const volume of [0.1, 0.9]) {
        const notes = sweep.map((energy) =>
          noteOf(
            syllable("passing"),
            { pleasantness: 0, energy },
            { ...voiceDefaults, energyGain, volume }
          )
        )
        for (const { peak, filterHz } of notes) {
          expect(peak).toBeGreaterThanOrEqual(volume / 4 - 1e-12)
          expect(peak * resonanceLift).toBeLessThanOrEqual(1)
          expect(filterHz).toBeGreaterThan(0)
        }
        notes.slice(1).forEach(({ peak }, i) => {
          expect(peak).toBeGreaterThanOrEqual(notes[i]!.peak)
        })
      }
    }
  )

  describe("at the default volume", () => {
    const peakAt = (energy: number) =>
      noteOf(syllable("passing"), { pleasantness: 0, energy }, voiceDefaults)
        .peak
    const decibels = (ratio: number) => 20 * Math.log10(ratio)

    test("a waiting approval's energy, 0.45, sounds at least 5 dB louder than the baseline", () => {
      expect(decibels(peakAt(0.45) / peakAt(0))).toBeGreaterThanOrEqual(5)
    })

    test("energy 1 peaks under full scale through the filter, and energy -1 sounds 12 dB under the baseline", () => {
      expect(peakAt(1) * resonanceLift).toBeLessThanOrEqual(1)
      expect(peakAt(1) * resonanceLift).toBeGreaterThan(0.9)
      expect(decibels(peakAt(0) / peakAt(-1))).toBeCloseTo(12.04, 2)
    })
  })
})
