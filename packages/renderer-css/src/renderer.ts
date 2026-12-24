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
 * its first draw. Each draw writes back what the page erased. `stop` takes
 * these names off again, or gives them back the page's own values, and leaves
 * the rest of the style as it is: call it when you remove the element. Throws
 * if two channels would share a variable.
 */
export function createCssRenderer(options: {
  readonly element: {
    readonly style: ArrayLike<string> & {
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
  let hadStyle = false
  let stopped = false

  /** A variable's value: "" when missing, " " when empty, undefined when hidden. */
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

  function write(name: string, value: string | number) {
    // A page that watches the style may call `stop` in the middle of a draw.
    if (stopped) return
    const text =
      typeof value === "number" ? String(Number(value.toFixed(4))) : value
    if (name === attribute) return put(name, text)
    if (style.getPropertyValue(name) === text) return
    // WebKit writes over an `!important` variable only with another one.
    const priority = style.getPropertyPriority(name)
    style.setProperty(name, text, priority)
    if (stopped || style.getPropertyValue(name) === text) return
    // It stands before an `all`. Set again, it goes after it.
    style.removeProperty(name)
    if (!stopped) style.setProperty(name, text, priority)
  }

  const playhead = createPlayhead({
    ...clock,
    channels,
    draw(values, clip) {
      if (!found.size) {
        state = element.getAttribute(attribute)
        hadStyle = element.getAttribute("style") !== null
        for (const name of writers.keys()) {
          const priority = style.getPropertyPriority(name)
          let value = read(name)
          if (value === undefined) {
            const shown = style.getPropertyValue(name)
            // For a page that calls `stop` in the removal: what Chrome tells of
            // the hidden value, which can be cut or spelled another way.
            found.set(name, [
              String(
                (element as HTMLElement).attributeStyleMap?.get(name) ?? shown
              ) || " ",
              priority,
            ])
            // Only a removal tells it as the page wrote it. In happy-dom, which
            // hides nothing, it returns nothing.
            value = (style.removeProperty(name) ?? shown) || " "
            if (stopped) return
            found.set(name, [value, priority])
            style.setProperty(name, value, priority)
          }
          if (stopped) return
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
      if (!found.size) return
      // Twice, since a page that watches the style may write in the middle.
      for (let pass = 0; pass < 2; pass++) {
        for (const [name, [value, priority]] of found) {
          const isRight = style.getPropertyPriority(name) === priority
          if (isRight && read(name) === value) continue
          style.removeProperty(name)
          if (value) style.setProperty(name, value, priority)
        }
        put(attribute, state)
        if (!hadStyle && !style.length) put("style", null)
      }
    },
  }
}
