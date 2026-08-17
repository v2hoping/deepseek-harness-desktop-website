'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Language } from '@/lib/i18n'

/** 图片按 1、2、3 顺序循环；每组都有中英文两版。 */
const SLIDE_COUNT = 3
const INTERVAL = 5000

type SlideCopy = { label: string; alt: string }

export function ScreenshotCarousel({
  slides,
  label,
  language,
}: {
  slides: readonly SlideCopy[]
  label: string
  language: Language
}) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const timerRef = useRef<number | null>(null)
  // 实际渲染用的语言：落后于 language，等新语言的图片加载完才跟上，
  // 否则直接换 src 会让 img 短暂变空、露出背后的亮色背景（白闪）。
  const [renderedLanguage, setRenderedLanguage] = useState(language)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (paused) return
    // 用户偏好减少动态效果时不自动轮播，只保留手动切换
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const schedule = () => {
      clearTimer()
      if (document.visibilityState !== 'visible') return
      timerRef.current = window.setTimeout(() => {
        setActive((current) => (current + 1) % SLIDE_COUNT)
      }, INTERVAL)
    }

    schedule()
    // 切后台时暂停，回到前台重新计时
    document.addEventListener('visibilitychange', schedule)
    return () => {
      clearTimer()
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [active, clearTimer, paused])

  useEffect(() => {
    if (language === renderedLanguage) return
    const nextSuffix = language === 'zh' ? 'cn' : 'en'
    let cancelled = false
    let remaining = SLIDE_COUNT

    // 必须等整组图都就绪：等待期间轮播仍在自动推进，只预载当前这张的话，
    // 切换生效时显示的可能是另一张尚未下载完的图，那一帧就是空白（闪动）。
    const settle = () => {
      if (cancelled) return
      remaining -= 1
      if (remaining === 0) setRenderedLanguage(language)
    }

    const preloads = Array.from({ length: SLIDE_COUNT }, (_, index) => {
      const image = new Image()
      let fired = false
      // onload 与下面的 complete 检查可能都触发，只放行一次
      const once = () => {
        if (fired) return
        fired = true
        settle()
      }
      image.onload = once
      image.onerror = once // 失败也放行，否则会永远卡在旧语言
      image.src = `/images/carousel/${index + 1}-${nextSuffix}.png`
      if (image.complete) once()
      return image
    })

    return () => {
      cancelled = true
      preloads.forEach((image) => {
        image.onload = null
        image.onerror = null
      })
    }
  }, [language, renderedLanguage])

  const suffix = renderedLanguage === 'zh' ? 'cn' : 'en'

  return (
    <>
      {/* 画面：堆叠交叉淡入，避免切换时的高度跳动 */}
      {/* 比原来的静态截图略收窄，给底部控制条让出空间 */}
      <div className="relative hidden h-full items-center lg:flex">
        <div className="absolute -left-16 w-[clamp(880px,64vw,1240px)] -translate-y-6">
          {/* 深色底：任何时候图片没画出来，露出的也是接近截图的深色而非亮色背景 */}
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#0d0d0d] shadow-[0_34px_70px_rgba(0,0,0,0.5)]">
            {/* 首屏用第一张撑开容器高度，其余绝对定位叠在上面 */}
            {Array.from({ length: SLIDE_COUNT }, (_, index) => {
              const isActive = index === active
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={index}
                  src={`/images/carousel/${index + 1}-${suffix}.png`}
                  alt={slides[index]?.alt ?? ''}
                  width={2880}
                  height={1800}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  aria-hidden={!isActive}
                  className={`h-auto w-full transition-opacity duration-700 ease-out ${
                    index === 0 ? 'relative' : 'absolute inset-0'
                  } ${isActive ? 'opacity-100' : 'opacity-0'}`}
                />
              )
            })}
          </div>
        </div>
      </div>

      {/* 控制条：页面下方居中，三个半透明圆点 */}
      <div className="pointer-events-none fixed inset-x-0 bottom-10 z-30 hidden justify-center lg:flex">
        <div
          className="pointer-events-auto flex items-center gap-1"
          role="tablist"
          aria-label={label}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {slides.map((slide, index) => {
            const isActive = index === active
            return (
              <button
                key={slide.label}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={slide.label}
                title={slide.label}
                onClick={() => setActive(index)}
                // 圆点只有 10px，外层撑到 24px 保证点得中
                className="group flex size-6 items-center justify-center"
              >
                <span
                  className={`size-2.5 rounded-full transition-colors duration-300 ${
                    isActive ? 'bg-white/80' : 'bg-white/25 group-hover:bg-white/50'
                  }`}
                />
              </button>
            )
          })}
        </div>
      </div>
    </>
  )
}
