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
 * like a missing one. A variable that is missing, or that comes before `all`,
 * reads like `all`, with its own priority. Its text leaves out any other
 * property before `all`, even one that is `!important` and shows.
 * `margin: var(--a)` lists four sides with no value, and once one of them
 * changes, the text has no value for the others either. Any other shorthand
 * stays in one piece, unlike in a browser.
 *
 * Setting or removing `all` drops every property but the variables, `direction`
 * and `unicode-bidi`. Removing an `all` that the style doesn't hold leaves the
 * attribute as it was until the next change. `all` reads as empty beside a
 * property that differs from it.
 *
 * A new text puts its `!important` declarations last, and drops what its `all`
 * sets again. The first text keeps everything in order, as Chrome does for two
 * declarations.
 *
 * A copy in another document holds the same declarations and calls no page. With
 * a presentation attribute, here `fill`, it holds those of the text instead.
 *
 * With `webkit`, a variable that is `!important` only yields to another that is,
 * and `all` hides nothing, as in WebKit.
 */
export function fakeElement(
  given: Readonly<Record<string, string>> = {},
  webkit = false,
  declared = declarationsOf(given["style"] ?? "")
) {
  const attributes = new Map(Object.entries(given))
  let isUnread = false
  function writeOut() {
    if (isUnread) attributes.set("style", text())
    isUnread = false
  }
  let changed: () => void = () => {}
  /** Runs a write to the style, which may change nothing. */
  function declaring(write: () => void, isWrittenOut = true) {
    const before = JSON.stringify([...declared])
    write()
    const isSame = JSON.stringify([...declared]) === before
    if (!isSame && isWrittenOut) isUnread = true
    if (!isSame || !webkit) changed()
  }
  const text = () => textOf(webkit ? declared : withoutHidden(declared))
  const writes: string[] = []
  // WebKit lists every property that `all` sets, and not `all`.
  const names = () =>
    [...declared.keys()].filter((name) => !webkit || name !== "all")
  const dropAll = () => {
    declared = new Map([...declared].filter(([name]) => !isInAll(name)))
  }
  const methods = {
    get cssText() {
      return text()
    },
    get length() {
      return names().length
    },
    getPropertyValue(name: string) {
      const names = [...declared.keys()]
      const isHidden =
        !webkit &&
        name.startsWith("--") &&
        names.indexOf(name) < names.indexOf("all")
      const all = declared.get("all")
      const isMixed = [...declared].some(
        ([one, { value, priority }]) =>
          isInAll(one) &&
          (priority || names.indexOf(one) > names.indexOf("all")) &&
          value !== all?.value
      )
      if (name === "all" && isMixed) return ""
      return declared.get(isHidden ? "all" : name)?.value ?? ""
    },
    getPropertyPriority: (name: string) => declared.get(name)?.priority ?? "",
    setProperty(name: string, value: string, priority = "") {
      writes.push(name)
      if (value === "") return void methods.removeProperty(name)
      const isKept = webkit && name.startsWith("--") && !priority
      if (isKept && declared.get(name)?.priority) return
      declaring(() => {
        if (name === "all") dropAll()
        declare(declared, name, value.trim(), priority)
      })
    },
    removeProperty(name: string) {
      writes.push(name)
      const value = declared.get(name)?.value ?? ""
      declaring(
        () => {
          if (name === "all") dropAll()
          declared.delete(name)
        },
        webkit || name !== "all" || declared.has(name)
      )
      return value
    },
  }
  const element = {
    ownerDocument: {
      cloneNode: () => ({
        importNode() {
          writeOut()
          const copied = attributes.has("fill")
            ? newDeclarationsOf(text())
            : new Map(declared)
          return fakeElement(Object.fromEntries(attributes), webkit, copied)
            .element
        },
      }),
    },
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
      if (name === "style") {
        declared = newDeclarationsOf(value)
        isUnread = false
      }
      changed()
    },
    removeAttribute(name: string) {
      writes.push(name)
      const isWrittenOut = attributes.delete(name)
      if (name === "style") {
        declared = new Map()
        if (isWrittenOut) isUnread = false
      }
      changed()
    },
  }
  return {
    element,
    /** The name of each variable and attribute set or removed so far, in order. */
    writes,
    attributes() {
      writeOut()
      return Object.fromEntries(attributes)
    },
    /**
     * The attributes, with what the style applies in place of its text. The
     * order of its variables means nothing, and neither does where it put them.
     * An `!important` declaration wins wherever it stands.
     */
    shown() {
      writeOut()
      const applied = Array.from(
        importantLast(declared),
        ([name, { value, priority, whole }]) => [
          name,
          whole ? `of ${whole.name}: ${whole.value}` : value,
          priority,
        ]
      )
      const isVariable = ([name]: string[]) => name?.startsWith("--")
      return {
        ...Object.fromEntries(attributes),
        ...(attributes.has("style") && {
          style: [
            ...applied.filter((one) => !isVariable(one)),
            ...applied.filter(isVariable).sort(),
          ],
        }),
      }
    },
    /**
     * Calls the page at the change number `nth` from now on, right inside it, as
     * a browser does for a custom element that observes its attributes. Chrome
     * does it for a write to the style that changes nothing too.
     */
    during(nth: number, act: () => void) {
      changed = () => {
        if (--nth > 0) return
        changed = () => {}
        writeOut()
        act()
      }
    },
  }
}

/** Whether `all` sets a property. */
const isInAll = (name: string) =>
  !/^(--.*|all|direction|unicode-bidi)$/.test(name)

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

/** The declarations without the properties that a later `all` sets again. */
function withoutHidden(declared: ReadonlyMap<string, Declaration>) {
  const names = [...declared.keys()]
  const isHidden = (name: string) =>
    isInAll(name) && names.indexOf(name) < names.indexOf("all")
  return new Map([...declared].filter(([name]) => !isHidden(name)))
}

const importantLast = (declared: ReadonlyMap<string, Declaration>) =>
  new Map(
    [...declared].sort(([, a], [, b]) => a.priority.length - b.priority.length)
  )

const newDeclarationsOf = (text: string) =>
  withoutHidden(importantLast(declarationsOf(text)))

function declarationsOf(text: string) {
  const declared = new Map<string, Declaration>()
  // A semicolon in quotes or in brackets ends nothing. What opens one and never
  // closes it takes all the rest.
  const parts =
    text.match(
      /(?:\\.|"(?:\\.|[^"\\])*"|\[[^\]]*\]|\{[^}]*\}|\([^)]*\)|[^;\\"[{(]|["[{(].*$)+/g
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
