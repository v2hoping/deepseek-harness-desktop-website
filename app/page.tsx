import { LandingPage } from '@/components/landing-page'
import { ParticleBackground } from '@/components/particle-background'

export default function Page() {
  return (
    <main className="relative flex h-dvh flex-col overflow-hidden bg-[#05070b] text-white">
      <div className="pointer-events-none absolute inset-0 z-0">
        <ParticleBackground />
      </div>
      <div className="relative z-10 flex flex-1 flex-col">
        <LandingPage />
      </div>
    </main>
  )
}
