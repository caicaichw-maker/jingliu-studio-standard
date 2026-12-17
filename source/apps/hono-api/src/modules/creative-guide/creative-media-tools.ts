import { access } from 'node:fs/promises'
import path from 'node:path'

/** A configured desktop directory is authoritative; never use a different install on failure. */
export async function creativeMediaTool(name: 'ffmpeg' | 'ffprobe'): Promise<string> {
  const directory = process.env.MING_MEDIA_TOOLS_DIR
  if (!directory) return name
  const executable = path.resolve(directory, name + (process.platform === 'win32' ? '.exe' : ''))
  try { await access(executable) } catch { throw new Error(`软件自带媒体组件不可用：${executable}；未调用模型`) }
  return executable
}
