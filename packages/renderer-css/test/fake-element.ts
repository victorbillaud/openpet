/**
 * An element that keeps its `style` attribute the way a browser does: the
 * page's own text until a declaration changes, then the declarations written
 * out, and an empty attribute once the last one is removed. A variable may be
 * empty, and then reads like a missing one. With `webkit`, a variable that is
 * `!important` only yields to another that is, as in WebKit.
 */
export function fakeElement(
  given: Readonly<Record<string, string>> = {},
  webkit = false
) {
  const attributes = new Map(Object.entries(given))
  let declared = declarationsOf(given["style"] ?? "")
  const writes: string[] = []
  const element = {
    style: {
      get cssText() {
        return [...declared]
          .map(([name, { value, priority }]) =>
            priority ? `${name}: ${value} !${priority};` : `${name}: ${value};`
          )
          .join(" ")
      },
      getPropertyValue: (name: string) => declared.get(name)?.value ?? "",
      getPropertyPriority: (name: string) => declared.get(name)?.priority ?? "",
      setProperty(name: string, value: string, priority = "") {
        writes.push(name)
        if (value === "") return void element.style.removeProperty(name)
        if (webkit && !priority && declared.get(name)?.priority) return
        declared.set(name, { value: value.trim(), priority })
        attributes.set("style", element.style.cssText)
      },
      removeProperty(name: string) {
        const value = element.style.getPropertyValue(name)
        if (declared.delete(name))
          attributes.set("style", element.style.cssText)
        return value
      },
    },
    getAttribute: (name: string) => attributes.get(name) ?? null,
    setAttribute(name: string, value: string) {
      writes.push(name)
      attributes.set(name, value)
      if (name === "style") declared = declarationsOf(value)
    },
    removeAttribute(name: string) {
      attributes.delete(name)
      if (name === "style") declared = new Map()
    },
  }
  return {
    element,
    /** The name of each variable and attribute set so far, in order. */
    writes,
    attributes: () => Object.fromEntries(attributes),
  }
}

function declarationsOf(text: string) {
  const declared = new Map<string, { value: string; priority: string }>()
  for (const declaration of text.split(";")) {
    const [, name, value, priority] =
      /^\s*([^:\s]+)\s*:\s*(.*?)\s*(?:!\s*(important)\s*)?$/.exec(
        declaration
      ) ?? []
    if (name && (value || name.startsWith("--")))
      declared.set(name, { value: value ?? "", priority: priority ?? "" })
  }
  return declared
}
