import type { AuthorVersion } from '../../../../../packages/schemas/author-version'
export const defaultAuthorVersions: AuthorVersion[] = [
  { id: 'novel-script-v1', skillKey: 'mingstudio-novel-bounded', stage: 'novel_script', contract: 'novel-script-v1', label: '当前版', version: '1', default: true },
  { id: 'production-assets-v1', skillKey: 'mingstudio-production-bounded', stage: 'production_assets', contract: 'novel-assets-v1', label: '当前版', version: '1', default: true },
  { id: 'production-shots-v1', skillKey: 'mingstudio-production-bounded', stage: 'production_shots', contract: 'novel-shots-v1', label: '当前版', version: '1', default: true },
  { id: 'video-replica-v1', skillKey: 'mingstudio-video-replica', stage: 'video_replica', contract: 'compact-canvas-v1', label: '当前版', version: '1', default: true },
]
