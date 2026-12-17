import { z } from 'zod'
import type { AppContext } from '../../types'
import { AuthorVersionSchema, AUTHOR_CONTRACTS, type AuthorStage, type AuthorVersion } from '../../../../../packages/schemas/author-version'
import { AppError } from '../../middleware/error'

export async function getAuthorVersions(c: AppContext): Promise<AuthorVersion[]> {
  const bridge = String(c.env.AGENTS_BRIDGE_BASE_URL || '').replace(/\/+$/, ''), token = String(c.env.AGENTS_BRIDGE_TOKEN || '')
  if (!bridge || !token) throw new AppError('本机 Agent 连接未配置，无法读取指令版本')
  const response = await fetch(bridge + '/skills/author/versions', { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw new AppError(`指令版本目录读取失败（${response.status}），未自动替换版本`)
  return z.object({ versions: z.array(AuthorVersionSchema) }).parse(await response.json()).versions
}
export function selectAuthorVersion(versions: AuthorVersion[], stage: AuthorStage, requested?: string): AuthorVersion {
  const choices = versions.filter(version => version.stage === stage && version.contract === AUTHOR_CONTRACTS[stage])
  const matches = choices.filter(version => requested ? version.id === requested : version.default)
  if (matches.length !== 1) throw new AppError('所选步骤的指令版本不存在、输出合同不匹配或默认项不唯一；未自动改用其他版本', { code: 'author_version_unavailable', status: 409 })
  return matches[0]
}
export async function resolveAuthorVersion(c: AppContext, stage: AuthorStage, requested?: string): Promise<AuthorVersion> {
  return selectAuthorVersion(await getAuthorVersions(c), stage, requested)
}
