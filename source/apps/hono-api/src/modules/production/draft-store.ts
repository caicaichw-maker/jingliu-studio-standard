import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { CreativeGuideScope } from '../../../../../packages/schemas/creative-guide'
import type { ProductionDraft } from '../../../../../packages/schemas/production-draft'
export type { ProductionDraft, ProductionAttempt } from '../../../../../packages/schemas/production-draft'
import { resolveProjectDataRepoRoot } from '../asset/project-data-root'

const folder = (owner: string) => path.join(resolveProjectDataRepoRoot(), '.data', 'production-drafts', createHash('sha256').update(owner).digest('hex'))
export async function writeDraft(draft: ProductionDraft): Promise<void> {
  const dir = folder(draft.owner); await mkdir(dir, { recursive: true })
  draft.updatedAt = new Date().toISOString()
  const destination = path.join(dir, `${draft.id}.json`), temporary = `${destination}.${randomUUID()}.tmp`
  await writeFile(temporary, JSON.stringify(draft), { mode: 0o600, flag: 'wx' }); await rename(temporary, destination)
}
export async function readDraft(owner: string, id: string): Promise<ProductionDraft> {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('制作任务编号无效')
  const draft = JSON.parse(await readFile(path.join(folder(owner), `${id}.json`), 'utf8')) as ProductionDraft
  if (draft.owner !== owner || draft.id !== id) throw new Error('制作任务归属无效')
  return draft
}
export async function listDrafts(owner: string, scope: CreativeGuideScope, replica: boolean): Promise<ProductionDraft[]> {
  let names: string[]
  try { names = await readdir(folder(owner)) } catch (error: unknown) { if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return []; throw error }
  const drafts = await Promise.all(names.filter(n => n.endsWith('.json')).map(n => readDraft(owner, n.slice(0, -5))))
  return drafts.filter(d => (d.origin === 'replica') === replica && d.scope.projectId === scope.projectId && d.scope.flowId === scope.flowId && d.scope.chapterId === scope.chapterId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}
export async function latestDraft(owner: string, scope: CreativeGuideScope, replica: boolean): Promise<ProductionDraft | null> {
  return (await listDrafts(owner, scope, replica)).find(d => !d.archived) ?? null
}
