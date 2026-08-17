import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Deepseek Harness桌面端',
  description:
    '深度求索（DeepSeek），探索未至之境。免费体验全新旗舰模型，调用最新 DeepSeek 模型 API。',
  icons: {
    icon: '/icon.svg',
    apple: '/apple-icon.png',
  },
}

// 整站是深色的。若声明为 light，浏览器的画布底色是白色，
// 切换语言这类大面积重绘时露出的空隙就会闪白。
export const viewport: Viewport = {
  themeColor: '#05070b',
  colorScheme: 'dark',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN" className="bg-background">
      <head>
        {/* 页头 star 数要请求 GitHub，提前做 DNS/TLS 握手，少等几百毫秒 */}
        <link rel="preconnect" href="https://api.github.com" crossOrigin="" />
        <link rel="dns-prefetch" href="https://api.github.com" />
        {/* 自托管字体：整套 Noto Sans SC 子集由本地 CSS 声明，按 unicode-range 懒加载 */}
        <link rel="stylesheet" href="/fonts/noto-sans-sc.css" />
        <link
          rel="preload"
          href="/fonts/noto-sans-sc/feb57b2dc8f29018-s.p.2oake-hnrh7m_.woff2"
          as="font"
          type="font/woff2"
          crossOrigin=""
        />
        <link rel="preload" href="/fonts/dm-sans-400.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/dm-sans-500.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" as="image" href="/images/carousel/1-cn.png" />
        {/* 另一语言的整组图在 HTML 解析阶段就开始取，不必等 React hydration。
            用 prefetch（最低优先级），不与首屏图片和脚本抢带宽。 */}
        <link rel="prefetch" as="image" href="/images/carousel/1-en.png" />
        <link rel="prefetch" as="image" href="/images/carousel/2-en.png" />
        <link rel="prefetch" as="image" href="/images/carousel/3-en.png" />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
