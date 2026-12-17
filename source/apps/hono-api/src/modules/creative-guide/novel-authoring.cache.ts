import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { AppContext } from '../../types'
import { AppError } from '../../middleware/error'
import { resolveProjectDataRepoRoot } from '../asset/project-data-root'
import type { CreativeMediaPart } from './creative-video-evidence'
import { authorCompactCanvas } from './compact-author.client'

export const novelHash = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex')
type Receipt = { inputHash: string; reservedCalls: number; artifact?: unknown; diagnostics?: Record<string, unknown>; error?: string; valid: boolean }
async function read(file: string): Promise<Receipt | null> {
  try { return JSON.parse(await readFile(file, 'utf8')) as Receipt }
  catch (error: unknown) { if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return null; throw error }
}
async function write(file: string, receipt: Receipt): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true }); const temp = `${file}.${randomUUID()}.tmp`
  await writeFile(temp, JSON.stringify(receipt), { mode: 0o600, flag: 'wx' }); await rename(temp, file)
}

/** Persist paid candidates before validation. Each explicit request has one shared two-call budget. */
export async function authorNovelArtifact<T>(c: AppContext, input: {
  owner: string; scopeKey: string; requestId: string; skillKey: string; modelKey: string; reasoningEffort: string;
  facts: Record<string, unknown>; media?: CreativeMediaPart[]; outputSchema: Record<string, unknown>; validate: (value: unknown) => T
}): Promise<{ artifact: T; diagnostics: Record<string, unknown> }> {
  if (JSON.stringify(input.facts).length > 60000) throw new AppError('本次正文或资产上下文超过有界创作容量，请缩小处理范围；没有截断正文或调用模型', { status: 413, code: 'novel_context_too_large' })
  const file = path.join(resolveProjectDataRepoRoot(), '.data', 'novel-authoring', novelHash([input.owner, input.scopeKey, input.requestId]) + '.json')
  const inputHash = novelHash([input.skillKey, input.modelKey, input.reasoningEffort, input.facts, input.outputSchema, input.media ?? []])
  let receipt = await read(file)
  if (receipt && receipt.inputHash !== inputHash) throw new AppError('本次请求ID对应的输入已变化，请重新开始一次明确的试跑', { status: 409, code: 'novel_request_changed' })
  if (receipt?.valid) return { artifact: input.validate(receipt.artifact), diagnostics: { ...receipt.diagnostics, cached: true } }
  if (receipt?.error) throw new AppError(receipt.error, { status: 422, code: 'novel_saved_failure' })
  receipt ??= { inputHash, reservedCalls: 0, valid: false }
  let issue = ''
  while (receipt.reservedCalls < 2) {
    const candidate = receipt.artifact
    const previousCount: number = receipt.reservedCalls, allowance: number = 2 - previousCount
    receipt = { ...receipt, reservedCalls: 2 }; await write(file, receipt)
    try {
      const result = await authorCompactCanvas(c, { ownerId: input.owner, skillKey: input.skillKey, modelKey: input.modelKey, reasoningEffort: input.reasoningEffort, maxCalls: allowance,
        facts: candidate === undefined ? input.facts : { ...input.facts, candidate, structuralIssues: issue, repairOnly: true }, media: candidate === undefined ? input.media ?? [] : [], outputSchema: input.outputSchema })
      const previousCalls: unknown[] = Array.isArray(receipt.diagnostics?.calls) ? receipt.diagnostics.calls : []
      const calls: unknown[] = Array.isArray(result.diagnostics.calls) ? result.diagnostics.calls : []
      const spent = result.diagnostics.requestCount
      if (typeof spent !== 'number' || !Number.isInteger(spent) || spent < 1 || spent > allowance) throw new Error('作者回执缺少有效调用计数')
      receipt = { ...receipt, reservedCalls: previousCount + spent, artifact: result.artifact, diagnostics: { ...result.diagnostics, calls: [...previousCalls, ...calls], requestCount: previousCount + spent } }; await write(file, receipt)
    } catch (error: unknown) {
      receipt.error = `创作请求失败，未自动重新提交：${error instanceof Error ? error.message : String(error)}`; await write(file, receipt)
      console.error('[novel-authoring] provider failed', { requestId: input.requestId, skillKey: input.skillKey, inputHash, reservedCalls: receipt.reservedCalls, error: receipt.error })
      throw error
    }
    try {
      const artifact = input.validate(receipt.artifact); receipt.valid = true; await write(file, receipt)
      return { artifact, diagnostics: { ...receipt.diagnostics, cached: false } }
    } catch (error: unknown) { issue = error instanceof Error ? error.message : String(error); console.error('[novel-authoring] structural validation failed', { requestId: input.requestId, inputHash, reservedCalls: receipt.reservedCalls, issue }) }
  }
  receipt.error = `已保留候选结果，但结构校验未通过；两次调用预算已用完：${issue}`; await write(file, receipt)
  throw new AppError(receipt.error, { status: 422, code: 'novel_output_invalid' })
}
