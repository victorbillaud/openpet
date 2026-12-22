import { faceProfile } from "@openpet/contract"
import { createPlayhead } from "@openpet/playhead"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import fragment from "../shaders/creature.frag"

/** @experimental */
export function createRenderer() {
  let canvas = createCanvas()
  try {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false })
    if (gl) return { canvas, renderer: shaderRenderer(gl) }
  } catch (error) {
    console.error(error)
    // A canvas that acquired WebGL can't switch to 2D.
    canvas = createCanvas()
  }
  const renderer = createCanvasRenderer({ context: canvas.getContext("2d")! })
  return { canvas, renderer }
}

function createCanvas() {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 1024
  return canvas
}

function shaderRenderer(gl: WebGL2RenderingContext) {
  const program = createProgram(gl)
  gl.useProgram(program)
  const breath = gl.getUniformLocation(program, "breath")
  const eyeOpenness = gl.getUniformLocation(program, "eyeOpenness")
  const gaze = gl.getUniformLocation(program, "gaze")
  const mouthCurve = gl.getUniformLocation(program, "mouthCurve")
  const mouthOpenness = gl.getUniformLocation(program, "mouthOpenness")

  const playhead = createPlayhead({
    channels: faceProfile.channels,
    draw(face) {
      gl.uniform1f(breath, face["face.breath"])
      gl.uniform1f(eyeOpenness, face["face.eyeOpenness"])
      gl.uniform2f(gaze, face["face.gazeX"], face["face.gazeY"])
      gl.uniform1f(mouthCurve, face["face.mouthCurve"])
      gl.uniform1f(mouthOpenness, face["face.mouthOpenness"])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  })
  return {
    ...playhead,
    stop() {
      playhead.stop()
      gl.useProgram(null)
      gl.deleteProgram(program)
    },
  }
}

const vertex = `#version 300 es
out vec2 point;

void main() {
  const vec2 triangle[3] = vec2[3](vec2(-1, -1), vec2(3, -1), vec2(-1, 3));
  point = triangle[gl_VertexID];
  gl_Position = vec4(point, 0.0, 1.0);
}`

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(
        gl.getShaderInfoLog(shader) ?? "Shader compilation failed"
      )
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? "Shader linking failed")
  return program
}
