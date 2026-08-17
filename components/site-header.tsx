'use client'

import { useEffect, useState } from 'react'
import { GITHUB_API_URL, GITHUB_URL, LANGUAGES, type Language } from '@/lib/i18n'
import { DeepSeekWordmark } from './deepseek-wordmark'
import { GitHubIcon, StarIcon } from './icons'

/** 上次取到的 star 数，用于离线/限流时兜底，避免徽章数字忽然消失。 */
const STAR_CACHE_KEY = 'deepseek-github-stars'

export function SiteHeader({
  copy,
  language,
  onLanguageChange,
}: {
  copy: { languageLabel: string }
  language: Language
  onLanguageChange: (language: Language) => void
}) {
  const [githubStarCount, setGithubStarCount] = useState<number | null>(null)

  useEffect(() => {
    // 先用缓存值渲染，请求回来再覆盖
    const cached = Number(window.localStorage.getItem(STAR_CACHE_KEY))
    if (Number.isFinite(cached) && cached > 0) setGithubStarCount(cached)

    const controller = new AbortController()
    // GitHub 的响应带 cache-control: max-age=60，不加 no-store 的话刷新页面
    // 会直接命中浏览器缓存、拿不到刚变动的 star 数
    fetch(GITHUB_API_URL, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (typeof data?.stargazers_count !== 'number') return
        setGithubStarCount(data.stargazers_count)
        window.localStorage.setItem(STAR_CACHE_KEY, String(data.stargazers_count))
      })
      .catch((error) => {
        // 取不到就沿用缓存值，不打扰用户
        if (error instanceof DOMException && error.name === 'AbortError') return
        console.error('Failed to load GitHub stars', error)
      })
    return () => controller.abort()
  }, [])

  const compactStars =
    githubStarCount === null
      ? null
      : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(
          githubStarCount,
        )
  const starTitle =
    githubStarCount === null ? null : `${githubStarCount.toLocaleString('en-US')} GitHub stars`

  return (
    <header className="fixed inset-x-0 top-0 z-50 mx-auto w-[calc(100%-48px)] max-w-[1140px] pt-2 md:w-[calc(100%-144px)] min-[1560px]:w-[calc(100%-160px)] min-[1560px]:max-w-[1280px]">
      <div className="relative mx-auto flex h-[42px] items-center justify-between rounded-full border border-transparent py-1">
        {/* 页头标识与 deepseek.com/harness 保持一致：deepseek 字标 + Harness 徽标 */}
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={
            githubStarCount === null
              ? 'DeepSeek Harness — GitHub repository'
              : `DeepSeek Harness — GitHub repository, ${githubStarCount.toLocaleString('en-US')} stars`
          }
          className="flex min-w-0 items-center gap-[8px] text-white lg:-translate-x-8"
        >
          <span className="inline-flex shrink-0">
            <DeepSeekWordmark />
          </span>
          {/* 外层 1px 渐变描边 + 外发光，内层深底，与参考站的 Harness 徽标一致 */}
          <span
            className="inline-flex min-w-0 max-w-full items-center rounded-[8px] p-[1px]"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0.08) 35%, rgba(255,255,255,0.04) 65%, rgba(255,255,255,0.5) 100%)',
              boxShadow: '0 0 16px rgba(255,255,255,0.08), 0 0 32px rgba(255,255,255,0.04)',
            }}
          >
            <span className="min-w-0 truncate rounded-[7px] bg-black/25 px-[9px] pb-[3px] pt-[4px] font-mono text-[11px] font-medium leading-none text-white/95">
              Harness
            </span>
          </span>
          {/* GitHub 图标常驻；star 数取回后再追加，避免徽章整体闪现 */}
          <span
            className="ml-0.5 inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2 text-xs font-medium tabular-nums text-white/70"
            title={starTitle ?? undefined}
          >
            <GitHubIcon className="size-3.5 shrink-0 fill-current" />
            {compactStars && (
              <>
                <span className="h-3 w-px shrink-0 bg-white/15" />
                <span className="inline-flex items-center gap-1">
                  <StarIcon className="size-3.5 fill-current" />
                  {compactStars}
                </span>
              </>
            )}
          </span>
        </a>

        <div
          className="flex h-8 items-center rounded-full border border-white/[0.06] p-[3px]"
          aria-label={copy.languageLabel}
        >
          {LANGUAGES.map((item) => {
            const active = item.value === language
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => onLanguageChange(item.value)}
                className={`flex h-6 items-center justify-center rounded-full px-3 text-xs font-medium leading-[18px] transition-colors ${
                  active
                    ? 'bg-white/25 text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-white/50 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>
    </header>
  )
}
