import { desktopMediaApi } from './desktopMediaApi'

const LOCAL_ASSET_PREFIX = '/assets/local/'

export type RevealLocalMediaResult =
  | { status: 'revealed'; path: string; message: string }
  | { status: 'opened-folder'; path: string; message: string }
  | { status: 'external'; message: string }
  | { status: 'not-found'; message: string }
  | { status: 'unsupported'; message: string }

/** 从本机素材 URL 提取 /assets/local/ 之后的相对路径（非本机 URL 返回空串） */
export function extractLocalAssetKeyFromUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed) return ''
  let pathname = trimmed
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) return ''
      pathname = parsed.pathname
    } catch {
      return ''
    }
  }
  if (!pathname.startsWith(LOCAL_ASSET_PREFIX)) return ''
  try {
    const decoded = decodeURIComponent(pathname.slice(LOCAL_ASSET_PREFIX.length))
    const normalized = decoded.replace(/\\/g, '/').replace(/^\/+/, '')
    if (!normalized || normalized.includes('\0')) return ''
    const parts = normalized.split('/')
    if (parts.some((seg) => !seg || seg === '.' || seg === '..' || seg.includes(':'))) return ''
    return parts.join('/')
  } catch {
    return ''
  }
}

function joinLocalPath(root: string, relativeSubdir: string): string {
  const sep = root.includes('\\') ? '\\' : '/'
  const cleanRoot = root.replace(/[\\/]+$/, '')
  const cleanSub = relativeSubdir.replace(/^[\\/]+|[\\/]+$/g, '').replace(/[\\/]+/g, sep)
  return cleanSub ? `${cleanRoot}${sep}${cleanSub}` : cleanRoot
}

/**
 * 零复制直接打开素材在本机硬盘中的存放位置（优先高亮选中单个文件）：
 * 1. 新版桌面端：直接走 window.mingDesktop.revealLocalAsset -> shell.showItemInFolder 精准高亮文件
 * 2. 未重启桌面外壳时的平滑降级：读取 mediaDirectory 并用 openFolder 打开对应子文件夹（如 doubao / gen / uploads）
 * 3. 外链素材：返回 status='external'，由调用方提示先存本机或另存副本
 */
export async function revealLocalMediaFile(url: string): Promise<RevealLocalMediaResult> {
  const relKey = extractLocalAssetKeyFromUrl(url)
  if (!relKey) {
    return {
      status: 'external',
      message: '该素材目前是云端外链，尚未存到本机文件夹（可先点「外链 · 存本机」或使用另存副本）',
    }
  }

  const desktop = typeof window !== 'undefined' ? window.mingDesktop : undefined
  if (!desktop) {
    return {
      status: 'unsupported',
      message: '仅桌面客户端支持直接打开本机存放位置',
    }
  }

  // 策略 1：Electron 主进程直接解析并高亮选中单个具体文件
  if (typeof desktop.revealLocalAsset === 'function') {
    const res = await desktop.revealLocalAsset(url)
    if (res?.revealed && res.path) {
      return {
        status: 'revealed',
        path: res.path,
        message: '已打开存放位置并选中该文件',
      }
    }
  }

  // 策略 2：若后端有 resolve-local 且桌面端有 revealFile
  if (typeof desktop.revealFile === 'function') {
    try {
      const resolved = await desktopMediaApi.resolveLocal(url)
      if (resolved?.path) {
        await desktop.revealFile(resolved.path)
        return {
          status: 'revealed',
          path: resolved.path,
          message: '已打开存放位置并选中该文件',
        }
      }
    } catch {
      // 回落到打开所在子文件夹
    }
  }

  // 策略 3：未重启桌面外壳时用现有 openFolder 打开所在子目录（零复制）
  if (typeof desktop.openFolder === 'function') {
    try {
      const settings = await desktopMediaApi.settings()
      const root = settings.mediaDirectory?.trim()
      if (root) {
        const segments = relKey.split('/')
        const subDirRel = segments.length > 1 ? segments.slice(0, -1).join('/') : ''
        const candidateDir = subDirRel ? joinLocalPath(root, subDirRel) : root
        try {
          await desktop.openFolder(candidateDir)
          return {
            status: 'opened-folder',
            path: candidateDir,
            message: '已打开素材所在文件夹（重启一次客户端后可精准高亮选中该文件）',
          }
        } catch {
          await desktop.openFolder(root)
          return {
            status: 'opened-folder',
            path: root,
            message: '已打开素材存放总目录',
          }
        }
      }
    } catch {
      // fall through
    }
  }

  return {
    status: 'not-found',
    message: '未在本机素材目录中找到该文件，可能已被移动或清理',
  }
}
