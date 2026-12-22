/**
 * An element that keeps its `style` attribute the way a browser does: the
 * page's own text until a declaration changes, then the declarations written
 * out, and an empty attribute once the last one is removed.
 */
export function fakeElement(given: Readonly<Record<string, string>> = {}) {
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
        declared.set(name, { value, priority })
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
    if (name && value) declared.set(name, { value, priority: priority ?? "" })
  }
  return declared
}
