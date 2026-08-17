# deepseek-harness-desktop-website

[www.dshdesktop.cn](https://www.dshdesktop.cn/) 的复刻实现：DeepSeek Harness 桌面端的落地页。

Next.js 15 (App Router) + React 19 + Tailwind CSS v4 + three.js / react-three-fiber，
以 **纯静态导出** 产出，可直接文件夹上传部署到 Cloudflare Pages。

## 页面构成

三层背景叠加，从下到上：

| 层 | 组件 | 说明 |
| --- | --- | --- |
| z-0 | `components/fluid-canvas.tsx` | WebGL2 双 pass 流体：低分辨率 flowmap 记录鼠标轨迹并衰减，主 pass 用 simplex 噪声做域扭曲，叠加辉光、泛光、暗角 |
| z-2 | `components/whale-particles.tsx` | R3F 粒子鲸鱼：把 `hero-whale.svg` 降采样成 60×60 亮度网格，逐格生成一个 InstancedMesh 粒子，自定义着色器控制聚合/离散/鼠标推开 |
| z-5 | `components/grid-canvas.tsx` | Canvas 2D 点阵：受鼠标推开后弹簧回弹，全场静止时自动停帧 |

前景是 `components/landing-page.tsx`（中英切换、下载按钮）与
`components/screenshot-carousel.tsx`（右侧截图轮播，1→2→3 循环，页面下方圆点手动切换）。

页头标识、标题、正文与按钮的字体和标度取自 [deepseek.com/harness](https://www.deepseek.com/harness/)：
`.ds-text-hero`、`.ds-text-body`、`.ds-btn-primary` / `.ds-btn-m` 定义在 `app/globals.css`，
数值与参考站的 computed style 逐项对齐（含中文标题字距改用 `0.2px` 的处理）。

三个动画层都做了 30fps 限帧 + `IntersectionObserver` 离屏暂停；鲸鱼层的 R3F Canvas 用
`frameloop="never"` 由外部手动推进，避免高刷屏空烧 GPU。

## 外部依赖处理

构建期**不请求任何第三方域名**；运行期只有一个外部请求 —— 页头 star 数实时读取
`api.github.com`（见下）。除此之外全部资源自托管：

- **字体**：DM Sans 400/500/700 与 Fragment Mono（取自 deepseek.com/harness，用于标题、正文、
  按钮和页头 Harness 徽标），以及 Noto Sans SC 的 101 个 unicode-range 子集（中文回退），
  全部下载到 `public/fonts/`。不走 Google Fonts，也不用 `next/font/google`（那会在构建期联网）。
  中文子集仍按 unicode-range 懒加载，首屏只取需要的几个。
- **图标**：lucide 与品牌图标全部内联为 SVG（`components/icons.tsx`），不引入图标库。
- **图片**：轮播截图与鲸鱼图形均为本地资源。`next.config.mjs` 里
  `images.unoptimized` 关掉了图片优化服务（静态导出没有该服务）。
- **three.js**：通过 `next/dynamic` 异步加载，不进首屏包（首屏 JS 约 116 kB）。
- **安装包**：站外链接，指向 ModelScope 上的 dmg / exe。
- **GitHub star 数**：页头徽章在客户端请求 `api.github.com` 实时获取，结果写入
  `localStorage`；接口失败或触发限流（未认证 60 次/小时/IP）时沿用上次的值，
  完全取不到就只显示 GitHub 图标，不影响页面其余部分。

## 开发

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # 产出 out/
```

## 部署到 Cloudflare Pages

`npm run build` 后直接把 **`out/` 目录**拖到 Cloudflare Pages 上传即可（约 7.4 MB / 138 个文件）。
无需构建命令、无需环境变量、无需任何绑定。

若改用 Git 集成，构建配置为：

- Build command: `npm run build`
- Build output directory: `out`

产物里已包含两个 Pages 配置文件：

- `_redirects` —— 保留原站的 `/api/downloads/mac`、`/api/downloads/windows` 路径，302 到安装包直链
- `_headers` —— 字体/图片长缓存

## 需要手动更新的数据

静态站点没有后端，以下两处是写死的，发版时改一下：

| 内容 | 位置 |
| --- | --- |
| 安装包地址 | `lib/downloads.ts` 与 `public/_redirects`（两处保持一致） |
| GitHub 仓库地址 | `lib/i18n.ts` 的 `GITHUB_URL`（star 接口地址由它推导） |

## 声明

这是对公开页面的复刻实现，用于学习与自部署。DeepSeek 相关名称与标识归其权利人所有；
本项目与 DeepSeek 官方无关。
