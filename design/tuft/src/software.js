import { clamp, ease } from "./timing.js"
import { scene, meshes, mask, multiply, unit, cross, dot } from "./geometry.js"

function normalMatrix(m) {
  const x = m.slice(0, 3),
    y = m.slice(4, 7),
    z = m.slice(8, 11)
  const a = cross(y, z),
    b = cross(z, x),
    c = cross(x, y)
  const sign = Math.sign(dot(a, x))
  return [...a, ...b, ...c].map((v) => v * sign)
}
function distance(x, y, z, a, b) {
  const u = b[0] - a[0],
    v = b[1] - a[1],
    w = b[2] - a[2]
  x -= a[0]
  y -= a[1]
  z -= a[2]
  const f = clamp((u * x + v * y + w * z) / (u * u + v * v + w * w))
  x -= u * f
  y -= v * f
  z -= w * f
  return Math.sqrt(x * x + y * y + z * z)
}
const sq = (x) => x * x
function create(canvas) {
  const c = canvas.getContext("2d", { alpha: true })
  const parts = meshes(true)
  const maskArt = document.createElement("canvas")
  maskArt.width = 480
  maskArt.height = 192
  const mc = maskArt.getContext("2d", { willReadFrequently: true })
  const layer = document.createElement("canvas")
  const lc = layer.getContext("2d")
  const v = new Float32Array(parts.body.vertices.length * 2)
  let w, h, pixels, zBuffer, buffer, pose, scale, dx, dy, ink
  function project(mesh, model, hair, star) {
    const m = multiply(pose.view, model)
    const n = normalMatrix(model)
    const p = mesh.vertices
    const ray = pose.view
    const half = unit([ray[2] - 0.57143, ray[6] + 0.714286, ray[10] + 0.404061])
    for (let j = 0, k = 0; j < p.length; j += 6, k += 10) {
      const x = p[j],
        y = p[j + 1],
        z = p[j + 2]
      const a = p[j + 3],
        b = p[j + 4],
        d = p[j + 5]
      const nx = n[0] * a + n[3] * b + n[6] * d
      const ny = n[1] * a + n[4] * b + n[7] * d
      const nz = n[2] * a + n[5] * b + n[8] * d
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
      const facing = (nx * ray[2] + ny * ray[6] + nz * ray[10]) * inv
      v[k] = (m[0] * x + m[4] * y + m[8] * z + m[12]) * scale + dx
      v[k + 1] = dy - (m[1] * x + m[5] * y + m[9] * z + m[13]) * scale
      v[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
      v[k + 8] = facing
      const key = (-0.57143 * nx + 0.714286 * ny + 0.404061 * nz) * inv
      const gloss = Math.max(
        0,
        (nx * half[0] + ny * half[1] + nz * half[2]) * inv
      )
      const edge = 1 - clamp(facing)
      if (star) {
        const shine = 33 * edge ** 3 + 45 * gloss ** 27 + 20 * gloss ** 8
        const t = clamp((key + 0.74) / 1.74)
        v[k + 3] = 81 + 71 * t + shine
        v[k + 4] = 56 + 70 * t + shine
        v[k + 5] = 165 + 73 * t + shine
      } else {
        const soft =
          clamp(key * 0.65 + 0.5) * 0.79 + 0.21 * (ny * inv * 0.5 + 0.5)
        const light = soft ** 0.713
        const sun = ease((soft - 0.2) / 0.8)
        const spec = gloss ** 8
        const rim = ease(
          ((nx * 0.74 + ny * 0.49 - nz * 0.46) * inv - 0.22) / 0.78
        )
        const glow = edge ** 2.4 * (0.693 + 0.307 * ny * inv)
        const worldY = model[1] * x + model[5] * y + model[9] * z + model[13]
        const floor = 1 - ease((worldY + 74) / 16)
        const ground = 1 - ease((worldY + 75) / 36)
        let occlusion = 0
        if (!hair) {
          if (y > 21) {
            const d = Math.min(
              distance(x, y, z, pose.la, pose.lb) + 42 * (1 - pose.visible[0]),
              distance(x, y, z, pose.ra, pose.rb) + 42 * (1 - pose.visible[1])
            )
            occlusion =
              0.137 * (1 - ease((d - 15) / 28)) +
              0.083 * (1 - ease((d - 15) / 7))
          }
        } else {
          const m = hair
          const r = m[0] * x + m[4] * y + m[8] * z + m[12]
          const s = m[1] * x + m[5] * y + m[9] * z + m[13]
          const u = m[2] * x + m[6] * y + m[10] * z + m[14]
          occlusion =
            0.172 *
            (1 -
              ease((Math.sqrt(r * r + sq(s + 27) + sq(1.164 * u)) - 99) / 24))
        }
        v[k + 3] = Math.min(
          255,
          216 +
            58.65 * light +
            5.1 * sun +
            7.4 * spec +
            40.8 * rim +
            31.62 * glow +
            23.7 * ground -
            69.4 * floor -
            232 * occlusion
        )
        v[k + 4] =
          87.47 +
          102 * light +
          7.91 * sun +
          13.5 * spec +
          43.86 * rim +
          36.47 * glow +
          17.6 * ground -
          55.1 * floor -
          275 * occlusion
        v[k + 5] =
          36.21 +
          56.1 * light +
          11.22 * sun +
          26.5 * spec +
          36.47 * rim +
          40.8 * glow +
          15.6 * ground -
          30.6 * floor -
          184 * occlusion
      }
      v[k + 6] = 240 + 3 * x
      v[k + 7] = 96 - 3 * y
      v[k + 9] = z
    }
  }
  function raster(mesh, model, hair = null, star = false) {
    project(mesh, model, hair, star)
    const indices = mesh.indices
    const face = !(hair || star)
    const p = pose.p
    for (let tri = 0; tri < indices.length; tri += 3) {
      const a = indices[tri] * 10,
        b = indices[tri + 1] * 10,
        d = indices[tri + 2] * 10
      if (v[a + 8] < 0 && v[b + 8] < 0 && v[d + 8] < 0) continue
      const x = v[a],
        y = v[a + 1]
      const sx = v[b] - x,
        sy = v[b + 1] - y
      const tx = v[d] - x,
        ty = v[d + 1] - y
      const area = sx * ty - tx * sy
      if (Math.abs(area) < 1e-5) continue
      const startX = Math.max(0, Math.ceil(Math.min(x, v[b], v[d])))
      const endX = Math.min(w - 1, Math.floor(Math.max(x, v[b], v[d])))
      const startY = Math.max(0, Math.ceil(Math.min(y, v[b + 1], v[d + 1])))
      const endY = Math.min(h - 1, Math.floor(Math.max(y, v[b + 1], v[d + 1])))
      for (let j = startY; j <= endY; j++) {
        const dy = j - y
        for (let i = startX; i <= endX; i++) {
          const dx = i - x
          const s = (dx * ty - dy * tx) / area
          if (s < -0.00001) continue
          const t = (dy * sx - dx * sy) / area
          if (t < -0.00001 || t + s > 1.00001) continue
          const u = 1 - s - t
          const index = i + j * w
          const z = u * v[a + 2] + s * v[b + 2] + t * v[d + 2]
          if (z < zBuffer[index]) continue
          zBuffer[index] = z
          let red = u * v[a + 3] + s * v[b + 3] + t * v[d + 3]
          let green = u * v[a + 4] + s * v[b + 4] + t * v[d + 4]
          let blue = u * v[a + 5] + s * v[b + 5] + t * v[d + 5]
          const mx = Math.floor(u * v[a + 6] + s * v[b + 6] + t * v[d + 6])
          const my = Math.floor(u * v[a + 7] + s * v[b + 7] + t * v[d + 7])
          const mz = u * v[a + 9] + s * v[b + 9] + t * v[d + 9]
          if (!star) {
            const value =
              Math.imul(
                mx ^ Math.imul(my, 1021) ^ Math.imul(Math.floor(mz * 2), 419),
                0x6eed0e9d
              ) >>> 24
            const grain = (value - 128) * 0.05
            red += grain
            green += grain
            blue += grain
          }
          if (face && mz > 0 && my > 0 && my < 192 && mx > 0 && mx < 480) {
            const alpha = ink[(my * 480 + mx) * 4 + 3] / 255
            if (alpha > 0) {
              const lx = mx - 240 - 1.62 * p.x
              const ly = my - 108 - 2.04 * p.y
              const offset = Math.abs(lx + 8) - 104
              const q = sq(offset / 28) + sq((ly + 17) / 30)
              const spec =
                (lx < 0 ? p.leftEye : p.rightEye) > 0.54
                  ? Math.exp(-q * 8) * 42 +
                    Math.exp(-q * 32) * 89 +
                    clamp(-ly / 42) * 10
                  : 0
              red += alpha * (35 + spec - red)
              green += alpha * (21 + spec - green)
              blue += alpha * (21 + spec - blue)
            }
          }
          const n = index * 4
          pixels[n] = red
          pixels[n + 1] = green
          pixels[n + 2] = blue
          pixels[n + 3] = 255
        }
      }
    }
  }
  function shadow(dark) {
    const [x, , z] = pose.floor
    const tilt = pose.view[6]
    const y = -74 * pose.view[5] - tilt * z
    function spot(x, y, rx, ry, opacity) {
      c.save()
      c.translate(dx + x * scale, dy - y * scale)
      c.scale(rx * scale, ry * scale)
      const r = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      const hue = dark ? "3,2,1" : "82,37,22"
      for (const t of [0, 0.15, 0.3, 0.5, 0.75, 1])
        r.addColorStop(
          t,
          "rgba(" +
            hue +
            ", " +
            opacity * (t < 1 ? Math.exp(-5 * t * t) : 0) +
            ")"
        )
      c.fillStyle = r
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    spot(18, y, 175, 25 + 88 * tilt, 0.175)
    spot(x * 0.67, y, 137, 10 + 90 * tilt, 0.35)
    spot(x, y, 82, 6 + 60 * tilt, 0.79 * Math.exp(-pose.lift * 0.1))
  }
  function render(frame, camera = {}) {
    const {
      yaw = 0,
      elevation = 7,
      bend = 0,
      dark = false,
      width = 384,
      x = 0,
      y = 24,
    } = camera
    pose = scene(frame, yaw, elevation, bend)
    if (canvas.width !== w || canvas.height !== h) {
      w = layer.width = canvas.width
      h = layer.height = canvas.height
      zBuffer = new Float32Array(w * h)
      buffer = lc.createImageData(w, h)
      pixels = buffer.data
    }
    scale = w / width
    dx = w * 0.5 - x * scale
    dy = h * 0.5 + y * scale
    mask(mc, pose.p)
    ink = mc.getImageData(0, 0, 480, 192).data
    pixels.fill(0)
    zBuffer.fill(-Infinity)
    raster(parts.body, pose.body)
    raster(parts.hair, pose.left, pose.l)
    raster(parts.hair, pose.right, pose.r)
    for (const star of pose.stars) raster(parts.star, star, null, true)
    c.clearRect(0, 0, w, h)
    if (camera.shadow !== false) shadow(dark)
    lc.putImageData(buffer, 0, 0)
    c.drawImage(layer, 0, 0)
  }
  return { render, canvas }
}

export { create }
