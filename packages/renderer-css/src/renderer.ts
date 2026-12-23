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
 * element back as it was, with the changes the page made to its style since:
 * call it when you remove the element. Throws if two channels would share a
 * variable.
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
  /** What the page has under each name before the first draw. */
  const found = new Map<string, readonly [value: string, priority: string]>()
  let state: string | null = null
  /** The page's own style: its text, and how the browser spells it. */
  let given: string | null = null
  let spelled = ""
  let stopped = false

  /** The value of a variable: "" when it is missing, " " when it is empty. */
  function read(name: string) {
    const names = Array.from(style)
    if (!names.includes(name)) return ""
    // Chrome lists `all`, and reads it in place of a variable before it.
    if (names.indexOf(name) < names.indexOf("all")) return undefined
    return style.getPropertyValue(name) || " "
  }

  function put(name: string, value: string | null) {
    if (element.getAttribute(name) === value) return
    if (value === null) element.removeAttribute(name)
    else element.setAttribute(name, value)
  }

  /**
   * The style as the browser tells it. Chrome's text leaves out what stands
   * before `all`, even when it is `!important` and shows.
   */
  function spell() {
    const priorities = Array.from(style, (name) =>
      style.getPropertyPriority(name)
    )
    return style.cssText + priorities.join()
  }

  /**
   * Notes a style that the page gives as text. After a write here, the attribute
   * reads like `cssText`, so any other text is the page's. So is an empty one,
   * until `stop` removes the last variable.
   */
  function noteStyle() {
    const text = element.getAttribute("style")
    const isOurs = text === style.cssText && (text !== "" || stopped)
    if (isOurs && found.size > 0) return
    given = text
    spelled = spell()
  }

  function giveBack() {
    const text = style.cssText
    put("style", given)
    if (!text || style.cssText) return
    // Either the page emptied its style right then, or its policy refuses the
    // text, now and again, and Firefox dropped the whole style.
    const left = element.getAttribute("style")
    put("style", given)
    if (style.cssText) put("style", left)
    else style.cssText = text
  }

  function write(name: string, value: string | number) {
    // A page that watches the style may call `stop` in the middle of a draw.
    if (stopped) return
    const text =
      typeof value === "number" ? String(Number(value.toFixed(4))) : value
    if (name === attribute) return put(name, text)
    if (style.getPropertyValue(name) === text) return
    noteStyle()
    // WebKit writes over an `!important` variable only with another one.
    style.setProperty(name, text, style.getPropertyPriority(name))
  }

  const playhead = createPlayhead({
    ...clock,
    channels,
    draw(values, clip) {
      if (found.size === 0) {
        noteStyle()
        state = element.getAttribute(attribute)
        for (const name of writers.keys()) {
          const priority = style.getPropertyPriority(name)
          const value = read(name) ?? (style.removeProperty(name) || " ")
          found.set(name, [value, priority])
          // Set again, it comes after `all`.
          if (read(name) !== value) style.setProperty(name, value, priority)
        }
        spelled = spell()
      }
      for (const id of ids) write(variableOf(id), values[id]!)
      write(clipVariable, clip ? `openpet-${clip.name}` : "none")
      write(progressVariable, clip?.progress ?? 0)
      write(sizeVariable, clip?.size ?? 1)
      const shown = states.find((id) => values[id]! > 0.5)
      write(attribute, shown?.slice("agent.".length) ?? "none")
    },
  })
  return {
    ...playhead,
    capabilities: { channels: ids, events: ["clip"] },
    stop() {
      if (stopped) return
      noteStyle()
      stopped = true
      playhead.stop()
      if (found.size === 0) return
      // The second time changes nothing, unless a page that watches the style
      // wrote in the middle of the first.
      for (let time = 0; time < 2; time++) {
        for (const [name, [value, priority]] of found) {
          const isSame = style.getPropertyPriority(name) === priority
          if (isSame && read(name) === value) continue
          noteStyle()
          // WebKit keeps an `!important` variable until it is removed.
          if (!value || !isSame) style.removeProperty(name)
          if (value) style.setProperty(name, value, priority)
        }
        noteStyle()
        if (spell() === spelled) giveBack()
        put(attribute, state)
      }
    },
  }
}
