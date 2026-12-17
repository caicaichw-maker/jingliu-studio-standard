import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { normalizeH3WorkflowId, resolveH3WorkflowConfig } from './h3-workflow-config.mjs';
import { ModelConnectionError, normalizeConnection, normalizeEndpointConnection } from './connection.mjs';

export function modelRequestKey(connectionId, model) {
  if (!model?.trim()) throw new ModelConnectionError('请在使用时明确选择模型 ID', 400, 'model_id_missing');
  return `local:${connectionId}/${encodeURIComponent(model)}`;
}

/** @typedef {import('./connection.mjs').ModelConnection & {id:string,ownerId:string,name:string,kind:'text'|'image'|'video'|'audio',protocol:'chat'|'responses'|'images'|'videos'|'speech'|'autodl-comfyui',enabled:boolean,meta?:Record<string,unknown>}} Profile */
const writes = new Map();

function configurationError(message) {
  return new ModelConnectionError(message, 500, 'model_store_invalid');
}

/** One API process owns writes; workers may read the same encrypted file. */
export class ModelRegistry {
  /** @param {{filePath:string,encryptionKey:string}} options */
  constructor({ filePath, encryptionKey }) {
    if (!filePath || !path.isAbsolute(filePath)) throw configurationError('模型配置文件必须使用独立的绝对路径');
    if (!/^[a-f0-9]{64}$/i.test(encryptionKey || '')) throw configurationError('模型配置加密密钥必须为 32 字节十六进制字符串');
    this.filePath = path.resolve(filePath);
    this.key = Buffer.from(encryptionKey, 'hex');
  }

  /** @returns {Promise<Profile[]>} */
  async read() {
    let raw;
    try { raw = await readFile(this.filePath, 'utf8'); }
    catch (error) { if (error?.code === 'ENOENT') return []; throw error; }
    try {
      const envelope = JSON.parse(raw);
      if (envelope.version !== 1) throw new Error('version');
      const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(envelope.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
      const decrypted = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
      const profiles = JSON.parse(decrypted.toString('utf8'));
      if (!Array.isArray(profiles)) throw new Error('profiles');
      const ids = new Set();
      for (const profile of profiles) {
        normalizeEndpointConnection(profile);
        if (typeof profile.model !== 'string') throw new Error('model');
        if (!profile.id || ids.has(profile.id) || !profile.ownerId || !profile.name || typeof profile.enabled !== 'boolean') throw new Error('profile');
        validateProtocol(profile);
        ids.add(profile.id);
      }
      return profiles;
    } catch { throw configurationError('模型配置无法解密或格式损坏；已停止读取，请检查加密密钥或恢复备份'); }
  }

  async mutate(operation) {
    const previous = writes.get(this.filePath) || Promise.resolve();
    const running = previous.catch(() => undefined).then(async () => {
      const profiles = await this.read();
      const result = operation(profiles);
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', this.key, iv);
      const data = Buffer.concat([cipher.update(JSON.stringify(profiles), 'utf8'), cipher.final()]);
      const envelope = JSON.stringify({ version: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') });
      await mkdir(path.dirname(this.filePath), { recursive: true });
      const temporary = `${this.filePath}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, envelope, { mode: 0o600, flag: 'wx' });
        await rename(temporary, this.filePath);
      } catch (error) {
        await unlink(temporary).catch(() => undefined);
        throw error;
      }
      return result;
    });
    writes.set(this.filePath, running);
    try { return await running; }
    finally { if (writes.get(this.filePath) === running) writes.delete(this.filePath); }
  }

  metadata(profile) {
    return { id: profile.id, name: profile.name, kind: profile.kind, requestModelKey: profile.model ? modelRequestKey(profile.id, profile.model) : '', protocol: profile.protocol, enabled: profile.enabled, meta: profile.meta, provider: profile.provider, baseUrl: profile.baseUrl, model: profile.model, timeoutMs: profile.timeoutMs, hasKey: true };
  }

  async list(ownerId) {
    return (await this.read()).filter(profile => profile.ownerId === ownerId).map(profile => this.metadata(profile));
  }

  async save(ownerId, input) {
    if (!ownerId) throw new ModelConnectionError('缺少本机项目归属身份', 401, 'unauthorized');
    return this.mutate(profiles => {
      const index = input.id ? profiles.findIndex(profile => profile.id === input.id && profile.ownerId === ownerId) : -1;
      if (input.id && index < 0) throw new ModelConnectionError('模型连接不存在', 404, 'model_connection_not_found');
      const previous = profiles[index];
      const connection = { ...normalizeEndpointConnection({ ...input, apiKey: input.apiKey === undefined ? previous?.apiKey : input.apiKey }), model: input.provider === 'autodl' ? normalizeH3WorkflowId(input.model) : String(input.model || '').trim() };
      const name = String(input.name || '').trim();
      if (!name || name.length > 100) throw new ModelConnectionError('连接名称应为 1 至 100 字');
      validateProtocol({ ...connection, kind: input.kind, protocol: input.protocol, meta: input.meta });
      if (input.meta !== undefined && (!input.meta || typeof input.meta !== 'object' || Array.isArray(input.meta))) throw new ModelConnectionError('模型能力必须为 JSON 对象');
      if (typeof input.enabled !== 'boolean') throw new ModelConnectionError('请明确连接的启用状态');
      const profile = { ...connection, id: previous?.id || randomUUID(), ownerId, name, kind: input.kind, protocol: input.protocol, enabled: input.enabled, ...(input.meta ? { meta: input.meta } : {}) };
      if (index >= 0) profiles[index] = profile;
      else profiles.push(profile);
      return this.metadata(profile);
    });
  }

  async remove(ownerId, id) {
    return this.mutate(profiles => {
      const index = profiles.findIndex(profile => profile.ownerId === ownerId && profile.id === id);
      if (index < 0) throw new ModelConnectionError('模型连接不存在', 404, 'model_connection_not_found');
      profiles.splice(index, 1);
    });
  }

  // Accepted asynchronous jobs must remain bound to the credentials that submitted
  // them, even if the user later edits or removes the selectable connection.
  videoSnapshots() {
    return new ModelRegistry({ filePath: `${this.filePath}.videos.enc`, encryptionKey: this.key.toString('hex') });
  }

  async freezeVideo(ownerId, profile, submission) {
    if (profile.ownerId !== ownerId || profile.kind !== 'video' || !profile.enabled) throw new ModelConnectionError('视频连接归属或用途无效');
    const { id, ownerId: ignoredOwner, ...input } = profile;
    const saved = await this.videoSnapshots().save(ownerId, { ...input, ...(submission ? { meta: { ...input.meta, videoSubmission: submission } } : {}) });
    return saved.id;
  }

  async recordVideoObservation(ownerId, snapshotId, observation) {
    await this.videoSnapshots().mutate(profiles => {
      const profile = profiles.find(item => item.ownerId === ownerId && item.id === snapshotId);
      if (!profile) throw new ModelConnectionError('视频提交快照不存在', 404, 'video_snapshot_missing');
      const history = Array.isArray(profile.meta?.videoResultHistory) ? profile.meta.videoResultHistory : [];
      const observed = observation.status === 'succeeded' && Array.isArray(observation.results);
      const seen = history.some(item => item.taskId === observation.taskId && JSON.stringify(item.results) === JSON.stringify(observation.results));
      profile.meta = { ...profile.meta, videoObservation: observation, ...(observed ? { videoResultHistory: seen ? history : [...history, observation] } : {}) };
    });
  }

  async reserveVideoSubmission(ownerId, profile, submission) {
    if (profile.ownerId !== ownerId || profile.kind !== 'video' || !profile.enabled || typeof submission.requestId !== 'string' || !submission.requestId) throw new ModelConnectionError('视频提交身份无效');
    return this.videoSnapshots().mutate(profiles => {
      const previous = profiles.find(item => item.ownerId === ownerId && item.meta?.videoSubmission?.requestId === submission.requestId);
      if (previous) {
        if (JSON.stringify(previous.meta.videoSubmission) !== JSON.stringify(submission)) throw new ModelConnectionError('本地请求 ID 对应的提交内容已变化，已停止重复提交', 409, 'video_request_conflict');
        return { snapshotId: previous.id, fresh: false };
      }
      const snapshot = { ...profile, id: randomUUID(), meta: { ...profile.meta, videoSubmission: submission } };
      profiles.push(snapshot);
      return { snapshotId: snapshot.id, fresh: true };
    });
  }

  async resolveVideoSnapshot(ownerId, snapshotId) {
    const profile = await this.videoSnapshots().get(ownerId, snapshotId);
    if (profile.kind !== 'video') throw new ModelConnectionError('视频任务回执用途无效');
    normalizeConnection(profile);
    return profile;
  }

  async get(ownerId, id) {
    const profile = (await this.read()).find(item => item.ownerId === ownerId && item.id === id);
    if (!profile) throw new ModelConnectionError('模型连接不存在', 400, 'model_connection_not_found');
    return profile;
  }

  /** Only exact, user-selected connection keys are routable. No aliases or fallback. */
  async resolve(ownerId, requestModelKey) {
    const separator = requestModelKey.indexOf('/');
    if (!requestModelKey.startsWith('local:') || separator < 0) throw new ModelConnectionError('请先选择 API 连接及具体模型', 400, 'model_connection_not_found');
    const profile = await this.get(ownerId, requestModelKey.slice(6, separator));
    if (!profile.enabled) throw new ModelConnectionError('所选模型连接已停用', 400, 'model_connection_disabled');
    let model;
    try { model = decodeURIComponent(requestModelKey.slice(separator + 1)); }
    catch { throw new ModelConnectionError('模型选择格式无效'); }
    if (modelRequestKey(profile.id, model) !== requestModelKey || (profile.model && profile.model !== model)) throw new ModelConnectionError('所选模型与连接的限定模型不一致', 400, 'model_selection_mismatch');
    return { ...profile, ...normalizeConnection({ ...profile, model }) };
  }
}

function validateProtocol(input) {
  const protocols = { text: ['chat','responses'], image: ['images'], video: ['videos', 'volcengine-ark', 'minimax-video', 'autodl-comfyui'], audio: ['speech'] };
  if (input.provider === 'autodl' || input.protocol === 'autodl-comfyui') {
    if (input.provider !== 'autodl' || input.kind !== 'video' || input.protocol !== 'autodl-comfyui') throw new ModelConnectionError('AutoDL H3 连接必须使用视频用途和 ComfyUI 协议');
    resolveH3WorkflowConfig(input);
  }
  if (!protocols[input.kind]?.includes(input.protocol) || (input.provider === 'deepseek' && (input.kind !== 'text' || input.protocol !== 'chat'))) throw new ModelConnectionError('请选择模型用途和此连接实际支持的协议');
}
