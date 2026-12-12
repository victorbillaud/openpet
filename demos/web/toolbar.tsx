import { Button } from "@ui-sdk/react/button"
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from "@ui-sdk/react/number-input"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import { Toggle } from "@ui-sdk/react/toggle"
import {
  Toolbar,
  ToolbarButton,
  ToolbarInput,
  ToolbarSeparator,
} from "@ui-sdk/react/toolbar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { memo, useCallback, useState } from "react"
import { createSound } from "./sound.ts"
import type { Session } from "./url.ts"
import type { ViewName } from "./views.ts"

const live = "live"

export const ViewSwitch = memo(function ViewSwitch({
  view,
  disabled,
  onView,
}: {
  readonly view: ViewName
  readonly disabled: boolean
  readonly onView: (view: ViewName) => void
}) {
  return (
    <SegmentedControl
      aria-label="View"
      value={view}
      disabled={disabled}
      onValueChange={(value) => value !== null && onView(value)}
    >
      <SegmentedControlIndicator />
      <SegmentedControlItem value="fox">Fox</SegmentedControlItem>
      <SegmentedControlItem value="canvas">Canvas</SegmentedControlItem>
    </SegmentedControl>
  )
})

/** The page's sound, off on every load, and the toggle's state. */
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

export const SessionToolbar = memo(function SessionToolbar({
  session,
  fixtures,
  onSession,
  onRestart,
  onStop,
}: {
  readonly session: Session
  readonly fixtures: readonly string[]
  readonly onSession: (session: Session) => void
  readonly onRestart: () => void
  /** The user's Stop, `runtime.interrupt()`. */
  readonly onStop: () => void
}) {
  const [seed, setSeed] = useState<number | null>(session.seed)
  const [copied, setCopied] = useState(false)
  return (
    <Toolbar aria-label="Session">
      <Select
        value={session.scenario ?? live}
        onValueChange={(value) =>
          value !== null &&
          onSession(
            value === live
              ? { seed: session.seed }
              : { scenario: value, seed: session.seed }
          )
        }
      >
        <ToolbarButton render={<SelectTrigger />} aria-label="Scenario">
          <SelectValue />
          <span aria-hidden="true">▾</span>
        </ToolbarButton>
        <SelectContent>
          {[live, ...fixtures].map((name) => (
            <SelectItem key={name} value={name}>
              {name}
              <SelectItemIndicator>✓</SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <NumberInput
        value={seed}
        min={-(2 ** 31)}
        max={2 ** 31 - 1}
        step={1}
        format={{ useGrouping: false }}
        onValueChange={setSeed}
        onValueCommit={(value) => {
          if (value === null) setSeed(session.seed)
          else if (value !== session.seed)
            onSession({ ...session, seed: value })
        }}
      >
        <NumberInputGroup>
          <span aria-hidden="true">Seed</span>
          <ToolbarInput render={<NumberInputControl aria-label="Seed" />} />
        </NumberInputGroup>
      </NumberInput>
      <ToolbarSeparator />
      <Tooltip>
        <ToolbarButton
          render={<TooltipTrigger render={<Button />} />}
          aria-label="Restart"
          onClick={onRestart}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />
            <path d="M13.5 2v3.5H10" />
          </svg>
        </ToolbarButton>
        <TooltipContent>Restart</TooltipContent>
      </Tooltip>
      <Tooltip>
        <ToolbarButton
          render={<TooltipTrigger render={<Button />} />}
          aria-label="Stop"
          onClick={onStop}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect x="4" y="4" width="8" height="8" rx="1" />
          </svg>
        </ToolbarButton>
        <TooltipContent>Stop</TooltipContent>
      </Tooltip>
      <Tooltip
        closeOnPress={false}
        onOpenChange={(open) => {
          if (!open) setCopied(false)
        }}
      >
        <ToolbarButton
          render={<TooltipTrigger render={<Button />} />}
          aria-label="Copy link"
          onClick={() =>
            void navigator.clipboard
              .writeText(location.href)
              .then(() => setCopied(true))
          }
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
            <path d="M10.5 3.5V3a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6.5a1 1 0 0 0 1 1h.5" />
          </svg>
        </ToolbarButton>
        <TooltipContent>{copied ? "Copied" : "Copy link"}</TooltipContent>
      </Tooltip>
    </Toolbar>
  )
})
