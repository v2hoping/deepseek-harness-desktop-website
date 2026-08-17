'use client'

import dynamic from 'next/dynamic'
import { FluidCanvas } from './fluid-canvas'
import { GridCanvas } from './grid-canvas'

// three.js/R3F 体积较大且只在客户端运行，按需异步加载，不进首屏包。
const WhaleParticles = dynamic(
  () => import('./whale-particles').then((mod) => mod.WhaleParticles),
  { ssr: false },
)

const FADE_MASK = '[mask:linear-gradient(#000000fc_0%,#000000e8_8.98%,transparent_100%)]'

export function ParticleBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0a0a0a]">
      <div className={`absolute inset-0 z-0 overflow-hidden ${FADE_MASK}`}>
        <FluidCanvas />
      </div>
      <WhaleParticles />
      <div className={`absolute inset-0 z-[5] hidden md:block ${FADE_MASK}`}>
        <GridCanvas />
      </div>
    </div>
  )
}
