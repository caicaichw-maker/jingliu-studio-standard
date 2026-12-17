import { readdir, readFile, realpath } from 'node:fs/promises'
import path from 'node:path'
import { isJsonObject, type JsonObject } from './contracts.js'

/** Generic installed-Skill metadata. Stage names and output contracts belong to Skill manifests. */
export async function listAuthorVersions(directory: string): Promise<JsonObject[]> {
  const root = await realpath(directory), results: JsonObject[] = [], ids = new Set<string>()
  for (const item of await readdir(root, { withFileTypes: true })) {
    if (!item.isDirectory()) continue
    const skillRoot = await realpath(path.join(root, item.name))
    if (path.dirname(skillRoot) !== root) throw new Error('Author Skill directory escapes library')
    let raw: unknown
    try { raw = JSON.parse(await readFile(path.join(skillRoot, 'author-versions.json'), 'utf8')) }
    catch (error: unknown) { if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') continue; throw error }
    if (!Array.isArray(raw)) throw new Error('Invalid author version manifest: ' + item.name)
    for (const entry of raw) {
      if (!isJsonObject(entry) || ['id', 'stage', 'label', 'contract', 'version'].some(key => typeof entry[key] !== 'string' || !String(entry[key]).trim()) || typeof entry.default !== 'boolean' || ids.has(String(entry.id))) throw new Error('Invalid or duplicate author version: ' + item.name)
      ids.add(String(entry.id)); results.push({ ...entry, skillKey: item.name })
    }
  }
  return results
}
