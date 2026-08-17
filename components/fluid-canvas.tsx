'use client'

import { useEffect, useRef } from 'react'

/* ---------- 调参常量 ---------- */

const BRUSH_RADIUS = 0.09
const BRUSH_STRENGTH = 1.8
const MOUSE_SMOOTHING = 0.1
const VELOCITY_SMOOTHING = 0.2
const FLOW_DECAY = 0.925
const DISTORT_BOOST = 2.2
const SWIRL_BOOST = 0.8
const GLOW_INTENSITY = 0.13
const GLOW_COLORS = ['#fff7d1', '#538dca', '#2d448b']
const TIME_SCALE = 28
const NOISE_SCALE = 1.77
const OFFSET_X = -124
const OFFSET_Y = -48
const GRAIN = 0.005
const PALETTE = ['#000000', '#1A3870', '#204a7e', '#eed8aa', '#000000']
const LIGHT_X = 0.89
const LIGHT_Y = 0.46
const LIGHT_CORE = 0.14
const LIGHT_HALO = 0.2
const VIGNETTE = 0.38
const LIGHT_FOLLOW = 0.63
const BLOOM_THRESHOLD = 0.61
const BLOOM_RANGE = 0.18
const BLOOM_STRENGTH = 0.4

/* ---------- 着色器 ---------- */

const VERT = `#version 300 es
in vec4 a_position;
out vec2 vUv;
void main() {
  vUv = a_position.xy * 0.5 + 0.5;
  gl_Position = a_position;
}
`

/** 流场累积：把鼠标位置/速度写进一张低分辨率的 flowmap，并逐帧衰减。 */
const FLOW_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D u_prev;
uniform vec2 u_mouse;
uniform vec2 u_velocity;
uniform float u_brushRadius;
uniform float u_brushStrength;
uniform float u_decay;
out vec4 fragColor;

void main() {
  vec4 prev = texture(u_prev, vUv);

  prev.r *= u_decay;
  prev.gb = mix(vec2(0.5), prev.gb, u_decay);

  float dist = distance(vUv, u_mouse);
  float influence = exp(-dist * dist / (u_brushRadius * u_brushRadius * 0.5));
  influence = max(0.0, influence - 0.01);

  float speed = length(u_velocity);
  float presenceStrength = u_brushStrength * 0.3;
  float velBonus = min(speed * 3.0, 0.7) * u_brushStrength;
  float totalStrength = presenceStrength + velBonus;

  prev.r = max(prev.r, influence * totalStrength);
  float blendAmt = influence * min(totalStrength, 0.4) * 0.3;
  prev.g = mix(prev.g, clamp(u_velocity.x * 2.0 + 0.5, 0.0, 1.0), blendAmt);
  prev.b = mix(prev.b, clamp(u_velocity.y * 2.0 + 0.5, 0.0, 1.0), blendAmt);

  fragColor = prev;
}
`

/** 主渲染：simplex 噪声域扭曲 + flowmap 扰动 + 辉光/泛光/暗角。 */
const RENDER_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec3 u_c1, u_c2, u_c3, u_c4, u_c5;
uniform float u_scale;
uniform vec2 u_offset;
uniform float u_grain;
uniform sampler2D u_flowmap;
uniform float u_distortBoost;
uniform float u_swirlBoost;
uniform float u_glowIntensity;
uniform vec3 u_glowColor1;
uniform vec3 u_glowColor2;
uniform vec3 u_glowColor3;
uniform vec2 u_lightPos;
uniform float u_lightCore;
uniform float u_lightHalo;
uniform float u_vignette;
uniform float u_bloomThreshold;
uniform float u_bloomRange;
uniform float u_bloomStrength;
out vec4 fragColor;

vec3 mod289v3(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289v4(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289v4(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}

float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);
  const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289v3(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;
  vec4 s1=floor(b1)*2.+1.;
  vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);
  m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}

float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}

float fbm(vec3 p){
  float v=0.,amp=.6;vec3 shift=vec3(100.);
  for(int i=0;i<1;i++){v+=amp*snoise(p);p=p*2.+shift;amp*=.4;}
  return v;
}

float fluidNoise(vec2 uv,float t){
  float n1=fbm(vec3(uv*.6,t*.06));
  float n2=fbm(vec3(uv*.6+5.2,t*.06+1.3));
  vec2 w1=vec2(n1,n2)*.6;
  float n3=fbm(vec3((uv+w1)*.7+1.7,t*.05+3.1));
  float n4=fbm(vec3((uv+w1)*.7+9.2,t*.05+5.7));
  vec2 w2=vec2(n3,n4)*.5;
  return fbm(vec3((uv+w1+w2)*.5,t*.04));
}

vec2 curlish(vec2 uv,float t){
  float eps=.02;
  float n=snoise(vec3(uv*.8,t));
  float nx=snoise(vec3((uv+vec2(eps,0.))*.8,t));
  float ny=snoise(vec3((uv+vec2(0.,eps))*.8,t));
  return vec2(-(ny-n)/eps,(nx-n)/eps)*.003;
}

void main(){
  float aspect=u_resolution.x/u_resolution.y;
  vec2 uv=gl_FragCoord.xy/u_resolution;
  vec2 suv=vec2(uv.x*aspect, uv.y) * u_scale + u_offset;
  float t=u_time;

  vec4 flow = texture(u_flowmap, uv);
  float influence = flow.r;
  vec2 flowDir = (flow.gb - 0.5) * 2.0;

  suv += flowDir * influence * u_distortBoost * 0.8;
  float swirlAngle = influence * u_swirlBoost * 2.5;
  float cs = cos(swirlAngle), sn = sin(swirlAngle);
  vec2 delta = suv - vec2(uv.x * aspect, uv.y) * u_scale;
  suv += (mat2(cs, sn, -sn, cs) * delta - delta) * influence;

  vec2 curl=curlish(suv,t*.04);
  vec2 uvD=suv+curl*12.;
  float f=fluidNoise(uvD,t);
  float swirl=snoise(vec3(uvD*.8+f*1.5,t*.035))*.5+.5;
  float n=f*.5+.5;
  vec3 col=mix(u_c1,u_c2,smoothstep(.2,.5,n));
  col=mix(col,u_c3,smoothstep(.35,.65,n+swirl*.25));
  col=mix(col,u_c4,smoothstep(.6,.85,swirl)*.55);
  col=mix(col,u_c5,smoothstep(.5,.8,n*swirl)*.35);

  float glow = smoothstep(0.0, 0.8, influence);
  float glowNoise = snoise(vec3(uvD * 1.5, t * 0.08)) * 0.5 + 0.5;
  float glowDist = smoothstep(0.0, 1.0, influence);
  vec3 glowMix = mix(u_glowColor3, u_glowColor2, glowDist);
  glowMix = mix(glowMix, u_glowColor1, glowDist * glowNoise);
  col = mix(col, glowMix, glow * u_glowIntensity);

  if(u_grain>0.0){
    vec2 flowOffset = (uvD - suv) * u_resolution.y;
    vec2 gp = floor((gl_FragCoord.xy + flowOffset) / 5.0);
    float gr=hash(gp)*2.-1.;
    col+=gr*u_grain;
  }

  float luma=dot(col,vec3(.299,.587,.114));
  float bloom=smoothstep(u_bloomThreshold-u_bloomRange,u_bloomThreshold+u_bloomRange,luma);
  col+=(col*.85+vec3(.15,.145,.13))*bloom*u_bloomStrength;

  float ld=length((uv-u_lightPos)*vec2(aspect,1.));
  float core=exp(-ld*ld*4.5);
  float halo=exp(-ld*1.8);
  col+=vec3(1.,.97,.9)*core*u_lightCore+vec3(.72,.8,1.)*halo*u_lightHalo;

  float vig=1.-smoothstep(.35,.75,length(uv-.5));
  col=mix(col*(1.-u_vignette),col,vig);
  fragColor=vec4(col,1.);
}
`

/* ---------- WebGL 工具 ---------- */

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    Number.parseInt(h.slice(0, 2), 16) / 255,
    Number.parseInt(h.slice(2, 4), 16) / 255,
    Number.parseInt(h.slice(4, 6), 16) / 255,
  ]
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader:', gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createProgram(gl: WebGL2RenderingContext, fragSource: string) {
  const vert = compile(gl, gl.VERTEX_SHADER, VERT)
  const frag = compile(gl, gl.FRAGMENT_SHADER, fragSource)
  if (!vert || !frag) return null
  const program = gl.createProgram()
  if (!program) return null
  gl.attachShader(program, vert)
  gl.attachShader(program, frag)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Link:', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return null
  }
  return program
}

function bindQuad(gl: WebGL2RenderingContext, program: WebGLProgram, buffer: WebGLBuffer) {
  const loc = gl.getAttribLocation(program, 'a_position')
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
}

type Target = { framebuffer: WebGLFramebuffer; texture: WebGLTexture }

function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  data?: Uint8Array | null,
): Target | null {
  const texture = gl.createTexture()
  const framebuffer = gl.createFramebuffer()
  if (!texture || !framebuffer) return null
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data ?? null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return { framebuffer, texture }
}

/* ---------- 组件 ---------- */

export function FluidCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      powerPreference: 'low-power',
    })
    if (!gl) return

    const flowProgram = createProgram(gl, FLOW_FRAG)
    const renderProgram = createProgram(gl, RENDER_FRAG)
    if (!flowProgram || !renderProgram) return

    const quad = gl.createBuffer()
    if (!quad) return
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    const flowUniforms = {
      prev: gl.getUniformLocation(flowProgram, 'u_prev'),
      mouse: gl.getUniformLocation(flowProgram, 'u_mouse'),
      velocity: gl.getUniformLocation(flowProgram, 'u_velocity'),
      brushRadius: gl.getUniformLocation(flowProgram, 'u_brushRadius'),
      brushStrength: gl.getUniformLocation(flowProgram, 'u_brushStrength'),
      decay: gl.getUniformLocation(flowProgram, 'u_decay'),
    }

    const u = {
      time: gl.getUniformLocation(renderProgram, 'u_time'),
      resolution: gl.getUniformLocation(renderProgram, 'u_resolution'),
      scale: gl.getUniformLocation(renderProgram, 'u_scale'),
      offset: gl.getUniformLocation(renderProgram, 'u_offset'),
      grain: gl.getUniformLocation(renderProgram, 'u_grain'),
      flowmap: gl.getUniformLocation(renderProgram, 'u_flowmap'),
      distortBoost: gl.getUniformLocation(renderProgram, 'u_distortBoost'),
      swirlBoost: gl.getUniformLocation(renderProgram, 'u_swirlBoost'),
      glowIntensity: gl.getUniformLocation(renderProgram, 'u_glowIntensity'),
      glowColor1: gl.getUniformLocation(renderProgram, 'u_glowColor1'),
      glowColor2: gl.getUniformLocation(renderProgram, 'u_glowColor2'),
      glowColor3: gl.getUniformLocation(renderProgram, 'u_glowColor3'),
      c1: gl.getUniformLocation(renderProgram, 'u_c1'),
      c2: gl.getUniformLocation(renderProgram, 'u_c2'),
      c3: gl.getUniformLocation(renderProgram, 'u_c3'),
      c4: gl.getUniformLocation(renderProgram, 'u_c4'),
      c5: gl.getUniformLocation(renderProgram, 'u_c5'),
      lightPos: gl.getUniformLocation(renderProgram, 'u_lightPos'),
      lightCore: gl.getUniformLocation(renderProgram, 'u_lightCore'),
      lightHalo: gl.getUniformLocation(renderProgram, 'u_lightHalo'),
      vignette: gl.getUniformLocation(renderProgram, 'u_vignette'),
      bloomThreshold: gl.getUniformLocation(renderProgram, 'u_bloomThreshold'),
      bloomRange: gl.getUniformLocation(renderProgram, 'u_bloomRange'),
      bloomStrength: gl.getUniformLocation(renderProgram, 'u_bloomStrength'),
    }

    let width = 0
    let height = 0
    let flowWidth = 0
    let flowHeight = 0
    let targetA: Target | null = null
    let targetB: Target | null = null
    let swap = false
    let frame = 0
    let visible = true
    const start = performance.now()
    let lastFrame = 0
    const frameInterval = 1000 / 30

    const pointer = { x: 0.5, y: 0.5, smoothX: 0.5, smoothY: 0.5, svx: 0, svy: 0 }

    const isCoarse = window.matchMedia('(hover: none), (pointer: coarse)').matches
    const isWindows =
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
        ?.platform === 'Windows' || navigator.userAgent.includes('Windows')
    // 触屏设备与 Windows 不启用鼠标交互/光斑（与原站一致）
    const interactive = !isCoarse && !isWindows

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      width = Math.round(canvas!.clientWidth * dpr)
      height = Math.round(canvas!.clientHeight * dpr)
      canvas!.width = width
      canvas!.height = height
      flowWidth = Math.max(1, Math.round(width / 4))
      flowHeight = Math.max(1, Math.round(height / 4))
      // flowmap 初值：r=0 无影响，gb=128 表示方向 0
      const seed = new Uint8Array(flowWidth * flowHeight * 4)
      for (let i = 0; i < flowWidth * flowHeight; i += 1) {
        seed[4 * i] = 0
        seed[4 * i + 1] = 128
        seed[4 * i + 2] = 128
        seed[4 * i + 3] = 255
      }
      targetA = createTarget(gl!, flowWidth, flowHeight, seed)
      targetB = createTarget(gl!, flowWidth, flowHeight, seed)
    }

    function onMouseMove(event: MouseEvent) {
      const rect = canvas!.getBoundingClientRect()
      pointer.x = (event.clientX - rect.left) / rect.width
      pointer.y = 1 - (event.clientY - rect.top) / rect.height
    }

    resize()
    if (interactive) window.addEventListener('mousemove', onMouseMove)

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    observer.observe(canvas)

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (!visible || now - lastFrame < frameInterval || !targetA || !targetB) return
      lastFrame = now - ((now - lastFrame) % frameInterval)

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const nextWidth = Math.round(canvas.clientWidth * dpr)
      const nextHeight = Math.round(canvas.clientHeight * dpr)
      if (nextWidth !== width || nextHeight !== height) resize()

      pointer.smoothX += (pointer.x - pointer.smoothX) * MOUSE_SMOOTHING
      pointer.smoothY += (pointer.y - pointer.smoothY) * MOUSE_SMOOTHING
      pointer.svx += ((pointer.x - pointer.smoothX) * 0.5 - pointer.svx) * VELOCITY_SMOOTHING
      pointer.svy += ((pointer.y - pointer.smoothY) * 0.5 - pointer.svy) * VELOCITY_SMOOTHING

      const read = swap ? targetA! : targetB!
      const write = swap ? targetB! : targetA!
      swap = !swap

      // Pass 1：更新流场
      gl.bindFramebuffer(gl.FRAMEBUFFER, write.framebuffer)
      gl.viewport(0, 0, flowWidth, flowHeight)
      gl.useProgram(flowProgram)
      bindQuad(gl, flowProgram, quad)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, read.texture)
      gl.uniform1i(flowUniforms.prev, 0)
      gl.uniform2f(flowUniforms.mouse, pointer.smoothX, pointer.smoothY)
      gl.uniform2f(flowUniforms.velocity, pointer.svx, pointer.svy)
      gl.uniform1f(flowUniforms.brushRadius, BRUSH_RADIUS)
      gl.uniform1f(flowUniforms.brushStrength, interactive ? BRUSH_STRENGTH : 0)
      gl.uniform1f(flowUniforms.decay, FLOW_DECAY)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      // Pass 2：主渲染
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, width, height)
      gl.useProgram(renderProgram)
      bindQuad(gl, renderProgram, quad)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, write.texture)
      gl.uniform1i(u.flowmap, 0)
      gl.uniform1f(u.time, ((performance.now() - start) * 0.001 * TIME_SCALE) / 100)
      gl.uniform2f(u.resolution, width, height)
      gl.uniform1f(u.scale, NOISE_SCALE)
      gl.uniform2f(u.offset, OFFSET_X / 100, OFFSET_Y / 100)
      gl.uniform1f(u.grain, GRAIN)
      gl.uniform1f(u.distortBoost, DISTORT_BOOST)
      gl.uniform1f(u.swirlBoost, SWIRL_BOOST)
      gl.uniform1f(u.glowIntensity, GLOW_INTENSITY)

      const lightX = LIGHT_X + (pointer.smoothX - LIGHT_X) * LIGHT_FOLLOW
      gl.uniform2f(u.lightPos, interactive ? lightX : LIGHT_X, LIGHT_Y)
      gl.uniform1f(u.lightCore, isWindows ? 0 : LIGHT_CORE)
      gl.uniform1f(u.lightHalo, isWindows ? 0 : LIGHT_HALO)
      gl.uniform1f(u.vignette, VIGNETTE)
      gl.uniform1f(u.bloomThreshold, BLOOM_THRESHOLD)
      gl.uniform1f(u.bloomRange, BLOOM_RANGE)
      gl.uniform1f(u.bloomStrength, BLOOM_STRENGTH)

      ;[u.c1, u.c2, u.c3, u.c4, u.c5].forEach((loc, i) => {
        const [r, g, b] = hexToRgb(PALETTE[i] ?? '#000000')
        gl.uniform3f(loc, r, g, b)
      })
      ;[u.glowColor1, u.glowColor2, u.glowColor3].forEach((loc, i) => {
        const [r, g, b] = hexToRgb(GLOW_COLORS[i] ?? '#ffffff')
        gl.uniform3f(loc, r, g, b)
      })

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      if (interactive) window.removeEventListener('mousemove', onMouseMove)
      observer.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
}
