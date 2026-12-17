import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { resolveProjectDataRepoRoot } from '../asset/project-data-root'

export type MediaSettings = { mediaDirectory: string; draftDirectory: string; readDirectories: string[] }
export const mediaSettingsFile = (): string => process.env.MING_MEDIA_SETTINGS_PATH || path.join(resolveProjectDataRepoRoot(), '.data', 'media-settings.json')
export const defaultMediaDirectory = (): string => path.join(resolveProjectDataRepoRoot(), 'assets', 'public')
export function readMediaSettings(file = mediaSettingsFile(), defaultRoot = defaultMediaDirectory()): MediaSettings {
  if (!fs.existsSync(file)) return { mediaDirectory: defaultRoot, draftDirectory: '', readDirectories: [defaultRoot] }
  const value: unknown = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!value || typeof value !== 'object') throw new Error('媒体目录配置格式错误')
  const data = value as Record<string, unknown>
  if (typeof data.mediaDirectory !== 'string' || !path.isAbsolute(data.mediaDirectory) || typeof data.draftDirectory !== 'string'
    || !Array.isArray(data.readDirectories) || data.readDirectories.some(root => typeof root !== 'string' || !path.isAbsolute(root))) throw new Error('媒体目录配置缺少有效路径')
  return { mediaDirectory: data.mediaDirectory, draftDirectory: data.draftDirectory, readDirectories: [...new Set([data.mediaDirectory, ...data.readDirectories as string[], defaultRoot])] }
}
export function writableDirectory(value: string): string {
  if (!value.trim() || !path.isAbsolute(value)) throw new Error('请选择完整的文件夹路径')
  const root = fs.realpathSync(value)
  if (!fs.statSync(root).isDirectory() || root === path.parse(root).root) throw new Error('请选择具体文件夹，不能选择磁盘根目录')
  fs.accessSync(root, fs.constants.R_OK | fs.constants.W_OK)
  return root
}
export function saveMediaSettings(input: { mediaDirectory: string; draftDirectory: string }, file = mediaSettingsFile(), defaultRoot = defaultMediaDirectory()): MediaSettings {
  const previous = readMediaSettings(file, defaultRoot)
  const mediaDirectory = writableDirectory(input.mediaDirectory)
  const draftDirectory = input.draftDirectory.trim() ? writableDirectory(input.draftDirectory) : ''
  if (draftDirectory && ['draft_info.json','draft_content.json'].some(name => fs.existsSync(path.join(draftDirectory, name)))) throw new Error('请选择剪映草稿总目录，不能选择某一条草稿的文件夹')
  if (draftDirectory && (mediaDirectory === draftDirectory || mediaDirectory.startsWith(draftDirectory + path.sep))) throw new Error('媒体存放目录不能位于剪映草稿目录中')
  const next = { mediaDirectory, draftDirectory, readDirectories: [...new Set([mediaDirectory, previous.mediaDirectory, ...previous.readDirectories, defaultRoot])] }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temporary = `${file}.${randomUUID()}.tmp`
  fs.writeFileSync(temporary, JSON.stringify(next, null, 2), { flag: 'wx' }); fs.renameSync(temporary, file)
  return next
}
