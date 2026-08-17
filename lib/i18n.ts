export type Language = 'zh' | 'en'

export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'zh', label: '中文' },
  { value: 'en', label: 'EN' },
]

export const GITHUB_URL = 'https://github.com/v2hoping/deepseek-harness-desktop'

/** 由 GITHUB_URL 推导，改仓库只需改上面一处。 */
export const GITHUB_API_URL = GITHUB_URL.replace(
  'https://github.com/',
  'https://api.github.com/repos/',
)

export const LANGUAGE_STORAGE_KEY = 'deepseek-landing-language'

export const copy = {
  zh: {
    header: {
      languageLabel: '切换语言',
    },
    hero: {
      desktopTitle: 'DeepSeek Harness 桌面端',
      desktopDescription: '基于官方 DeepSeek Harness 持续构建的桌面端。',
      desktopFeatures: '支持快速获得 API Key、充值、用量、账单。',
      communityNotice: '由社区维护的开源项目，非官方产品',
      downloadMac: '下载 Mac 版',
      downloadWindows: '下载 Windows 版',
      downloadNotes: {
        mac: {
          label: '安装完成后，首次打开需在终端执行以下命令，解除隔离标记',
          copied: '命令已复制到剪贴板',
        },
        windows: {
          label: '安装时若出现 Windows 已保护你的电脑，点击「更多信息」→「仍要运行」即可继续。',
        },
      },
      carouselLabel: '选择展示画面',
      slides: [
        { label: '快速获得', alt: '配置 API 密钥，快速开始使用' },
        { label: '客户端', alt: 'DeepSeek Harness 桌面端对话界面' },
        { label: '账户', alt: 'DeepSeek Harness 桌面端账户管理' },
      ],
    },
  },
  en: {
    header: {
      languageLabel: 'Change language',
    },
    hero: {
      desktopTitle: 'DeepSeek Harness Desktop',
      desktopDescription: 'A desktop app continuously built on the official DeepSeek Harness.',
      desktopFeatures: 'Get an API key, top up, and track usage and billing.',
      communityNotice: 'A community-maintained open-source project. Not an official product.',
      downloadMac: 'Download for Mac',
      downloadWindows: 'Download for Windows',
      downloadNotes: {
        mac: {
          label: 'After installing, run this in Terminal once to clear the quarantine flag:',
          copied: 'Command copied to clipboard',
        },
        windows: {
          label:
            'If “Windows protected your PC” appears, click “More info” → “Run anyway” to continue.',
        },
      },
      carouselLabel: 'Choose a screenshot',
      slides: [
        { label: 'Quick Start', alt: 'Add an API key to get started' },
        { label: 'Client', alt: 'DeepSeek Harness Desktop chat interface' },
        { label: 'Account', alt: 'DeepSeek Harness Desktop account management' },
      ],
    },
  },
} as const

export type Copy = (typeof copy)['zh']
