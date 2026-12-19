import { Toggle } from "@ui-sdk/react/toggle"
import { memo, useCallback, useState } from "react"
import { createSound } from "./sound.ts"

export function useSound() {
  const [sound] = useState(() => createSound(() => new AudioContext()))
  const [on, setOn] = useState(false)
  const turn = useCallback(
    (next: boolean) => {
      setOn(next)
      void sound.turn(next)
    },
    [sound]
  )
  return { sound, on, turn }
}

export const SoundToggle = memo(function SoundToggle({
  on,
  onSound,
}: {
  readonly on: boolean
  readonly onSound: (on: boolean) => void
}) {
  return (
    <Toggle pressed={on} onPressedChange={onSound}>
      Sound
    </Toggle>
  )
})
