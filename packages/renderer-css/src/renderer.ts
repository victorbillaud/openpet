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
  /** The page's own style before the first draw, null when it has none. */
  let given: string | null | undefined
  /** Whether the page wrote to its style since. */
  let isTouched = false
  /** The changes made here that the observer may still tell, 1 at most. */
  let expected = 0
  let stopped = false
  const observer =
    typeof MutationObserver !== "undefined" && "nodeType" in element
      ? new MutationObserver((records) => look(records))
      : undefined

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
   * Each change makes one record, so one more than ours is the page's. A write
   * that changes nothing makes none, and in Chrome a page may still write inside
   * it, so its record would pass for ours.
   */
  function look(records = observer?.takeRecords() ?? []) {
    if (records.length > expected) isTouched = true
    expected = 0
  }

  function change<Result>(act: () => Result) {
    look()
    expected = 1
    const result = act()
    look()
    return result
  }

  function write(name: string, value: string | number) {
    // A page that watches the style may call `stop` in the middle of a draw.
    if (stopped) return
    const text =
      typeof value === "number" ? String(Number(value.toFixed(4))) : value
    if (name === attribute) return put(name, text)
    if (style.getPropertyValue(name) === text) return
    // WebKit writes over an `!important` variable only with another one.
    change(() => style.setProperty(name, text, style.getPropertyPriority(name)))
  }

  /** Gives our names back to the page. */
  function restore() {
    for (const [name, [value, priority]] of found) {
      const current = style.getPropertyPriority(name)
      if (current === priority && read(name) === value) continue
      // WebKit keeps an `!important` variable until it is removed.
      if (!value || (current && !priority)) {
        change(() => style.removeProperty(name))
      }
      if (value) change(() => style.setProperty(name, value, priority))
    }
    put(attribute, state)
    look()
  }

  const playhead = createPlayhead({
    ...clock,
    channels,
    draw(values, clip) {
      if (given === undefined) {
        given = element.getAttribute("style")
        state = element.getAttribute(attribute)
        observer?.observe(element as unknown as Node, {
          attributeFilter: ["style"],
        })
        for (const name of writers.keys()) {
          if (stopped) return
          const priority = style.getPropertyPriority(name)
          const value =
            read(name) ?? (change(() => style.removeProperty(name)) || " ")
          found.set(name, [value, priority])
        }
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
      stopped = true
      playhead.stop()
      if (given === undefined) return
      const text = given
      restore()
      const left = style.cssText
      if (!isTouched) change(() => put("style", text))
      // Firefox drops the whole style when the page's policy refuses its text.
      if (text && left && !style.cssText && !isTouched) style.cssText = left
      // A page that watches the style may have written in the middle.
      restore()
      observer?.disconnect()
    },
  }
}
