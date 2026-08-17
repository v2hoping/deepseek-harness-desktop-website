/** @type {import('next').NextConfig} */
const nextConfig = {
  // 静态导出：产出纯静态 out/ 目录，可直接文件夹上传到 Cloudflare Pages。
  output: 'export',
  images: {
    // 静态导出没有图片优化服务器；站内图片均为本地资源，直接原样输出。
    unoptimized: true,
  },
  // 让 /path 产出 path/index.html，配合 Pages 的静态路由更稳。
  trailingSlash: true,
}

export default nextConfig
