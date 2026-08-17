'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'

/* ---------- 参数 ---------- */

export const DIGITILE_LIGHT_DEFAULTS = {
  x: 4.5,
  y: 5.5,
  z: 3,
  range: 14,
  shadeMin: 0.28,
  shadeMax: 2.79,
  followX: 1.05,
}

export const DIGITILE_MOUSE_DEFAULTS = {
  radius: 4.9,
  strength: 0.8,
  decay: 0.2,
  distort: 5,
}

type LightParams = typeof DIGITILE_LIGHT_DEFAULTS
type MouseParams = typeof DIGITILE_MOUSE_DEFAULTS

const GRID = 60 // 采样网格边长
const THRESHOLD = 0.2 // 亮度阈值
const CELL = 0.18 // 单个粒子在世界空间的间距

/* ---------- 着色器 ---------- */

const VERTEX_SHADER = `
  attribute float aOpacity;
  attribute float aIndex;
  attribute float aEdge;
  attribute vec3 aScattered;

  uniform float uTime;
  uniform float uWaveSpeed;
  uniform float uWaveAmount;
  uniform vec2 uMouse;
  uniform float uMouseRadius;
  uniform float uMouseStrength;
  uniform float uMouseDistort;
  uniform float uAssembly;
  uniform float uLoose;
  uniform float uScatter;
  uniform vec3 uLightPos;
  uniform float uLightRange;
  uniform float uShadeMin;
  uniform float uShadeMax;

  varying float vOpacity;
  varying vec3 vWorldPos;
  varying float vAssembly;
  varying float vLight;

  void main() {
    vOpacity = aOpacity;
    vAssembly = uAssembly;

    vec3 targetCenter = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 localOffset = (instanceMatrix * vec4(position, 1.0)).xyz - targetCenter;
    vec3 scatteredCenter = aScattered;
    float assembly = smoothstep(0.0, 1.0, uAssembly);
    vec3 center = mix(scatteredCenter, targetCenter, assembly);
    vec3 pos = center + localOffset;
    vWorldPos = center;

    float loose = uLoose * mix(0.25, 1.0, aEdge) * assembly;
    if (loose > 0.001) {
      vec3 jitter = vec3(
        fract(sin(aIndex * 12.9898) * 43758.5453) - 0.5,
        fract(sin(aIndex * 78.2330) * 12543.1230) - 0.5,
        fract(sin(aIndex * 39.4250) * 26711.7700) - 0.5
      );
      pos += jitter * 0.05 * loose;
      pos.x += sin(uTime * 0.50 + aIndex * 0.53) * 0.06 * loose;
      pos.y += cos(uTime * 0.42 + aIndex * 0.71) * 0.06 * loose;
      pos.z += sin(uTime * 0.36 + aIndex * 0.91) * 0.08 * loose;

      float tail = smoothstep(0.5, 4.5, targetCenter.x) * uLoose * assembly;
      pos.y += sin(uTime * 1.1 - targetCenter.x * 0.7) * 0.1 * tail;
      pos.z += cos(uTime * 0.9 - targetCenter.x * 0.55) * 0.06 * tail;
    }

    if (uScatter > 0.001) {
      float disperse = uScatter * mix(0.5, 1.0, aEdge);
      pos += (scatteredCenter - center) * disperse;
      pos.z += sin(uTime * 0.6 + aIndex * 0.3) * disperse * 0.6;
    }

    if (assembly > 0.95) {
      float effectStrength = (assembly - 0.95) * 20.0;
      float dist = length(center.xy);
      float waveFade = smoothstep(0.0, 3.0, dist);
      float wave = sin(dist * 3.0 - uTime * uWaveSpeed) * uWaveAmount * effectStrength * waveFade;
      pos.z += wave;
    }

    if (assembly > 0.8) {
      float mouseEffect = (assembly - 0.8) * 5.0;
      vec2 toMouse = center.xy - uMouse;
      float mouseDist = length(toMouse);

      if (mouseDist < uMouseRadius && mouseDist > 0.001) {
        float t = 1.0 - mouseDist / uMouseRadius;
        float force = t * t * t * mouseEffect * uMouseStrength;
        vec2 radialDir = toMouse / mouseDist;
        float noiseAngle = sin(aIndex * 0.37 + uTime * 0.5) * uMouseDistort;
        float ca = cos(noiseAngle);
        float sa = sin(noiseAngle);
        vec2 pushDir = vec2(
          radialDir.x * ca - radialDir.y * sa,
          radialDir.x * sa + radialDir.y * ca
        );

        pos.xy += pushDir * force * 2.0;
        pos.z += sin(aIndex * 1.7 + uTime) * force * 0.8;
      }
    }

    if (assembly < 0.9) {
      float scatter = smoothstep(0.9, 0.0, assembly);
      pos.x += sin(uTime * 0.5 + aIndex * 0.1) * 0.2 * scatter;
      pos.y += cos(uTime * 0.4 + aIndex * 0.07) * 0.2 * scatter;
      pos.z += sin(uTime * 0.3 + aIndex * 0.13) * 0.15 * scatter;
    }

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    float lightDist = distance(worldPos.xyz, uLightPos);
    float lit = clamp(1.0 - lightDist / uLightRange, 0.0, 1.0);
    vLight = mix(uShadeMin, uShadeMax, lit * lit);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`

const FRAGMENT_SHADER = `
  varying float vOpacity;
  varying vec3 vWorldPos;
  varying float vAssembly;
  varying float vLight;

  uniform float uTime;
  uniform vec3 uColor;

  void main() {
    float dist = length(vWorldPos.xy);
    float glow = smoothstep(8.0, 0.0, dist) * 0.3 * vAssembly;

    float baseAlpha = mix(0.45, 0.75, vAssembly);
    float alpha = vOpacity * (baseAlpha + glow);
    float shimmer = sin(uTime * 1.5 + vWorldPos.x * 5.0 + vWorldPos.y * 3.0) * 0.1 + 0.9;
    alpha *= shimmer * min(vLight, 1.0);

    vec3 color = (uColor + glow * vec3(0.2, 0.3, 0.5)) * vLight;
    color = mix(
      color,
      color * vec3(1.07, 1.02, 0.94),
      clamp(vLight - 1.0, 0.0, 1.0)
    );
    gl_FragColor = vec4(color, alpha);
  }
`

/* ---------- 图像 → 粒子 ---------- */

type PixelData = {
  positions: Float32Array
  scatteredPositions: Float32Array
  opacities: Float32Array
  edges: Float32Array
  count: number
}

const EMPTY: PixelData = {
  positions: new Float32Array(),
  scatteredPositions: new Float32Array(),
  opacities: new Float32Array(),
  edges: new Float32Array(),
  count: 0,
}

/** 把图片降采样成 60×60 亮度网格，逐格生成一个粒子。 */
function sampleImage(image: HTMLImageElement): PixelData {
  const canvas = document.createElement('canvas')
  canvas.width = GRID
  canvas.height = GRID
  const ctx = canvas.getContext('2d')
  if (!ctx) return EMPTY

  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, GRID, GRID)
  const fit = Math.min(GRID / image.width, GRID / image.height)
  const w = image.width * fit
  const h = image.height * fit
  ctx.drawImage(image, (GRID - w) / 2, (GRID - h) / 2, w, h)

  const data = ctx.getImageData(0, 0, GRID, GRID).data
  const luma = new Float32Array(GRID * GRID)
  for (let i = 0; i < GRID * GRID; i += 1) {
    const p = 4 * i
    luma[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255
  }

  // 5×5 邻域内没有其他亮点 → 视作噪点，丢弃
  const isIsolated = (x: number, y: number) => {
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        if (dx === 0 && dy === 0) continue
        const nx = x + dx
        const ny = y + dy
        if (nx >= 0 && ny >= 0 && nx < GRID && ny < GRID && luma[GRID * ny + nx] > THRESHOLD) {
          return false
        }
      }
    }
    return true
  }

  const positions: number[] = []
  const scattered: number[] = []
  const opacities: number[] = []
  const edges: number[] = []

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      const value = luma[GRID * y + x]
      if (value <= THRESHOLD || isIsolated(x, y)) continue

      positions.push((x - GRID / 2) * CELL, (GRID / 2 - y) * CELL, 0)
      opacities.push(value)

      // 边缘系数：8 邻域里有多少是背景
      let dark = 0
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || luma[GRID * ny + nx] <= THRESHOLD) {
            dark += 1
          }
        }
      }
      edges.push(dark / 8)

      // 未聚合时的散开位置：球面随机分布
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      const radius = 3 * (0.4 + 0.6 * Math.random())
      scattered.push(
        Math.sin(phi) * Math.cos(theta) * radius,
        Math.sin(phi) * Math.sin(theta) * radius,
        Math.cos(phi) * radius * 0.5,
      )
    }
  }

  return {
    positions: new Float32Array(positions),
    scatteredPositions: new Float32Array(scattered),
    opacities: new Float32Array(opacities),
    edges: new Float32Array(edges),
    count: positions.length / 3,
  }
}

/* ---------- 固定帧率驱动 ---------- */

/** Canvas 用 frameloop="never"，由这里以固定 fps 推进，避免高刷屏空烧 GPU。 */
function FrameLimiter({ fps, active = true }: { fps: number; active?: boolean }) {
  const advance = useThree((state) => state.advance)
  const startRef = useRef<number | null>(null)

  useEffect(() => {
    if (!active) return
    let frame = 0
    let last = 0
    const interval = 1000 / fps
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (startRef.current === null) startRef.current = now
      if (now - last < interval) return
      last = now - ((now - last) % interval)
      advance((now - startRef.current) / 1000)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [active, advance, fps])

  return null
}

/* ---------- 粒子网格 ---------- */

function ParticleField({
  pixelData,
  mouse,
  mouseActive,
  mouseHasMoved,
  scroll,
  mouseParams,
  lightParams,
  spin,
  loose,
}: {
  pixelData: PixelData
  mouse: RefObject<{ x: number; y: number }>
  mouseActive: RefObject<boolean>
  mouseHasMoved: RefObject<boolean>
  scroll: RefObject<number>
  mouseParams: MouseParams
  lightParams: LightParams
  spin: boolean
  loose: number
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const groupRef = useRef<THREE.Group>(null)
  const elapsedRef = useRef(0)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const smoothMouse = useRef(new THREE.Vector2(0, 0))
  const inverseMatrix = useMemo(() => new THREE.Matrix4(), [])
  const localPoint = useMemo(() => new THREE.Vector3(), [])
  const { viewport } = useThree()

  const indices = useMemo(() => {
    const arr = new Float32Array(pixelData.count)
    for (let i = 0; i < pixelData.count; i += 1) arr[i] = i
    return arr
  }, [pixelData.count])

  const geometry = useMemo(() => {
    const geo = new THREE.BoxGeometry(0.06, 0.06, 0.018)
    geo.setAttribute('aOpacity', new THREE.InstancedBufferAttribute(pixelData.opacities, 1))
    geo.setAttribute('aIndex', new THREE.InstancedBufferAttribute(indices, 1))
    geo.setAttribute(
      'aScattered',
      new THREE.InstancedBufferAttribute(pixelData.scatteredPositions, 3),
    )
    geo.setAttribute('aEdge', new THREE.InstancedBufferAttribute(pixelData.edges, 1))
    return geo
  }, [indices, pixelData.edges, pixelData.opacities, pixelData.scatteredPositions])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uWaveSpeed: { value: 1.5 },
          uWaveAmount: { value: 0.06 },
          uLightPos: {
            value: new THREE.Vector3(
              DIGITILE_LIGHT_DEFAULTS.x,
              DIGITILE_LIGHT_DEFAULTS.y,
              DIGITILE_LIGHT_DEFAULTS.z,
            ),
          },
          uLightRange: { value: DIGITILE_LIGHT_DEFAULTS.range },
          uShadeMin: { value: DIGITILE_LIGHT_DEFAULTS.shadeMin },
          uShadeMax: { value: DIGITILE_LIGHT_DEFAULTS.shadeMax },
          uColor: { value: new THREE.Color(0.75, 0.8, 0.9) },
          uMouse: { value: new THREE.Vector2(0, 0) },
          uMouseRadius: { value: 1.5 },
          uMouseStrength: { value: 0.4 },
          uMouseDistort: { value: 0.8 },
          uAssembly: { value: 0 },
          uLoose: { value: 0 },
          uScatter: { value: 0 },
        },
      }),
    [],
  )

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    for (let i = 0; i < pixelData.count; i += 1) {
      dummy.position.set(
        pixelData.positions[3 * i],
        pixelData.positions[3 * i + 1],
        pixelData.positions[3 * i + 2],
      )
      const scale = 0.5 + Math.random()
      dummy.scale.set(scale, scale, scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [dummy, pixelData])

  useFrame((state, delta) => {
    elapsedRef.current += delta
    // 0.3s 延迟后用 2.5s 完成聚合，ease-out-cubic
    const raw = Math.max(0, Math.min(1, (elapsedRef.current - 0.3) / 2.5))
    const assembly = 1 - Math.pow(1 - raw, 3)
    const group = groupRef.current
    if (!group) return
    if (raw <= 0) {
      group.scale.setScalar(0)
      return
    }

    const scrolled = scroll.current ?? 0
    const u = material.uniforms

    u.uTime.value = state.clock.getElapsedTime()
    u.uAssembly.value = assembly
    u.uLoose.value = loose
    u.uScatter.value = 1.6 * Math.min(1, 1.5 * scrolled)
    u.uMouseRadius.value = mouseParams.radius
    u.uMouseDistort.value = mouseParams.distort

    const lightX = lightParams.x + smoothMouse.current.x * (lightParams.followX ?? 0)
    u.uLightPos.value.set(lightX, lightParams.y, lightParams.z)
    u.uLightRange.value = lightParams.range
    u.uShadeMin.value = lightParams.shadeMin
    u.uShadeMax.value = lightParams.shadeMax

    const targetStrength = mouseActive.current ? mouseParams.strength : 0
    const currentStrength = u.uMouseStrength.value as number
    u.uMouseStrength.value += (targetStrength - currentStrength) * (1 - Math.pow(0.05, delta))

    const worldX = (mouse.current?.x ?? 0) * viewport.width * 0.5
    const worldY = (mouse.current?.y ?? 0) * viewport.height * 0.5
    if (mouseHasMoved.current) {
      if (currentStrength < 0.01) {
        smoothMouse.current.set(worldX, worldY)
      } else {
        smoothMouse.current.x += (worldX - smoothMouse.current.x) * mouseParams.decay
        smoothMouse.current.y += (worldY - smoothMouse.current.y) * mouseParams.decay
      }
    }
    inverseMatrix.copy(group.matrixWorld).invert()
    localPoint.set(smoothMouse.current.x, smoothMouse.current.y, 0).applyMatrix4(inverseMatrix)
    u.uMouse.value.set(localPoint.x, localPoint.y)

    // 滚动时逐渐熄灭
    const fade = assembly * Math.max(0, 1 - 1.5 * scrolled)
    u.uColor.value.setRGB(0.75 * fade, 0.8 * fade, 0.9 * fade)

    const t = state.clock.getElapsedTime()
    group.rotation.z =
      t * (0.12 * (spin ? 1 : 0) + (1 - assembly) * 0.3) + (spin ? 0 : 0.04 * Math.sin(0.25 * t))
    group.rotation.x = 0.05 * Math.sin(0.08 * t * 0.7)
    group.rotation.y = 0.1 * Math.sin(0.08 * t)
    group.position.y = 0.15 * Math.sin(0.4 * t)
    group.scale.setScalar((0.75 + 0.25 * assembly) * (1 - 0.5 * scrolled))
    group.position.y += 2.5 * scrolled
  })

  return (
    <group ref={groupRef}>
      <instancedMesh ref={meshRef} args={[geometry, material, pixelData.count]} frustumCulled={false} />
    </group>
  )
}

/* ---------- 对外组件 ---------- */

export function HeroDigitileR3F({
  className,
  mouseParams = DIGITILE_MOUSE_DEFAULTS,
  lightParams = DIGITILE_LIGHT_DEFAULTS,
  src = '/images/hero-whale.svg',
  spin = true,
  loose = 0,
}: {
  className?: string
  mouseParams?: MouseParams
  lightParams?: LightParams
  src?: string
  spin?: boolean
  loose?: number
}) {
  const [pixelData, setPixelData] = useState<PixelData | null>(null)
  const mouse = useRef({ x: 0, y: 0 })
  const mouseActive = useRef(false)
  const mouseHasMoved = useRef(false)
  const scroll = useRef(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => setPixelData(sampleImage(image))
    image.src = src
  }, [src])

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      mouseActive.current = true
      mouseHasMoved.current = true
      const container = containerRef.current
      if (!container) return
      const rect = container.getBoundingClientRect()
      mouse.current = {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: -(((event.clientY - rect.top) / rect.height) * 2 - 1),
      }
    }
    const onMouseLeave = () => {
      mouseActive.current = false
    }
    const onVisibilityChange = () => {
      if (document.hidden) mouseActive.current = false
    }
    const onScroll = () => {
      scroll.current = Math.min(1, window.scrollY / window.innerHeight)
    }

    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('mouseleave', onMouseLeave)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseleave', onMouseLeave)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: '100px',
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  if (!pixelData) return null

  return (
    <div ref={containerRef} className={className} style={{ width: '100%', height: '100%' }}>
      <Canvas
        camera={{ position: [0, 0, 18], fov: 50 }}
        gl={{ alpha: true, antialias: true }}
        dpr={[1, 1.5]}
        frameloop="never"
        style={{ background: 'transparent' }}
      >
        <FrameLimiter fps={30} active={visible} />
        <ParticleField
          pixelData={pixelData}
          mouse={mouse}
          mouseActive={mouseActive}
          mouseHasMoved={mouseHasMoved}
          scroll={scroll}
          mouseParams={mouseParams}
          lightParams={lightParams}
          spin={spin}
          loose={loose}
        />
      </Canvas>
    </div>
  )
}

const WHALE_LIGHT = {
  ...DIGITILE_LIGHT_DEFAULTS,
  shadeMin: 0.2,
  shadeMax: 0.4 * DIGITILE_LIGHT_DEFAULTS.shadeMax,
}

export function WhaleParticles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[2] hidden items-center justify-start overflow-hidden md:flex"
      style={{ mixBlendMode: 'screen' }}
    >
      <div className="ml-[50px] h-[620px] w-[620px] -translate-y-[120px] shrink-0">
        <HeroDigitileR3F
          src="/images/hero-whale.svg"
          spin={false}
          loose={1}
          lightParams={WHALE_LIGHT}
        />
      </div>
    </div>
  )
}
