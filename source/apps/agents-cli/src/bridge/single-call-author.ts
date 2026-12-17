import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { BridgeRequestError, isJsonObject, type AgentsChatRequest } from './contracts.js';
import { loadCompactSkill, type CompactInstructions } from './compact-skill.js';
import { loadRequiredSkillResources } from './skill-preload.js';
import { parseContextReads } from './single-call-context.js';

/** A selected skill is always one document request, including newly imported instructions. */
export async function loadSingleCallAuthor(request: AgentsChatRequest, key: string, directory: string, signal: AbortSignal) {
  const library = await realpath(directory);
  const external = request.externalSkills.find(skill => skill.key === key);
  let prompt: string;
  if (external) {
    const resolver = request.externalSkillResolverConfig;
    if (!resolver) throw new BridgeRequestError('必需外部Skill缺少可信解析器', 'external_skill_resolver_required');
    const headers = new Headers({ Accept: 'application/json' });
    if (resolver.authToken) headers.set('Authorization', resolver.authToken.startsWith('Bearer ') ? resolver.authToken : `Bearer ${resolver.authToken}`);
    if (resolver.apiKey) headers.set('x-api-key', resolver.apiKey);
    const response = await fetch(`${resolver.endpoint}/${encodeURIComponent(external.id)}`, { headers, signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]) });
    if (!response.ok) throw new BridgeRequestError(`外部Skill读取失败：HTTP ${response.status}`, 'external_skill_fetch_failed', 502);
    const payload: unknown = await response.json();
    if (!isJsonObject(payload) || typeof payload.content !== 'string' || !payload.content.trim()) throw new BridgeRequestError('外部Skill正文为空', 'external_skill_content_missing', 502);
    prompt = payload.content;
    if (Buffer.byteLength(prompt, 'utf8') > 200000) throw new BridgeRequestError('外部Skill超过200000 bytes', 'external_skill_content_too_large', 413);
    const actual = createHash('sha256').update(prompt).digest('hex');
    const expected = external.hash ?? (typeof payload.sha256 === 'string' ? payload.sha256 : '');
    if (expected && expected !== actual) throw new BridgeRequestError('外部Skill内容哈希不一致', 'external_skill_hash_mismatch', 502);
    if (payload.authoring !== undefined) {
      const authoring = payload.authoring;
      if (!isJsonObject(authoring) || typeof authoring.instructions !== 'string' || !authoring.instructions.trim()
        || !isJsonObject(authoring.outputSchema) || authoring.responseFormat !== 'json') {
        throw new BridgeRequestError('所选Skill的输出配置无效', 'single_call_authoring_invalid', 502);
      }
      if (Buffer.byteLength(authoring.instructions, 'utf8') > 200000 || JSON.stringify(authoring.outputSchema).length > 200000) {
        throw new BridgeRequestError('所选Skill的输出配置过大', 'single_call_authoring_invalid', 502);
      }
      const contextReads = parseContextReads(authoring.contextReads);
      const combined = `${prompt}\n\n软件交付格式与项目资料约定\n${authoring.instructions}`;
      const instructions: CompactInstructions = {
        library,
        recipe: { outputMode: 'raw', responseFormat: 'json', validateOutput: true, maxCalls: 1, maxOutputTokens: 32768 },
        prompt: combined,
        skillHash: createHash('sha256').update(prompt + JSON.stringify(authoring)).digest('hex'),
      };
      return { instructions, contextReads, schema: authoring.outputSchema, acceptsMedia: false };
    }
  } else {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(key)) throw new Error('Invalid Skill key');
    const root = await realpath(path.join(library, key));
    if (path.dirname(root) !== library) throw new Error('Skill directory escapes library');
    const contained = async (relative: string) => {
      const file = await realpath(path.resolve(root, relative)), rel = path.relative(root, file);
      if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) throw new Error('Skill resource escapes directory');
      return file;
    };
    let recipe: unknown;
    try { recipe = JSON.parse(await readFile(await contained('chat-execution.json'), 'utf8')); }
    catch (error) { if (!isJsonObject(error) || error.code !== 'ENOENT') throw error; }
    if (recipe !== undefined) {
      await contained('chat-execution.json');
      if (!isJsonObject(recipe) || recipe.mode !== 'single-call-text' || recipe.maxCalls !== 1) throw new Error('Invalid single-call chat recipe');
      if (recipe.acceptsMedia !== undefined && typeof recipe.acceptsMedia !== 'boolean') throw new Error('Invalid single-call media declaration');
      const contextReads = parseContextReads(recipe.contextReads);
      if (recipe.outputSchema !== undefined && typeof recipe.outputSchema !== 'string') throw new Error('Invalid chat output schema');
      const schema: unknown = typeof recipe.outputSchema === 'string' ? JSON.parse(await readFile(await contained(recipe.outputSchema), 'utf8')) : {};
      if (!isJsonObject(schema)) throw new Error('Invalid chat output schema');
      const instructions = await loadCompactSkill({ skillKey: key, facts: {} }, directory);
      return { instructions, contextReads, schema, acceptsMedia: recipe.acceptsMedia === true };
    }
    prompt = await readFile(await contained('SKILL.md'), 'utf8');
    const resources = await loadRequiredSkillResources({ directory, requiredSkills: [key] });
    for (const resource of resources) if (resource.resource !== 'SKILL.md') prompt += `\n\nSKILL RESOURCE ${key}/${resource.resource}\n${resource.content}`;
  }
  if (!prompt.trim()) throw new BridgeRequestError('所选Skill正文为空', 'single_call_skill_empty');
  const instructions: CompactInstructions = { library, recipe: { outputMode: 'raw', responseFormat: 'document', maxCalls: 1, maxOutputTokens: 32768 }, prompt, skillHash: createHash('sha256').update(prompt).digest('hex') };
  return { instructions, contextReads: [], schema: {}, acceptsMedia: false };
}
