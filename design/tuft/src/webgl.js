import * as geometry from "./geometry.js"

const vertex = `#version 300 es
  precision highp float;
  layout(location=2) in vec3 scatter;
  uniform float px;
  flat out vec4 stroke;
  flat out float alpha;
  layout(location=0) in vec3 point;
  layout(location=1) in vec3 normal;
  uniform mat4 model, view, local;
  uniform float part;
  uniform vec4 frame;
  out vec3 vBody, vWorld, vN, vP, vOrig;
  void main() {
    vec4 world=model*vec4(point,1.);
    vec3 screen=(view*world).xyz;
    vBody=(local*vec4(point,1.)).xyz;
    vWorld=world.xyz;
    vN=transpose(inverse(mat3(model)))*normal;
    vP=point;vOrig=normal;
    gl_Position=vec4((screen.xy-frame.zw)*2./frame.xy,-screen.z/330.,1.);
    if(px>0.){
      vec3 n=mat3(view)*normalize(vN);
      if(n.z<-.21 || n.z>.48 || world.y< -74. || (abs(part)<.5 && abs(point.y)<22. && point.z>59. && abs(point.x)<63.)){
        gl_Position=vec4(3.,3.,3.,1.);
        gl_PointSize=1.;
        return;
      }
      float length=(.48+scatter.x*1.35)*px;
      vec2 axis=normalize(n.xy+vec2(scatter.y-.5,scatter.z-.54)*.98);
      float size=length+2.;
      gl_Position.xy+=axis*(length*.42/px)*2./frame.xy;
      gl_Position.z-=.001;
      gl_PointSize=size;
      stroke=vec4(axis,length,size);
      alpha=(.27+.42*scatter.y)*(1.-smoothstep(.16,.48,n.z));
    }else{
      gl_PointSize=1.;
      stroke=vec4(0.);
      alpha=1.;
    }
  }`
const shade = `#version 300 es
  precision highp float;
  in vec3 vBody, vWorld, vN, vP, vOrig;
  uniform mat4 view;
  uniform float part, strength;
  uniform vec3 la, lb, ra, rb, lamp, sun;
  uniform vec4 eyes;
  uniform vec2 visibility;
  uniform sampler2D ink, fleece;
  flat in vec4 stroke;
  flat in float alpha;
  out vec4 pixel;
  const vec3 key=vec3(-.57143,.714286,.404061);
  float sq(float x) {return x*x;}
  float capsule(vec3 x,vec3 a,vec3 b) {
    vec3 e=b-a;
    return length(x-a-e*clamp(dot(x-a,e)/dot(e,e),0.,1.));
  }
  float grain(vec3 p,vec3 n) {
    vec3 u=p*.0093;
    vec3 k=vec3(texture(fleece,u.yz).r,texture(fleece,u.xz).r,texture(fleece,u.xy).r);
    return (dot(k,n*n)-.5);
  }
  vec3 inlay(vec3 n,vec3 v,vec3 coat) {
    if(vP.z<0. || abs(vP.y)>31. || abs(vP.x)>79.)return coat;
    vec2 uv=vec2(.5+vP.x/160.,.5-vP.y/64.);
    float k=texture(ink,uv).a;
    if(k<.005)return coat;
    bool left=vP.x<eyes.x;
    vec2 center=eyes.xy+vec2(left?-36.:36.,.0);
    vec2 pos=(vec2(vP.x,-vP.y)-center)/vec2(9.5,14.);
    float open=smoothstep(.15,.83,left?eyes.z:eyes.w);
    float orb=step(21.,abs(vP.x-eyes.x))*open;
    vec2 f=(pos+vec2(.28,.49)+vec2(n.x*.46,-n.y*.23))*vec2(1.,1.4);
    float window=exp(-dot(f,f)*8.)*.166+exp(-dot(f,f)*32.)*.35;
    vec3 obsidian=vec3(.128,.073,.068)+.04*smoothstep(-.4,.95,n.y-n.x*.26);
    obsidian+=orb*(window+.043*max(0.,-pos.y)+.07*smoothstep(.51,1.1,pos.y));
    return mix(coat,obsidian,k);
  }
  void main() {
    vec3 n=normalize(vN);
    vec3 v=vec3(view[0][2],view[1][2],view[2][2]);
    float nv=clamp(dot(n,v),0.,1.);
    float wrap=clamp((dot(n,key)+.74)/1.74,0.,1.);
    float edge=pow(1.-nv,3.);
    vec3 halfV=normalize(key+v);
    float highlight=max(0.,dot(n,halfV));
    if(part>1.5) {
      vec3 jewel=mix(vec3(.317,.218,.648),vec3(.594,.493,.933),wrap);
      jewel+=.131*edge+.175*pow(highlight,27.)+.08*pow(highlight,8.);
      pixel=vec4(jewel,1.);
      return;
    }
    float stipple=grain(vP,normalize(vOrig));
    float dL=capsule(vBody,la,lb)+42.*(1.-visibility.x);
    float dR=capsule(vBody,ra,rb)+42.*(1.-visibility.y);
    float d=part<-.5?dR:(part>.5?dL:min(dL,dR));
    float nearHair=1.-smoothstep(15.,43.,d);
    float intoHair=1.-smoothstep(15.,22.,d);
    float nearHead=0.;
    float shade=0.;
    if(abs(part)>.5) {
      float s=length(vBody*vec3(1.,1.,1.164)+vec3(0.,27.,0.))-101.;
      nearHead=1.-smoothstep(-2.,22.,s);
    }else if(vBody.y>15.) {
      vec3 left=la-vBody;
      vec3 right=ra-vBody;
      vec3 l=left+(lb-la)*.55;
      vec3 r=right+(rb-ra)*.55;
      float ldist=length(cross(l,sun));
      float rdist=length(cross(r,sun));
      shade=visibility.x*(1.-smoothstep(1.,42.,ldist))*smoothstep(0.,28.,dot(l,sun));
      shade+=visibility.y*(1.-smoothstep(1.,42.,rdist))*smoothstep(0.,28.,dot(r,sun));
      shade*=smoothstep(15.,48.,vBody.y);
    }
    float crease=.137*nearHair+.083*intoHair+.172*nearHead;
    float ground=1.-smoothstep(-75.,-39.,vWorld.y);
    float diffuse=clamp(.65*dot(n,key)+.50,0.,1.);
    float soft=clamp(diffuse*.79+.21*(n.y*.5+.5)-shade*.23,0.,1.);
    vec3 coat=mix(vec3(.847,.343,.142),vec3(1.077,.743,.362),pow(soft,.713));
    coat+=smoothstep(.2,1.,soft)*vec3(.02,.031,.044);
    coat+=vec3(.029,.053,.104)*pow(highlight,8.);
    float rim=smoothstep(.22,1.,dot(n,vec3(.74,.49,-.46)));
    coat+=rim*vec3(.16,.172,.143);
    coat+=vec3(.124,.143,.16)*pow(1.-nv,2.4)*(.693+.307*n.y);
    coat+=vec3(.093,.069,.061)*ground;
    coat-=vec3(.272,.216,.12)*(1.-smoothstep(-74.,-58.,vWorld.y));
    coat-=vec3(.91,1.08,.72)*crease;
    coat+=stipple*(.072+.035*edge);
    vec3 delta=lamp-vWorld;
    float d2=max(dot(delta,delta),1.);
    float bounce=max(0.,dot(n,delta)*inversesqrt(d2))*.67+.33;
    coat+=vec3(.019,-.037,.142)*strength*bounce*exp(-d2*.00089);
    if(part==0.)coat=inlay(n,v,coat);
    if(stroke.w>0.) {
      vec2 delta=(gl_PointCoord-.5)*vec2(1.,-1.)*stroke.w;
      float z=clamp(dot(delta,stroke.xy),-stroke.z*.5,stroke.z*.5);
      float dist=length(delta-z*stroke.xy);
      float coverage=1.-smoothstep(.0,.90-z/stroke.z*.38,dist);
      pixel=vec4(coat+vec3(.048,.051,.041),coverage*alpha);
    }else{
      pixel=vec4(coat,1.);
    }
  }`
const floorVertex = `#version 300 es
  precision highp float;
  uniform vec4 frame;
  out vec2 location;
  void main() {
    vec2 pos=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);
    gl_Position=vec4(pos,.99,1.);
    location=frame.zw+pos*.5*frame.xy;
  }`
const floorShade = `#version 300 es
  precision highp float;
  in vec2 location;
  uniform vec4 shade,frame;
  uniform vec3 spread;
  uniform bool night;
  out vec4 pixel;
  float shadow(vec2 p,vec2 size) {
    vec2 uv=p/size;
    return exp(-dot(uv,uv));
  }
  void main() {
    vec2 p=location-shade.xy;
    float s=spread.x;
    vec2 q=location-spread.yz;
    float wide=shadow(q-vec2(26.,5.*s),vec2(94.,12.+44.*s));
    float mid=shadow(mix(q,p,.54)-vec2(2.,2.*s),vec2(71.,5.+46.*s));
    float contact=shadow(p,vec2(42.,2.8+30.*s+shade.w*.37));
    float a=wide*.159+mid*.287+contact*.72*exp(-shade.w*.11);
    vec2 margin=frame.xy*.5-abs(location-frame.zw);
    a*=smoothstep(1.,26.,min(margin.x,margin.y));
    pixel=vec4(night?vec3(.012,.006,.003):vec3(.32,.147,.089),a*(night?1.5:1.)*shade.z);
  }`
function program(gl, vs, fs) {
  const id = gl.createProgram()
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    gl.attachShader(id, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(id)
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
    const message = gl
      .getAttachedShaders(id)
      .map((s) => gl.getShaderInfoLog(s))
      .join(" ")
    throw Error(message + " " + gl.getProgramInfoLog(id))
  }
  const names = {}
  for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) {
    const name = gl.getActiveUniform(id, i).name
    names[name] = gl.getUniformLocation(id, name)
  }
  return { id, ...names }
}
function shape(gl, data) {
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW)
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW)
  gl.bindVertexArray(null)
  return { vao, count: data.indices.length }
}
function pile(gl, { vertices: v, indices }, density) {
  let seed = 414
  const random = () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const points = []
  for (let i = 0; i < indices.length; i += 3) {
    const a = 6 * indices[i],
      b = 6 * indices[i + 1],
      c = 6 * indices[i + 2]
    const x = v[b] - v[a],
      y = v[b + 1] - v[a + 1],
      z = v[b + 2] - v[a + 2]
    const r = v[c] - v[a],
      s = v[c + 1] - v[a + 1],
      t = v[c + 2] - v[a + 2]
    const area = Math.hypot(y * t - z * s, z * r - x * t, x * s - y * r) * 0.5
    const count = Math.floor(area * density + random())
    for (let j = 0; j < count; j++) {
      let u = random(),
        w = random()
      if (u + w > 1) {
        u = 1 - u
        w = 1 - w
      }
      for (let k = 0; k < 6; k++)
        points.push(u * v[a + k] + w * v[b + k] + (1 - u - w) * v[c + k])
      points.push(random(), random(), random())
    }
  }
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12)
  }
  gl.bindVertexArray(null)
  return { vao, count: points.length / 9, fiber: true }
}
function setupTexture(gl, unit, data, w, h) {
  const id = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, id)
  if (unit)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R8,
      w,
      h,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      data
    )
  else
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      w,
      h,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    )
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
}
function create(canvas, options = {}) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: Boolean(options.capture),
  })
  if (!gl) return null
  const light = program(gl, vertex, shade)
  const plane = program(gl, floorVertex, floorShade)
  const geo = geometry.meshes()
  const body = shape(gl, geo.body)
  const hair = shape(gl, geo.hair)
  const star = shape(gl, geo.star)
  const fur = pile(gl, geo.body, 0.51)
  const fluff = pile(gl, geo.hair, 0.86)
  const identity = geometry.scale(1)
  const art = document.createElement("canvas")
  art.width = 640
  art.height = 256
  const c = art.getContext("2d")
  let seed = 2983
  const nap = Uint8Array.from(
    { length: 256 * 256 },
    () => (seed = Math.imul(seed, 1664525) + 1013904223) >>> 24
  )
  setupTexture(gl, 1, nap, 256, 256)
  setupTexture(gl, 0, null, art.width, art.height)
  gl.useProgram(light.id)
  gl.uniform1i(light.ink, 0)
  gl.uniform1i(light.fleece, 1)
  function draw(obj, world, local, part, reverse = false) {
    gl.uniformMatrix4fv(light.model, false, world)
    gl.uniformMatrix4fv(light.local, false, local)
    gl.uniform1f(light.part, part)
    gl.frontFace(reverse ? gl.CW : gl.CCW)
    gl.bindVertexArray(obj.vao)
    if (obj.fiber) gl.drawArrays(gl.POINTS, 0, obj.count)
    else gl.drawElements(gl.TRIANGLES, obj.count, gl.UNSIGNED_SHORT, 0)
  }
  function render(frame, camera = {}) {
    const {
      yaw = 0,
      elevation = 7,
      bend = 0,
      dark = false,
      shadow = true,
      width = 384,
      x = 0,
      y = 24,
    } = camera
    const screen = [width, (width * canvas.height) / canvas.width, x, y]
    const scene = geometry.scene(frame, yaw, elevation, bend)
    const { view, p } = scene
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (shadow) {
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(
        gl.SRC_ALPHA,
        gl.ONE_MINUS_SRC_ALPHA,
        gl.ONE,
        gl.ONE_MINUS_SRC_ALPHA
      )
      gl.useProgram(plane.id)
      gl.uniform4fv(plane.frame, screen)
      gl.uniform4f(
        plane.shade,
        scene.floor[0],
        -74 * view[5] - view[6] * scene.floor[2],
        1,
        p.lift
      )
      gl.uniform3f(
        plane.spread,
        Math.abs(view[6]),
        scene.body[12],
        -74 * view[5] - view[6] * scene.body[14]
      )
      gl.uniform1i(plane.night, Number(dark))
      gl.bindVertexArray(null)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.disable(gl.BLEND)
    gl.enable(gl.CULL_FACE)
    gl.enable(gl.DEPTH_TEST)
    gl.useProgram(light.id)
    geometry.mask(c, p)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, art)
    gl.uniform4fv(light.frame, screen)
    gl.uniformMatrix4fv(light.view, false, view)
    for (const name of ["la", "lb", "ra", "rb"])
      gl.uniform3fv(light[name], scene[name])
    gl.uniform3fv(light.lamp, scene.at)
    const m = scene.body
    const sun = [0, 4, 8].map(
      (i) => -0.57143 * m[i] + 0.714286 * m[i + 1] + 0.404061 * m[i + 2]
    )
    gl.uniform3fv(light.sun, geometry.unit(sun))
    gl.uniform1f(light.strength, scene.light)
    gl.uniform2fv(light.visibility, scene.visible)
    gl.uniform4f(light.eyes, p.x * 0.54, 4 + p.y * 0.68, p.leftEye, p.rightEye)
    gl.uniform1f(light.px, 0)
    draw(body, scene.body, identity, 0)
    draw(hair, scene.left, scene.l, -1, true)
    draw(hair, scene.right, scene.r, 1)
    for (const sparkle of scene.stars) draw(star, sparkle, identity, 2)
    if (camera.fuzz !== false) {
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(
        gl.SRC_ALPHA,
        gl.ONE_MINUS_SRC_ALPHA,
        gl.ONE,
        gl.ONE_MINUS_SRC_ALPHA
      )
      gl.uniform1f(light.px, canvas.width / width)
      draw(fur, scene.body, identity, 0)
      draw(fluff, scene.left, scene.l, -1, true)
      draw(fluff, scene.right, scene.r, 1)
      gl.depthMask(true)
      gl.disable(gl.BLEND)
    }
    gl.bindVertexArray(null)
  }
  return { render, gl, canvas }
}

export { create }
