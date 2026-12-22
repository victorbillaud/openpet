import {
  affectChannels,
  agentChannels,
  attentionChannels,
  reflexChannels,
  type ChannelMeta,
  type Renderer,
} from "@openpet/contract"
import { createPlayhead } from "@openpet/playhead"

const shared: Readonly<Record<string, ChannelMeta>> = {
  ...affectChannels,
  ...agentChannels,
  ...reflexChannels,
  ...attentionChannels,
}

const states = Object.keys(agentChannels)
const attribute = "data-openpet-agent"
const clipVariable = "--openpet-clip"
const progressVariable = "--openpet-clip-progress"
const sizeVariable = "--openpet-clip-size"

const variableOf = (id: string) =>
  `--openpet-${id
    .replaceAll(".", "-")
    .replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)}`

/**
 * @experimental Writes a creature on an HTML or SVG element, for CSS to draw:
 * each shared channel, and each of `channels`, on a variable such as
 * `--openpet-reflex-breath`, the clip that shows on `--openpet-clip`, `-progress`
 * and `-size`, and the agent's state on `data-openpet-agent`. It moves nothing
 * itself. It plays them with {@link createPlayhead}, and writes nothing before
 * its first draw. `stop` gives the element back as it was: call it when you
 * remove the element. Throws if two channels would share a variable.
 */
export function createCssRenderer(options: {
  readonly element: {
    readonly style: {
      readonly cssText: string
      getPropertyValue(name: string): string
      getPropertyPriority(name: string): string
      setProperty(name: string, value: string, priority?: string): void
      removeProperty(name: string): string
    }
    getAttribute(name: string): string | null
    setAttribute(name: string, value: string): void
    removeAttribute(name: string): void
  }
  readonly channels?: Readonly<Record<string, ChannelMeta>>
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void } {
  const { element, channels: own, ...clock } = options
  const channels = { ...own, ...shared }
  const ids = Object.keys(channels)
  const writers = new Map([
    [clipVariable, "the clip's name"],
    [progressVariable, "the clip's progress"],
    [sizeVariable, "the clip's size"],
  ])
  for (const id of ids) {
    const variable = variableOf(id)
    const other = writers.get(variable)
    if (other !== undefined) {
      throw new Error(`${other} and ${id} would both write ${variable}.`)
    }
    writers.set(variable, id)
  }

  const { style } = element
  const written = new Map<string, string>()
  let restore: (() => void) | undefined
  let stopped = false

  function put(name: string, value: string | null) {
    // Chrome updates the `style` attribute only when it is read: removing it
    // unread leaves an empty one behind.
    if (element.getAttribute(name) === value) return
    if (value === null) element.removeAttribute(name)
    else element.setAttribute(name, value)
  }

  /** Notes what the page had, and gives the function that puts it back. */
  function remember() {
    const styles = element.getAttribute("style")
    const declared = style.cssText
    const state = element.getAttribute(attribute)
    // An empty variable reads as "", like a missing one. A space sets it back.
    const isSet = (name: string) => `; ${declared}`.includes(`; ${name}:`)
    const before = [...writers.keys()].map(
      (name) =>
        [
          name,
          style.getPropertyValue(name) || (isSet(name) ? " " : ""),
          style.getPropertyPriority(name),
        ] as const
    )
    return () => {
      for (const [name, value, priority] of before) {
        if (value === "") style.removeProperty(name)
        else style.setProperty(name, value, priority)
      }
      if (style.cssText === declared) put("style", styles)
      put(attribute, state)
    }
  }

  function write(name: string, value: string | number) {
    // A page that watches the style may call `stop` in the middle of a draw.
    if (stopped) return
    const text =
      typeof value === "number" ? String(Number(value.toFixed(4))) : value
    if (written.get(name) === text) return
    written.set(name, text)
    if (name === attribute) element.setAttribute(name, text)
    else style.setProperty(name, text)
  }

  const playhead = createPlayhead({
    ...clock,
    channels,
    draw(values, clip) {
      restore ??= remember()
      for (const id of ids) write(variableOf(id), values[id]!)
      write(clipVariable, clip ? `openpet-${clip.name}` : "none")
      write(progressVariable, clip?.progress ?? 0)
      write(sizeVariable, clip?.size ?? 1)
      const state = states.find((id) => values[id]! > 0.5)
      write(attribute, state?.slice("agent.".length) ?? "none")
    },
  })
  return {
    ...playhead,
    capabilities: { channels: ids, events: ["clip"] },
    stop() {
      if (stopped) return
      stopped = true
      playhead.stop()
      restore?.()
    },
  }
}
