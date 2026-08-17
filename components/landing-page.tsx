'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { DOWNLOAD_URLS, MAC_QUARANTINE_COMMAND, type Platform } from '@/lib/downloads'
import { copy as translations, LANGUAGE_STORAGE_KEY, type Language } from '@/lib/i18n'
import { AppleIcon, CheckIcon, InfoIcon, WindowsIcon } from './icons'
import { ScreenshotCarousel } from './screenshot-carousel'
import { SiteHeader } from './site-header'

export function LandingPage() {
  const [language, setLanguage] = useState<Language>('zh')

  useEffect(() => {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (stored === 'zh' || stored === 'en') {
      setLanguage(stored)
      return
    }
    // 没手动选过，就跟随浏览器语言：zh 开头用中文，其余一律英文
    const preferred = (navigator.languages?.[0] ?? navigator.language ?? '').toLowerCase()
    setLanguage(preferred.startsWith('zh') ? 'zh' : 'en')
  }, [])

  useEffect(() => {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
    document.title = language === 'zh' ? 'Deepseek Harness桌面端' : 'DeepSeek Harness Desktop'
  }, [language])

  // 只记住用户主动的选择；自动识别的结果不写入，
  // 否则浏览器语言变了也会被旧的识别结果一直覆盖
  const handleLanguageChange = (next: Language) => {
    setLanguage(next)
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next)
  }

  const t = useMemo(() => translations[language], [language])

  // 悬浮哪个按钮就显示哪条安装说明；鼠标移到说明区上也保持显示
  const [activeNote, setActiveNote] = useState<Platform | null>(null)
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<number | null>(null)

  useEffect(() => () => {
    if (copiedTimer.current) window.clearTimeout(copiedTimer.current)
  }, [])

  const startDownload = (platform: Platform) => {
    const link = document.createElement('a')
    link.href = DOWNLOAD_URLS[platform]
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  const handleDownload = async (platform: Platform) => {
    startDownload(platform)
    if (platform !== 'mac') return
    // Mac 需要手动解除隔离，顺手把命令放进剪贴板，省得用户照着敲
    try {
      await navigator.clipboard.writeText(MAC_QUARANTINE_COMMAND)
      setCopied(true)
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current)
      copiedTimer.current = window.setTimeout(() => setCopied(false), 4000)
    } catch {
      // 剪贴板不可用（非安全上下文或用户拒绝）时，说明区里的命令仍可手动复制
    }
  }

  const note = activeNote ? t.hero.downloadNotes[activeNote] : null
  const showMacCopied = copied && (activeNote === 'mac' || activeNote === null)

  return (
    <>
      <SiteHeader copy={t.header} language={language} onLanguageChange={handleLanguageChange} />

      <main className="mx-auto grid h-full w-[calc(100%-48px)] max-w-[1140px] items-center gap-10 pt-[50px] md:w-[calc(100%-144px)] lg:grid-cols-[minmax(0,0.86fr)_minmax(560px,1.14fr)] lg:gap-8 min-[1560px]:w-[calc(100%-160px)] min-[1560px]:max-w-[1280px]">
        <div className="relative z-10 -translate-y-4 lg:-translate-x-8 lg:-translate-y-7">
          {/* 字距随语言切换：拉丁文收紧 -0.02em，中文改用 0.2px，与参考站一致 */}
          {/* break-keep：中文词不被拆开，只在空格处折行，避免出现「桌面 / 端」 */}
          <h1
            className="ds-text-hero max-w-[590px] break-keep text-white"
            style={{ letterSpacing: language === 'zh' ? '0.2px' : '-0.02em' }}
          >
            {t.hero.desktopTitle}
          </h1>
          <p className="ds-text-body mt-6 max-w-[550px] text-white/50 md:mt-8">
            {t.hero.desktopDescription}
          </p>
          {/* 段间距 8px，与参考站两段描述之间的节奏一致 */}
          <p className="ds-text-body mt-2 max-w-[550px] text-white/50">{t.hero.desktopFeatures}</p>

          <div className="mt-4 flex max-w-[550px] items-center gap-2 text-[13px] leading-5 text-white/45">
            <InfoIcon className="size-4 shrink-0 text-white/55" />
            <span>{t.hero.communityNotice}</span>
          </div>

          {/* 按钮与说明同处一个容器：鼠标在两者之间移动不会触发 mouseleave，
              说明区因而不会闪断；离开整块才收起 */}
          <div className="relative mt-6 md:mt-7" onMouseLeave={() => setActiveNote(null)}>
            {/* grid + w-fit：两列等宽取较长的那个按钮，容器仍只占内容宽度 */}
            <div className="grid w-fit gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleDownload('mac')}
                onMouseEnter={() => setActiveNote('mac')}
                onFocus={() => setActiveNote('mac')}
                className="ds-btn-primary ds-btn-m whitespace-nowrap"
              >
                <AppleIcon className="size-[15px] shrink-0 fill-current" />
                {t.hero.downloadMac}
              </button>
              <button
                type="button"
                onClick={() => handleDownload('windows')}
                onMouseEnter={() => setActiveNote('windows')}
                onFocus={() => setActiveNote('windows')}
                className="ds-btn-primary ds-btn-m whitespace-nowrap"
              >
                <WindowsIcon className="size-[15px] shrink-0 fill-current" />
                {t.hero.downloadWindows}
              </button>
            </div>

            {/* 绝对定位：说明浮在按钮下方，不占文档流，因此不会推动按钮和上方文案。
                外层的 pt-3 既是与按钮的间距，也归属说明区，鼠标经过时不会误判为移出。
                宽度上限 410px = 标题 “DeepSeek Harness” 那一行的宽度。 */}
            {(note || copied) && (
              <div
                className="absolute left-0 top-full z-20 w-full max-w-[410px] pt-3"
                role="status"
                aria-live="polite"
              >
                <div className="rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-3 text-[13px] leading-5 text-white/50 shadow-[0_10px_30px_rgba(0,0,0,0.25)] backdrop-blur-md">
                  {showMacCopied ? (
                    <span className="inline-flex items-center gap-1.5 text-white/75">
                      <CheckIcon className="size-4 shrink-0 text-emerald-400/90" />
                      {t.hero.downloadNotes.mac.copied}
                    </span>
                  ) : (
                    <>
                      <span>{note?.label}</span>
                      {activeNote === 'mac' && (
                        <code className="mt-1.5 block select-all font-mono text-[12px] leading-5 text-white/75">
                          {MAC_QUARANTINE_COMMAND}
                        </code>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <ScreenshotCarousel
          slides={t.hero.slides}
          label={t.hero.carouselLabel}
          language={language}
        />
      </main>
    </>
  )
}
