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
 * its first draw. Each draw writes back what the page erased. `stop` gives the
 * element back as it was: call it when you remove the element. Throws if two
 * channels would share a variable.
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
  /** Puts back what the page had under each name before the renderer wrote it. */
  const restores = new Map<string, () => void>()
  /** The page's own style, as it spelled it and as the browser writes it. */
  let spelled: string | null = null
  let declared = ""
  let stopped = false

  /** The value under a name, or null when it's missing. */
  function read(name: string) {
    if (name === attribute) return element.getAttribute(name)
    const value = style.getPropertyValue(name)
    // An empty variable reads like a missing one.
    const isMissing = !value && !`; ${style.cssText}`.includes(`; ${name}:`)
    return isMissing ? null : value
  }

  function put(name: string, value: string | null) {
    if (element.getAttribute(name) === value) return
    if (value === null) element.removeAttribute(name)
    else element.setAttribute(name, value)
  }

  /** Notes the page's style, unless it holds a variable the renderer wrote. */
  function noteStyle() {
    for (const name of restores.keys()) {
      if (name !== attribute && read(name) !== null) return
    }
    spelled = element.getAttribute("style")
    declared = style.cssText
  }

  /** What puts back the page's value under a name. */
  function restorer(name: string, value: string | null) {
    if (name === attribute) return () => put(name, value)
    const priority = style.getPropertyPriority(name)
    // An empty text would remove the variable. A space empties it.
    const set = () => style.setProperty(name, value || " ", priority)
    return () => {
      if (value === null) return style.removeProperty(name)
      set()
      if (style.getPropertyPriority(name) === priority) return
      // WebKit keeps an `!important` variable until it is removed.
      style.removeProperty(name)
      set()
    }
  }

  function write(name: string, value: string | number) {
    // A page that watches the style may call `stop` in the middle of a draw.
    if (stopped) return
    const text =
      typeof value === "number" ? String(Number(value.toFixed(4))) : value
    const current = read(name)
    if (current === null || !restores.has(name)) {
      noteStyle()
      restores.set(name, restorer(name, current))
    }
    if (current === text) return
    if (name === attribute) return element.setAttribute(name, text)
    // WebKit writes over an `!important` variable only with another one.
    style.setProperty(name, text, style.getPropertyPriority(name))
    // Chrome and WebKit write out a new `style` only when it is read. Until
    // then, a page that removes it leaves an empty one. The result must be
    // used: WebKit drops a bare read from hot code.
    if (current === null && read(name) === text) put("style", style.cssText)
  }

  const playhead = createPlayhead({
    ...clock,
    channels,
    draw(values, clip) {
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
      noteStyle()
      for (const [name, restore] of restores) {
        // What the page erased since the last draw stays erased.
        if (read(name) !== null) restore()
      }
      if (style.cssText === declared) put("style", spelled)
    },
  }
}
