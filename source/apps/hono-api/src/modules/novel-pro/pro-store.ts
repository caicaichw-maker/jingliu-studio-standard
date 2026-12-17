import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { resolveProjectDataRepoRoot } from '../asset/project-data-root'
import { ProDraftSchema, type ProDraft, type ProScope } from '../../../../../packages/schemas/novel-pro'

const folder = (owner: string) => path.join(resolveProjectDataRepoRoot(), '.data', 'novel-pro-drafts', createHash('sha256').update(owner).digest('hex'))
export async function saveProDraft(draft: ProDraft): Promise<void> {
  const dir = folder(draft.owner); await mkdir(dir, { recursive: true })
  draft.updatedAt = new Date().toISOString()
  const destination = path.join(dir, `${draft.id}.json`), temporary = `${destination}.${randomUUID()}.tmp`
  await writeFile(temporary, JSON.stringify(draft), { flag: 'wx', mode: 0o600 }); await rename(temporary, destination)
}
export async function readProDraft(owner: string, id: string): Promise<ProDraft> {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('制作记录编号无效')
  const draft = ProDraftSchema.parse(JSON.parse(await readFile(path.join(folder(owner), `${id}.json`), 'utf8')))
  if (draft.owner !== owner || draft.id !== id) throw new Error('制作记录归属无效')
  return draft
}
export async function listProDrafts(owner: string, scope: ProScope): Promise<ProDraft[]> {
  let names: string[]
  try { names = await readdir(folder(owner)) } catch (error: unknown) { if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return []; throw error }
  const records = await Promise.all(names.filter(name => name.endsWith('.json')).map(name => readProDraft(owner, name.slice(0, -5))))
  return records.filter(draft => draft.scope.projectId === scope.projectId && draft.scope.flowId === scope.flowId && draft.scope.chapterId === scope.chapterId).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))
}
