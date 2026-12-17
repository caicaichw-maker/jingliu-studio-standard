import { ModelConnectionError, requestModelEndpoint } from './connection.mjs';
import { HEIMA_IMAGE_UPLOAD_URL, isAicostBaseUrl, isHeimaBaseUrl, isHeimaImageModel } from './relay-image-preset.mjs';

function requireProtocol(profile, protocol) {
  if (profile.provider === 'deepseek' || profile.protocol !== protocol) throw new ModelConnectionError('所选连接不支持本次媒体接口', 400, 'media_protocol_mismatch');
}

/** Capabilities of the actual adapter, without reading keys or submitting media. */
export function imageActionCapabilities(profile) {
  const supported = profile.provider !== 'deepseek' && profile.protocol === 'images';
  return { supportsReferenceImages: supported,
    supportsMaskEdits: supported && !(isHeimaBaseUrl(profile.baseUrl) && isHeimaImageModel(profile.model)) };
}
function imageMime(base64) {
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (bytes[0] === 255 && bytes[1] === 216) return 'image/jpeg';
  if (bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP') return 'image/webp';
  throw new ModelConnectionError('接口返回了无法识别的图片字节', 502, 'image_result_invalid');
}

function tryImageMime(base64) {
  try { return imageMime(base64); } catch { return null; }
}

function normalizeImageValue(value, strictBase64 = false) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return { type: 'image', url: trimmed };
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return { type: 'image', url: trimmed.replace(/\s+/g, '') };
  }
  const compact = trimmed.replace(/\s+/g, '');
  if (strictBase64) {
    return { type: 'image', url: `data:${imageMime(compact)};base64,${compact}` };
  }
  if (compact.length >= 12 && /^[A-Za-z0-9+/=]+$/.test(compact)) {
    const mime = tryImageMime(compact);
    if (mime) return { type: 'image', url: `data:${mime};base64,${compact}` };
  }
  return null;
}

function extractImageItem(item) {
  if (typeof item === 'string') return normalizeImageValue(item);
  if (!item || typeof item !== 'object') return null;
  for (const field of ['url', 'b64_json', 'base64', 'image', 'image_url']) {
    const strictBase64 = field === 'b64_json' || field === 'base64';
    const candidate = item[field];
    if (typeof candidate === 'string') {
      const normalized = normalizeImageValue(candidate, strictBase64);
      if (normalized) return normalized;
    } else if (candidate && typeof candidate === 'object' && typeof candidate.url === 'string') {
      const normalized = normalizeImageValue(candidate.url, false);
      if (normalized) return normalized;
    }
  }
  return null;
}

function extractImagesFromMarkdown(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const found = [];
  const mdRegex = /!\[[^\]]*\]\(([^)\s]+)\)/g;
  let match;
  while ((match = mdRegex.exec(text)) !== null) {
    const asset = normalizeImageValue(match[1]);
    if (asset) found.push(asset);
  }
  if (found.length > 0) return found;
  const direct = normalizeImageValue(text);
  return direct ? [direct] : [];
}

/** 兼容标准 OpenAI、HM 顶层 url、多图数组、Gemini inlineData 及聊天包装等多种图片中转返回格式 */
function extractImageAssets(raw) {
  if (!raw || typeof raw !== 'object') return [];
  const assets = [];
  const pushFromList = (list) => {
    for (const entry of list) {
      const asset = extractImageItem(entry);
      if (asset) assets.push(asset);
    }
  };

  if (Array.isArray(raw.data)) {
    if (raw.data.length === 0) return [];
    const parsed = raw.data.map(extractImageItem);
    if (parsed.some(item => !item)) {
      throw new ModelConnectionError('图片接口返回的产物缺少 URL 或有效 Base64', 502, 'image_result_missing');
    }
    return parsed;
  }

  if (raw.data && typeof raw.data === 'object') {
    const nested = raw.data;
    if (Array.isArray(nested.data)) pushFromList(nested.data);
    if (Array.isArray(nested.images)) pushFromList(nested.images);
    if (Array.isArray(nested.output)) pushFromList(nested.output);
    if (assets.length === 0) {
      const single = extractImageItem(nested);
      if (single) assets.push(single);
    }
    if (assets.length > 0) return assets;
  }

  for (const listField of ['images', 'output', 'outputs', 'results']) {
    const value = raw[listField];
    if (Array.isArray(value)) pushFromList(value);
    else if (value) {
      const single = extractImageItem(value);
      if (single) assets.push(single);
    }
    if (assets.length > 0) return assets;
  }

  if (raw.result) {
    if (Array.isArray(raw.result)) pushFromList(raw.result);
    else {
      const single = extractImageItem(raw.result);
      if (single) assets.push(single);
    }
    if (assets.length > 0) return assets;
  }

  const topSingle = extractImageItem(raw);
  if (topSingle) return [topSingle];

  // Gemini 原生透传：candidates[].content.parts[].inlineData / inline_data
  if (Array.isArray(raw.candidates)) {
    for (const candidate of raw.candidates) {
      const parts = candidate?.content?.parts;
      if (!Array.isArray(parts)) continue;
      for (const part of parts) {
        const inline = part?.inlineData || part?.inline_data;
        if (inline && typeof inline.data === 'string' && inline.data.trim()) {
          const compact = inline.data.replace(/\s+/g, '');
          const mime = typeof inline.mimeType === 'string' && inline.mimeType.startsWith('image/')
            ? inline.mimeType
            : typeof inline.mime_type === 'string' && inline.mime_type.startsWith('image/')
              ? inline.mime_type
              : imageMime(compact);
          assets.push({ type: 'image', url: `data:${mime};base64,${compact}` });
        } else if (typeof part?.text === 'string') {
          assets.push(...extractImagesFromMarkdown(part.text));
        }
      }
    }
    if (assets.length > 0) return assets;
  }

  // OpenAI Chat 风格包装：choices[].message.images 或 markdown 图片链接
  if (Array.isArray(raw.choices)) {
    for (const choice of raw.choices) {
      const msg = choice?.message;
      if (!msg || typeof msg !== 'object') continue;
      if (Array.isArray(msg.images)) pushFromList(msg.images);
      if (typeof msg.content === 'string') {
        assets.push(...extractImagesFromMarkdown(msg.content));
      } else if (Array.isArray(msg.content)) {
        for (const part of msg.content) {
          const single = extractImageItem(part);
          if (single) assets.push(single);
          else if (typeof part?.text === 'string') assets.push(...extractImagesFromMarkdown(part.text));
        }
      }
    }
    if (assets.length > 0) return assets;
  }

  return [];
}

function summarizeRawForDiagnostic(raw, apiKey) {
  try {
    const serialized = JSON.stringify(raw, (_k, v) => {
      if (typeof v === 'string' && v.length > 400) return `${v.slice(0, 120)}...[len=${v.length}]`;
      return v;
    });
    const safe = apiKey ? serialized.split(apiKey).join('[已隐藏]') : serialized;
    return safe.slice(0, 1500);
  } catch {
    return '[unserializable]';
  }
}

// HM documents the unsuffixed model separately from its unified -1k/-2k/-4k API.
// Its legacy Images endpoint takes native pixel sizes, not the unified ratio string.
function heimaLegacyImageSize(value) {
  const ratios = { '16:9':'1792x1024', '9:16':'1024x1792', '1:1':'1024x1024', '4:3':'1536x1152' };
  if (Object.hasOwn(ratios, value)) return ratios[value];
  if (Object.values(ratios).includes(value)) return value;
  throw new ModelConnectionError('HM gpt-image-2 需要已声明的画幅或像素尺寸，请选择16:9、9:16、1:1或4:3',400,'image_size_unsupported');
}

export async function generateImages(profile, input, fetchImpl = fetch, signal) {
  requireProtocol(profile, 'images');
  if (!input.prompt?.trim()) throw new ModelConnectionError('图片提示词不能为空');
  if (input.mask && !input.references?.length) throw new ModelConnectionError('蒙版编辑必须同时提供底图');
  const count = input.n === undefined ? 1 : input.n;
  if(isHeimaBaseUrl(profile.baseUrl)&&profile.meta?.imageOptions?.presetKey==='heima-gpt-image-2'&&!isHeimaImageModel(profile.model)) throw new ModelConnectionError('当前图片预设适用于GPT-image-2系列；其他模型请配置对应规格',400,'image_preset_model_mismatch');
  if (!Number.isInteger(count) || count < 1) throw new ModelConnectionError('图片数量必须为正整数', 400, 'image_count_invalid');
  const heima = isHeimaBaseUrl(profile.baseUrl) && isHeimaImageModel(profile.model);
  const legacyHeima = heima && profile.model === 'gpt-image-2';
  if (heima) {
    if (input.mask) throw new ModelConnectionError('此图片预设未声明蒙版接口，请选择支持蒙版的连接',400,'image_mask_unsupported');
    if (count !== 1) throw new ModelConnectionError('此图片接口每次接收1张，请将数量设为1',400,'image_count_unsupported');
  }
  const size = legacyHeima ? heimaLegacyImageSize(input.size) : input.size;
  const fields = { prompt: input.prompt, ...(size ? { size } : {}), ...(input.quality ? { quality: input.quality } : {}), n: count, model: profile.model };
  let body, endpoint, headers;
  if (heima && !legacyHeima) {
    endpoint = 'images/generations';
    body = JSON.stringify({ model:profile.model,prompt:input.prompt,size:input.size||'16:9',quality:input.quality||'high',response_format:'url',
      ...(input.references?.length ? { images:input.references.map(image=>`data:${image.mime};base64,${Buffer.from(image.bytes).toString('base64')}`) } : {}) });
    headers={'Content-Type':'application/json'};
  } else if (input.references?.length) {
    endpoint = 'images/edits'; body = new FormData();
    for (const [name, value] of Object.entries(fields)) body.set(name, String(value));
    for (const image of input.references) body.append(legacyHeima || input.references.length === 1 ? 'image' : 'image[]', new Blob([image.bytes], { type: image.mime }), image.name);
    if (input.mask) body.set('mask', new Blob([input.mask.bytes], { type: input.mask.mime }), input.mask.name);
    headers = {};
  } else { endpoint = 'images/generations'; body = JSON.stringify(fields); headers = { 'Content-Type': 'application/json' }; }
  const response = await requestModelEndpoint(profile, endpoint, { method: 'POST', headers, body, signal }, fetchImpl);
  const raw = await response.json();
  const assets = extractImageAssets(raw);
  if (assets.length === 0) {
    console.warn('[local-models] image_result_missing', {
      model: profile.model,
      endpoint,
      rawPreview: summarizeRawForDiagnostic(raw, profile.apiKey),
    });
    throw new ModelConnectionError('图片接口未返回可用产物；请核对接口记录，勿重复生成', 502, 'image_result_missing');
  }
  return { assets, raw };
}

const VIDEO_PROTOCOLS = new Set(['videos', 'volcengine-ark', 'minimax-video']);

function requireVideoProtocol(profile) {
  if (profile.provider === 'deepseek' || !VIDEO_PROTOCOLS.has(profile.protocol)) {
    throw new ModelConnectionError('所选连接不支持此视频生成接口', 400, 'media_protocol_mismatch');
  }
}

function toImageDataUrl(image) {
  return `data:${image.mime};base64,${Buffer.from(image.bytes).toString('base64')}`;
}

function appendVolcFlags(prompt, input) {
  const parts = [prompt.trim()];
  if (input.aspectRatio && !/--(?:ratio|rs)\b/i.test(prompt)) {
    parts.push(`--ratio ${input.aspectRatio}`);
  }
  if (typeof input.seconds === 'number' && Number.isFinite(input.seconds) && !/--dur\b/i.test(prompt)) {
    parts.push(`--dur ${Math.round(input.seconds)}`);
  }
  return parts.join(' ');
}

function assertDownloadUrl(rawUrl) {
  let parsed;
  try { parsed = new URL(String(rawUrl || '').trim()); }
  catch { throw new ModelConnectionError('视频接口返回的下载地址无效', 502, 'video_download_url_invalid'); }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ModelConnectionError('视频下载地址协议不受支持', 502, 'video_download_url_invalid');
  }
  return parsed.toString();
}

function normalizeSeedancePrompt(prompt, refCount, enabled) {
  if (!enabled || refCount <= 0 || /@image\d+/i.test(prompt)) return prompt;
  return prompt.replace(/(?:图片|图)\s*(\d+)/g, (match, num) => {
    const idx = Number(num);
    return idx >= 1 && idx <= refCount ? `@image${idx}` : match;
  });
}

function resolveVideoRelayConfig(profile) {
  const raw = profile.meta?.videoRelay && typeof profile.meta.videoRelay === 'object' ? profile.meta.videoRelay : {};
  const referenceTransport = ['auto', 'multipart', 'json-base64', 'upload-url'].includes(raw.referenceTransport)
    ? raw.referenceTransport
    : 'auto';
  const explicitUploadUrl = typeof raw.imageUploadUrl === 'string' ? raw.imageUploadUrl.trim() : '';
  const imageUploadUrl = explicitUploadUrl || (isHeimaBaseUrl(profile.baseUrl) ? HEIMA_IMAGE_UPLOAD_URL : '');
  const explicitField = ['images', 'reference_images', 'input_reference'].includes(raw.imageField) ? raw.imageField : null;
  const imageField = explicitField || (isAicostBaseUrl(profile.baseUrl) && /minimax/i.test(profile.model) ? 'reference_images' : 'images');
  const seedanceAtRefs = typeof raw.seedanceAtRefs === 'boolean'
    ? raw.seedanceAtRefs
    : /^seedance-/i.test(String(profile.model || '').trim());
  return { referenceTransport, imageUploadUrl, imageField, seedanceAtRefs };
}

function extractUploadedImageUrls(raw) {
  const candidates = [];
  const push = (entry) => {
    if (typeof entry === 'string' && /^https?:\/\//i.test(entry.trim())) candidates.push(entry.trim());
    else if (entry && typeof entry === 'object' && typeof entry.url === 'string' && /^https?:\/\//i.test(entry.url.trim())) {
      candidates.push(entry.url.trim());
    }
  };
  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.files)) raw.files.forEach(push);
    else if (Array.isArray(raw.urls)) raw.urls.forEach(push);
    else if (Array.isArray(raw.data)) raw.data.forEach(push);
    else if (raw.data && typeof raw.data === 'object' && Array.isArray(raw.data.files)) raw.data.files.forEach(push);
    else push(raw);
  }
  return candidates;
}

async function uploadReferenceImagesToHost(uploadUrl, apiKey, refs, timeoutMs, fetchImpl, signal) {
  let parsed;
  try { parsed = new URL(String(uploadUrl || '').trim()); }
  catch { throw new ModelConnectionError('配套图床上传地址无效，请检查模型高级设置', 400, 'video_reference_upload_invalid'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new ModelConnectionError('配套图床上传地址协议不受支持', 400, 'video_reference_upload_invalid');
  }
  const form = new FormData();
  for (const image of refs) {
    form.append('file', new Blob([image.bytes], { type: image.mime }), image.name);
  }
  const timeout = AbortSignal.timeout(Math.min(timeoutMs || 120_000, 120_000));
  const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let response;
  try {
    response = await fetchImpl(parsed.toString(), {
      method: 'POST',
      headers: { Authorization: apiKey },
      body: form,
      signal: combinedSignal,
      redirect: 'error',
    });
  } catch (error) {
    if (error instanceof ModelConnectionError) throw error;
    throw new ModelConnectionError('参考图上传图床连接失败，未提交视频生成', 502, 'video_reference_upload_failed');
  }
  if (!response.ok) {
    const detail = (await response.text()).split(apiKey).join('[已隐藏]').slice(0, 800);
    throw new ModelConnectionError(`参考图上传图床返回 ${response.status}：${detail}`, response.status, 'video_reference_upload_failed');
  }
  const raw = await response.json();
  const urls = extractUploadedImageUrls(raw);
  if (urls.length !== refs.length) {
    throw new ModelConnectionError(`图床返回的参考图地址数量不足（期望 ${refs.length} 张，实际 ${urls.length} 张），未提交视频生成`, 502, 'video_reference_upload_failed');
  }
  return urls;
}

function extractVideoTaskId(raw) {
  const candidates = [raw?.id, raw?.data?.id, raw?.task_id, raw?.data?.task_id, raw?.data?.data?.id];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function extractVideoStatusRaw(raw) {
  const candidates = [raw?.status, raw?.data?.status, raw?.data?.data?.status];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

function extractVideoDownloadUrl(raw) {
  const candidates = [
    raw?.result_url,
    raw?.video_url,
    raw?.url,
    raw?.data?.result_url,
    raw?.data?.video_url,
    raw?.data?.url,
    raw?.data?.data?.result_url,
    raw?.data?.data?.video_url,
    raw?.data?.data?.url,
    raw?.output?.video_url,
    raw?.content?.video_url,
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && /^https?:\/\//i.test(value.trim())) return value.trim();
  }
  return undefined;
}

export async function createVideo(profile, input, fetchImpl = fetch, signal) {
  requireVideoProtocol(profile);
  if (!input.prompt?.trim()) throw new ModelConnectionError('视频提示词不能为空');

  // 1. 火山引擎方舟（即梦 Seedance API）
  if (profile.protocol === 'volcengine-ark') {
    const refs = input.references ?? [];
    if (refs.length > 10) throw new ModelConnectionError('火山引擎即梦 API 最多支持 10 张参考图');
    const content = [
      { type: 'text', text: appendVolcFlags(input.prompt, input) },
      ...refs.map((image, idx) => ({
        type: 'image_url',
        image_url: { url: toImageDataUrl(image) },
        role: refs.length === 1 && idx === 0 ? 'first_frame' : 'reference_image',
      })),
    ];
    const response = await requestModelEndpoint(
      profile,
      'contents/generations/tasks',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: profile.model, content }), signal },
      fetchImpl,
    );
    const raw = await response.json();
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
    if (!id) throw new ModelConnectionError('火山方舟视频接口未返回任务 ID；请核对控制台记录，勿重复提交', 502, 'video_receipt_missing');
    return { id, status: videoStatus(raw.status || 'queued'), raw };
  }

  // 2. MiniMax 海螺 / A2 视频 API
  if (profile.protocol === 'minimax-video') {
    const refs = input.references ?? [];
    const payload = {
      model: profile.model,
      prompt: input.prompt.trim(),
      ...(typeof input.seconds === 'number' && Number.isFinite(input.seconds) ? { duration: Math.round(input.seconds) } : {}),
      ...(input.resolution ? { resolution: input.resolution } : {}),
      ...(refs[0] ? { first_frame_image: toImageDataUrl(refs[0]) } : {}),
    };
    const response = await requestModelEndpoint(
      profile,
      'video_generation',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal },
      fetchImpl,
    );
    const raw = await response.json();
    const id = typeof raw.task_id === 'string' && raw.task_id.trim() ? raw.task_id.trim() : '';
    if (!id) throw new ModelConnectionError('MiniMax 视频接口未返回 task_id；请核对控制台记录，勿重复提交', 502, 'video_receipt_missing');
    return { id, status: 'queued', raw };
  }

  // 3. 标准 OpenAI Videos / 通用 New API 视频中转协议（兼容任意标准 OpenAI 兼容视频接口）
  const refs = input.references ?? [];
  if (refs.length > 30) throw new ModelConnectionError('单次视频请求最多支持 30 张参考图');

  const hasRelayContext = Boolean(profile.meta?.videoRelay) || isHeimaBaseUrl(profile.baseUrl) || isAicostBaseUrl(profile.baseUrl);
  const useLegacyOpenAiForm = !hasRelayContext && refs.length <= 1 && Boolean(input.size) && !input.aspectRatio;

  let requestInit;
  if (useLegacyOpenAiForm) {
    const body = new FormData();
    body.set('model', profile.model);
    body.set('prompt', input.prompt);
    if (input.seconds !== undefined) body.set('seconds', String(input.seconds));
    if (input.size) body.set('size', input.size);
    const reference = refs[0];
    if (reference) body.set('input_reference', new Blob([reference.bytes], { type: reference.mime }), reference.name);
    requestInit = { method: 'POST', body, signal };
  } else {
    const relay = resolveVideoRelayConfig(profile);
    const prompt = normalizeSeedancePrompt(input.prompt.trim(), refs.length, relay.seedanceAtRefs);
    const rawSeconds = typeof input.seconds === 'number' && Number.isFinite(input.seconds) && input.seconds > 0
      ? Math.round(input.seconds)
      : undefined;
    const normalizedSeconds = rawSeconds !== undefined && isHeimaBaseUrl(profile.baseUrl)
      ? Math.max(5, Math.min(30, rawSeconds))
      : rawSeconds;
    const secondsStr = normalizedSeconds !== undefined ? String(normalizedSeconds) : undefined;
    const baseFields = {
      model: profile.model,
      prompt,
      ...(secondsStr ? { seconds: secondsStr } : {}),
      ...(input.aspectRatio ? { aspect_ratio: input.aspectRatio } : {}),
      ...(input.resolution ? { resolution: input.resolution } : {}),
      ...(input.size ? { size: input.size } : {}),
    };

    const effectiveTransport = refs.length === 0
      ? 'json-none'
      : relay.referenceTransport === 'auto'
        ? (relay.imageUploadUrl ? 'upload-url' : 'multipart')
        : relay.referenceTransport;

    if (effectiveTransport === 'upload-url') {
      if (!relay.imageUploadUrl) {
        throw new ModelConnectionError('当前视频连接选择了配套图床模式，但未填写图床上传地址', 400, 'video_reference_upload_invalid');
      }
      const urls = await uploadReferenceImagesToHost(relay.imageUploadUrl, profile.apiKey, refs, profile.timeoutMs, fetchImpl, signal);
      requestInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...baseFields, [relay.imageField]: urls }),
        signal,
      };
    } else if (effectiveTransport === 'json-base64') {
      requestInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...baseFields, [relay.imageField]: refs.map(toImageDataUrl) }),
        signal,
      };
    } else if (effectiveTransport === 'multipart') {
      const body = new FormData();
      for (const [k, v] of Object.entries(baseFields)) body.set(k, String(v));
      for (const image of refs) {
        body.append(relay.imageField, new Blob([image.bytes], { type: image.mime }), image.name);
      }
      requestInit = { method: 'POST', body, signal };
    } else {
      requestInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(baseFields),
        signal,
      };
    }
  }

  const response = await requestModelEndpoint(profile, 'videos', requestInit, fetchImpl);
  const raw = await response.json();
  const id = extractVideoTaskId(raw);
  if (!id) throw new ModelConnectionError('视频接口未返回任务 ID；请先核对服务商记录，勿重复提交', 502, 'video_receipt_missing');
  const rawStatus = extractVideoStatusRaw(raw);
  return { id, status: rawStatus !== undefined ? videoStatus(rawStatus) : 'queued', raw };
}
export function videoStatus(value) {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (normalized === 'queued' || normalized === 'preparing' || normalized === 'queueing' || normalized === 'not_start' || normalized === 'pending' || normalized === 'submitted') return 'queued';
  if (normalized === 'in_progress' || normalized === 'running' || normalized === 'processing' || normalized === 'generating') return 'running';
  if (normalized === 'completed' || normalized === 'succeeded' || normalized === 'success') return 'succeeded';
  if (normalized === 'failed' || normalized === 'fail' || normalized === 'failure' || normalized === 'error' || normalized === 'cancelled' || normalized === 'canceled' || normalized === 'expired') return 'failed';
  throw new ModelConnectionError('视频接口返回了未知任务状态', 502, 'video_status_invalid');
}
export async function pollVideo(profile, id, fetchImpl = fetch, signal) {
  requireVideoProtocol(profile);
  if (profile.protocol === 'volcengine-ark') {
    const response = await requestModelEndpoint(profile, `contents/generations/tasks/${encodeURIComponent(id)}`, { method: 'GET', signal }, fetchImpl);
    const raw = await response.json();
    const status = videoStatus(raw.status);
    const downloadUrl = typeof raw?.content?.video_url === 'string' ? raw.content.video_url.trim() : undefined;
    return { status, ...(downloadUrl ? { downloadUrl } : {}), raw };
  }
  if (profile.protocol === 'minimax-video') {
    const response = await requestModelEndpoint(profile, `query/video_generation?task_id=${encodeURIComponent(id)}`, { method: 'GET', signal }, fetchImpl);
    const raw = await response.json();
    const status = videoStatus(raw.status);
    const fileId = typeof raw?.file_id === 'string' && raw.file_id.trim() ? raw.file_id.trim() : undefined;
    return { status, ...(fileId ? { fileId } : {}), raw };
  }
  const response = await requestModelEndpoint(profile, `videos/${encodeURIComponent(id)}`, { method: 'GET', signal }, fetchImpl);
  const raw = await response.json();
  const status = videoStatus(extractVideoStatusRaw(raw));
  const downloadUrl = extractVideoDownloadUrl(raw);
  return { status, ...(downloadUrl ? { downloadUrl } : {}), raw };
}
export async function downloadVideo(profile, id, fetchImpl = fetch, signal, receipt) {
  requireVideoProtocol(profile);
  if (profile.protocol === 'volcengine-ark') {
    let downloadUrl = receipt?.downloadUrl;
    if (!downloadUrl) {
      const polled = await pollVideo(profile, id, fetchImpl, signal);
      downloadUrl = polled.downloadUrl;
    }
    const targetUrl = assertDownloadUrl(downloadUrl);
    const response = await fetchImpl(targetUrl, { method: 'GET', signal });
    if (!response.ok) throw new ModelConnectionError(`下载火山方舟视频失败（HTTP ${response.status}）`, 502, 'video_download_failed');
    if (response.headers.get('content-type')?.includes('json')) throw new ModelConnectionError('视频下载链接返回了 JSON 而非视频字节', 502, 'video_content_invalid');
    return response;
  }
  if (profile.protocol === 'minimax-video') {
    let fileId = receipt?.fileId;
    if (!fileId) {
      const polled = await pollVideo(profile, id, fetchImpl, signal);
      fileId = polled.fileId;
    }
    if (!fileId) throw new ModelConnectionError('MiniMax 任务完成但缺少 file_id', 502, 'video_file_id_missing');
    const fileRes = await requestModelEndpoint(profile, `files/retrieve?file_id=${encodeURIComponent(fileId)}`, { method: 'GET', signal }, fetchImpl);
    const fileRaw = await fileRes.json();
    const targetUrl = assertDownloadUrl(fileRaw?.file?.download_url);
    const response = await fetchImpl(targetUrl, { method: 'GET', signal });
    if (!response.ok) throw new ModelConnectionError(`下载 MiniMax 视频失败（HTTP ${response.status}）`, 502, 'video_download_failed');
    if (response.headers.get('content-type')?.includes('json')) throw new ModelConnectionError('视频下载链接返回了 JSON 而非视频字节', 502, 'video_content_invalid');
    return response;
  }
  if (receipt?.downloadUrl) {
    const targetUrl = assertDownloadUrl(receipt.downloadUrl);
    const response = await fetchImpl(targetUrl, { method: 'GET', signal });
    if (!response.ok) throw new ModelConnectionError(`下载视频失败（HTTP ${response.status}）`, 502, 'video_download_failed');
    if (response.headers.get('content-type')?.includes('json')) throw new ModelConnectionError('视频下载链接返回了 JSON，尚未取得视频字节', 502, 'video_content_invalid');
    return response;
  }
  const response = await requestModelEndpoint(profile, `videos/${encodeURIComponent(id)}/content`, { method: 'GET', signal }, fetchImpl);
  if (response.headers.get('content-type')?.includes('json')) throw new ModelConnectionError('视频内容接口返回了 JSON，尚未取得视频字节', 502, 'video_content_invalid');
  return response;
}
export async function generateSpeech(profile, input, fetchImpl = fetch, signal) {
  requireProtocol(profile, 'speech');
  if (!input.input?.trim() || !input.voice?.trim()) throw new ModelConnectionError('配音需要正文及音色 ID');
  const response = await requestModelEndpoint(profile, 'audio/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...input, model: profile.model, response_format: 'mp3' }), signal }, fetchImpl);
  if (response.headers.get('content-type')?.includes('json')) throw new ModelConnectionError('语音接口返回了 JSON，尚未取得音频字节', 502, 'speech_content_invalid');
  return response;
}
