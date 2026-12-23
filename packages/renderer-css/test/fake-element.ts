interface Declaration {
  readonly value: string
  readonly priority: string
  /** The shorthand with a `var()` that this part comes from. */
  readonly whole?: { readonly name: string; readonly value: string }
}

const sides = ["top", "right", "bottom", "left"]
/** The parts of each shorthand, in Chrome's order. */
const partsOf: Readonly<Record<string, readonly string[]>> = {
  margin: sides.map((side) => `margin-${side}`),
  padding: sides.map((side) => `padding-${side}`),
  border: [
    ...sides.flatMap((side) =>
      ["color", "style", "width"].map((part) => `border-${side}-${part}`)
    ),
    ...["source", "slice", "width", "outset", "repeat"].map(
      (part) => `border-image-${part}`
    ),
  ],
  font: [
    "font-style",
    "font-variant-ligatures",
    "font-variant-caps",
    "font-variant-numeric",
    "font-variant-east-asian",
    "font-variant-alternates",
    "font-variant-position",
    "font-variant-emoji",
    "font-weight",
    "font-stretch",
    "font-size",
    "line-height",
    "font-family",
    "font-optical-sizing",
    "font-size-adjust",
    "font-kerning",
    "font-feature-settings",
    "font-variation-settings",
    "font-language-override",
  ],
}

/**
 * An element that keeps its `style` attribute the way Chrome does: the page's
 * own text until a declaration changes, then the declarations written out, and
 * an empty attribute once the last one is removed. It writes them out only when
 * the attribute is read, and removing one that was never written out leaves an
 * empty one.
 *
 * Its style is a list of names, as in every browser. An empty variable reads
 * like a missing one. `margin: var(--a)` lists four sides with no value, and
 * once one of them changes, the text has no value for the others either. Any
 * other shorthand stays in one piece, unlike in a browser.
 *
 * A new text puts its `!important` declarations last. The first text keeps its
 * order, as Chrome does for two declarations.
 *
 * With `webkit`, a variable that is `!important` only yields to another that is,
 * as in WebKit.
 */
export function fakeElement(
  given: Readonly<Record<string, string>> = {},
  webkit = false
) {
  const attributes = new Map(Object.entries(given))
  let declared = declarationsOf(given["style"] ?? "")
  let isUnread = false
  function writeOut() {
    if (isUnread) attributes.set("style", textOf(declared))
    isUnread = false
  }
  const writes: string[] = []
  const names = (): ArrayLike<string> => [...declared.keys()]
  const methods = {
    get cssText() {
      return textOf(declared)
    },
    set cssText(text) {
      declared = importantLast(declarationsOf(text))
      isUnread = true
    },
    get length() {
      return declared.size
    },
    getPropertyValue: (name: string) => declared.get(name)?.value ?? "",
    getPropertyPriority: (name: string) => declared.get(name)?.priority ?? "",
    setProperty(name: string, value: string, priority = "") {
      writes.push(name)
      if (value === "") return void methods.removeProperty(name)
      const isKept = webkit && name.startsWith("--") && !priority
      if (isKept && declared.get(name)?.priority) return
      declare(declared, name, value.trim(), priority)
      isUnread = true
    },
    removeProperty(name: string) {
      const value = methods.getPropertyValue(name)
      if (declared.delete(name)) isUnread = true
      return value
    },
  }
  const element = {
    style: new Proxy<typeof methods & ArrayLike<string>>(methods, {
      get: (style, key) =>
        typeof key === "string" && /^\d+$/.test(key)
          ? names()[Number(key)]
          : Reflect.get(style, key),
    }),
    getAttribute(name: string) {
      if (name === "style") writeOut()
      return attributes.get(name) ?? null
    },
    setAttribute(name: string, value: string) {
      writes.push(name)
      attributes.set(name, value)
      if (name !== "style") return
      declared = importantLast(declarationsOf(value))
      isUnread = false
    },
    removeAttribute(name: string) {
      const isWrittenOut = attributes.delete(name)
      if (name !== "style") return
      declared = new Map()
      if (isWrittenOut) isUnread = false
    },
  }
  return {
    element,
    /** The name of each variable and attribute set so far, in order. */
    writes,
    attributes() {
      writeOut()
      return Object.fromEntries(attributes)
    },
  }
}

function declare(
  declared: Map<string, Declaration>,
  name: string,
  value: string,
  priority: string
) {
  const parts = value.includes("var(") ? partsOf[name] : undefined
  if (!parts) return void declared.set(name, { value, priority })
  const part = { value: "", priority, whole: { name, value } }
  for (const name of parts) declared.set(name, part)
}

function textOf(declared: ReadonlyMap<string, Declaration>) {
  const texts = Array.from(declared, ([name, part]) => {
    const { value, priority, whole } = part
    const end = priority && ` !${priority}`
    const parts = whole && partsOf[whole.name]
    if (!parts?.every((other) => declared.get(other) === part)) {
      return `${name.replace(/[^\w-]/g, "\\$&")}: ${value}${end};`
    }
    return name === parts[0] ? `${whole?.name}: ${whole?.value}${end};` : ""
  })
  return texts.filter((text) => text !== "").join(" ")
}

const importantLast = (declared: ReadonlyMap<string, Declaration>) =>
  new Map(
    [...declared].sort(([, a], [, b]) => a.priority.length - b.priority.length)
  )

function declarationsOf(text: string) {
  const declared = new Map<string, Declaration>()
  // A semicolon in quotes or in brackets ends nothing.
  const parts =
    text.match(
      /(?:\\.|"(?:\\.|[^"\\])*"|\[[^\]]*\]|\{[^}]*\}|\([^)]*\)|[^;\\"[{(])+/g
    ) ?? []
  for (const part of parts) {
    const [, name, value, priority] =
      /^\s*((?:\\.|[^:\s\\])+)\s*:\s*(.*?)\s*(?:!\s*(important)\s*)?$/.exec(
        part
      ) ?? []
    if (name && (value || name.startsWith("--"))) {
      const unescaped = name.replace(/\\(.)/g, "$1")
      // The last one of a name counts, in its own place.
      declared.delete(unescaped)
      declare(declared, unescaped, value ?? "", priority ?? "")
    }
  }
  return declared
}
