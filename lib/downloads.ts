export type Platform = 'mac' | 'windows'

/**
 * 安装包直链。
 *
 * 原站是 `/api/downloads/{platform}` 由服务端 302 到这里；本项目是纯静态部署，
 * 没有服务端，因此按钮直接指向最终地址。同时 `public/_redirects` 也保留了
 * `/api/downloads/*` → 同一地址的 302，老链接照样能用。
 *
 * 发新版本时改这里（以及 _redirects 里的同名条目）即可。
 */
/**
 * macOS 会给下载来的应用打上 quarantine 标记，未签名应用首次打开会被 Gatekeeper 拦下。
 * 这条命令清除该标记；点击下载 Mac 版时会一并复制到剪贴板。
 */
export const MAC_QUARANTINE_COMMAND =
  'xattr -dr com.apple.quarantine "/Applications/DeepSeek Harness.app"'

export const DOWNLOAD_URLS: Record<Platform, string> = {
  mac: 'https://modelscope.cn/models/v2hoping/deepseek-harness-desktop/resolve/master/DeepSeek-Harness-0.1.0-arm64.dmg',
  windows:
    'https://modelscope.cn/models/v2hoping/deepseek-harness-desktop/resolve/master/DeepSeek-Harness-0.1.0-x64.exe',
}
