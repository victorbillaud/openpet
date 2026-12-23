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
    readonly style: ArrayLike<string> & {
      cssText: string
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
  /** Puts back what the page has under each name, noted at the first draw. */
  const restores = new Map<string, () => void>()
  /** The page's own style: its text and what it declares. */
  let spelled: string | null = null
  let declared: string | null = null
  let stopped = false

  /** The value under a name, or null when it's missing. */
  function read(name: string) {
    if (name === attribute) return element.getAttribute(name)
    const value = style.getPropertyValue(name)
    // An empty variable reads like a missing one.
    return !value && !Array.from(style).includes(name) ? null : value
  }

  function put(name: string, value: string | null) {
    if (element.getAttribute(name) === value) return
    if (value === null) element.removeAttribute(name)
    else element.setAttribute(name, value)
  }

  /**
   * What the style declares, or null when the browser can't tell. WebKit can
   * move a variable, and their order means nothing. That of `margin-left` and
   * `margin-inline-start` does.
   */
  function declarations() {
    const all = Array.from(style, (name) => {
      const value = style.getPropertyValue(name)
      return [name, value, style.getPropertyPriority(name)] as const
    })
    const variables = all.filter(([name]) => name.startsWith("--")).sort()
    const others = all.filter((one) => !variables.includes(one))
    // `margin: var(--gap)` lists four sides with no value, and only the text
    // says which variable. With a `margin-left` after it, the text is
    // `margin-top: ; margin-right: ;` and nothing says it.
    const unsaid = others.filter(([, value]) => !value)
    const text = unsaid.length > 0 ? style.cssText : ""
    const isLost = unsaid.some(([name]) =>
      new RegExp(`${name}: ( !|;)`).test(text)
    )
    return isLost ? null : JSON.stringify([variables, others, text])
  }

  /** Notes the page's style, unless it holds a variable of the renderer's. */
  function noteStyle() {
    for (const name of restores.keys()) {
      if (name !== attribute && read(name) !== null) return
    }
    spelled = element.getAttribute("style")
    declared = declarations()
  }

  /** Notes what the page has under a name, or that it has nothing. */
  function note(name: string) {
    const value = read(name)
    const priority = style.getPropertyPriority(name)
    // An empty text would remove the variable. A space empties it.
    const set = () => style.setProperty(name, value || " ", priority)
    restores.set(name, () => {
      if (name === attribute) return put(name, value)
      if (value === null) return style.removeProperty(name)
      set()
      if (style.getPropertyPriority(name) === priority) return
      // WebKit keeps an `!important` variable until it is removed.
      style.removeProperty(name)
      set()
    })
  }

  function write(name: string, value: string | number) {
    // A page that watches the style may call `stop` in the middle of a draw.
    if (stopped) return
    const text =
      typeof value === "number" ? String(Number(value.toFixed(4))) : value
    const current = read(name)
    if (current === text) return
    // What the page erased, `stop` won't give back.
    if (current === null) {
      noteStyle()
      note(name)
    }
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
      if (restores.size === 0) {
        noteStyle()
        for (const name of [...writers.keys(), attribute]) note(name)
      }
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
      if (declared === null || declarations() !== declared) return
      const text = style.cssText
      put("style", spelled)
      // When the page's policy refuses the text, Firefox drops the whole style.
      if (text && !style.cssText) style.cssText = text
    },
  }
}
