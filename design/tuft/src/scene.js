import { span, mix, pulse } from "./timing.js"
import { tuftTip } from "./outline.js"
import { duration, story } from "./star.js"

const moments = {
  hello: 0,
  listen: 2.21,
  search: 4.08,
  smile: 7.78,
  catch: 8.28,
  sleep: 13.6,
  peek: 15.15,
}
function sample(time) {
  const t = ((time % duration) + duration) % duration
  const frame = story(t, "arc")
  const { light } = frame
  const behind = span(t, 2.658, 0.484) - span(t, 6.097, 0.412)
  const hide = span(t, 2.43, 0.22) - span(t, 6.57, 0.3)
  if (hide > 0) {
    const sway = 2.15 * (t - 3.1)
    light.x = mix(light.x, mix(140, 12 + 29 * Math.cos(sway), behind), hide)
    light.y = mix(
      light.y,
      mix(5, -16 - 10 * Math.sin(sway), behind) -
        10 * Math.sin(Math.PI * behind),
      hide
    )
    light.angle = mix(light.angle, 0.45 * Math.sin(sway * 1.72), behind)
    light.size = mix(
      light.size,
      1 +
        0.088 * Math.sin(t * 4.2) * (1 - span(t, 2.65, 0.27)) +
        0.14 * pulse(t, 2.71, 0.057) +
        0.184 * pulse(t, 6.47, 0.078),
      hide
    )
    light.burst *= 1 - hide + span(t, 6.24, 0.168) * hide
  }
  const perch = span(t, 7.708, 0.312) - span(t, 9.025, 0.294)
  const hop =
    t >= 8.02 && t < 8.434
      ? Math.max(0, tuftTip(frame.p).y - 11.9 - light.y)
      : 0
  const bounce = Number(hop > 4.9)
  const depth =
    -116 * Math.sin(behind * Math.PI * 0.5) +
    14 * Math.sin((8 * Math.PI * t) / duration) * (1 - behind)
  return { ...frame, perch, bounce, hop, behind: behind > 0, depth, t }
}

export { duration, moments, sample }
