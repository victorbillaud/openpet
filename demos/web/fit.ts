/**
 * Keeps the canvas's buffer at its box in device pixels. Setting the size
 * clears the canvas after the renderer drew this display frame, so the picture
 * is put back until the renderer draws the next one, scaled the way the face
 * is drawn: to the shorter side, centred.
 */
export function fitToDevicePixels(element: HTMLCanvasElement): () => void {
  function fit(width: number, height: number) {
    if (element.width === width && element.height === height) return
    const picture = element.cloneNode() as HTMLCanvasElement
    const scale =
      Math.min(width, height) / Math.min(picture.width, picture.height)
    const drawn = scale > 0 && Number.isFinite(scale)
    if (drawn) picture.getContext("2d")!.drawImage(element, 0, 0)
    element.width = width
    element.height = height
    if (!drawn) return
    const scaledWidth = picture.width * scale
    const scaledHeight = picture.height * scale
    element
      .getContext("2d")!
      .drawImage(
        picture,
        (width - scaledWidth) / 2,
        (height - scaledHeight) / 2,
        scaledWidth,
        scaledHeight
      )
  }
  const box = element.getBoundingClientRect()
  fit(
    Math.round(box.width * devicePixelRatio),
    Math.round(box.height * devicePixelRatio)
  )
  const observer = new ResizeObserver(([entry]) => {
    const device = entry!.devicePixelContentBoxSize?.[0]
    const css = entry!.contentBoxSize[0]!
    fit(
      device?.inlineSize ?? Math.round(css.inlineSize * devicePixelRatio),
      device?.blockSize ?? Math.round(css.blockSize * devicePixelRatio)
    )
  })
  try {
    observer.observe(element, { box: "device-pixel-content-box" })
  } catch {
    // Safari has no device-pixel box, and throws on one it doesn't know.
    observer.observe(element)
  }
  return () => observer.disconnect()
}
