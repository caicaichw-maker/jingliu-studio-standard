import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { existingImageUpload } from './image-upload.mjs';
import { existingVideoFileUpload } from './video-upload.mjs';

export async function run(args) {
  const operation = args[0];
  const option = name => { const index = args.indexOf(`--${name}`); return index < 0 ? undefined : args[index + 1]; };
  const required = name => { const value = option(name); if (!value) throw new Error(`Missing --${name}`); return value; };
  const base = option('base') || 'http://127.0.0.1:8898';
  const routes = {
    'memory-project-sessions': ['POST', '/memory/project-sessions'],
    'memory-context': ['POST', '/memory/context'],
    'chat-turn-status': ['POST', '/public/agents/chat/status'],
    'agent-diagnostics': ['GET', () => {
      const limit = Number(option('limit') ?? '1');
      if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error('agent-diagnostics requires limit=1..200');
      return `/agents/diagnostics?${new URLSearchParams({limit:String(limit)})}`;
    }],
    'execution-events': ['GET', () => {
      const after = Number(option('after-seq') ?? '0');
      const limit = Number(option('limit') ?? '200');
      if (!Number.isInteger(after) || after < 0 || !Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error('execution-events requires after-seq>=0 and limit=1..200');
      return `/admin/agents/diagnostics/executions/${encodeURIComponent(required('trace'))}/events?${new URLSearchParams({afterSeq:String(after),limit:String(limit)})}`;
    }],
    'chat-submit': ['POST', '/public/agents/chat'],
    'conversation-restore': ['POST', '/memory/conversations/restore'],
    'image-upload-url': ['POST', '/assets/upload'],
    'video-upload-file':['POST','/assets/upload'],
    'image-submit': ['POST', '/public/draw'],
    'image-result': ['POST', '/tasks/result'],
    status: ['GET', '/doubao/status'],
    'canvas-workbench-status':['GET','/doubao/canvas-workbench/status'],
    'submit-canvas-video':['POST','/doubao/canvas-workbench/enqueue'],
    'cancel-canvas-video':['POST','/doubao/canvas-workbench/cancel'],
    'recover-canvas-video':['POST','/doubao/canvas-workbench/recover'],
    'open-doubao': ['POST', '/doubao/open'],
    'cancel-doubao':['POST','/doubao/cancel'],
    'pending-tasks': ['GET', '/tasks/pending'],
    'task-logs': ['GET', () => `/tasks/logs?${new URLSearchParams({taskId:required('task'),page:'1',pageSize:'20'})}`],
    'author-versions': ['GET', '/creative-guides/author-versions'],
    'base-image-styles': ['GET', '/admin/ai/node-presets?type=image'],
    'save-base-image-style': ['POST', '/admin/ai/node-presets'],
    'production-format': ['GET', '/production/format'],
    'production-context': ['GET', () => `/production/context?${new URLSearchParams({projectId:required('project'),flowId:required('flow'),...(option('chapter')?{chapterId:option('chapter')}:{})})}`],
    'production-import': ['POST', '/production/import'],
    'production-context-tool': ['POST', '/public/agents/tools/execute'],
    'media-evidence-tool': ['POST', '/public/agents/tools/execute'],
    'pro-create': ['POST', '/novel-pro/drafts'],
    'pro-project-assets': ['GET', () => `/novel-pro/project-assets?${new URLSearchParams({projectId:required('project'),flowId:required('flow'),...(option('chapter')?{chapterId:option('chapter')}:{})})}`],
    'pro-draft': ['GET', () => `/novel-pro/drafts/${encodeURIComponent(required('draft'))}`],
    'pro-events': ['GET', () => `/novel-pro/drafts/${encodeURIComponent(required('draft'))}/events`],
    'pro-generate': ['POST', () => `/novel-pro/drafts/${encodeURIComponent(required('draft'))}/generate`],
    'pro-import': ['POST', () => `/novel-pro/drafts/${encodeURIComponent(required('draft'))}/import`],
    'model-connections': ['GET', '/local-models'],
    'model-catalog': ['GET', () => `/new-api-models?${new URLSearchParams({enabled:'true',selectable:'true',...(option('kind')?{kind:option('kind')}:{})})}`],
    'material-assets': ['GET', () => `/materials/assets${option('project')?`?${new URLSearchParams({projectId:option('project'),...(option('kind')?{kind:option('kind')}:{})})}`:option('kind')?`?kind=${encodeURIComponent(option('kind'))}`:''}`],
    'guide-get': ['GET', () => `/creative-guides?${new URLSearchParams({projectId:required('project'),flowId:required('flow'),...(option('chapter')?{chapterId:option('chapter')}:{})})}`],
    'guide-update': ['POST', '/public/agents/tools/execute'],
    'image-reconcile': ['POST', '/public/agents/tools/execute'],
    projects: ['GET', '/projects'],
    'agent-configuration': ['GET', '/agents/capability-bay'],
    flows: ['GET', () => `/flows?projectId=${encodeURIComponent(required('project'))}`],
    flow: ['GET', () => `/flows/${encodeURIComponent(required('flow'))}`],
    'save-flow': ['POST', '/flows'],
    'retry-doubao': ['POST', '/doubao/retry'],
    bootstrap: ['POST', '/projects/bootstrap'],
    chapters: ['GET', () => `/projects/${encodeURIComponent(required('project'))}/chapters`],
    'create-chapter': ['POST', () => `/projects/${encodeURIComponent(required('project'))}/chapters`],
    'rename-chapter': ['PATCH', () => `/chapters/${encodeURIComponent(required('chapter'))}`],
    'chapter-flow': ['GET', () => `/chapters/${encodeURIComponent(required('chapter'))}/canvas-flow`],
    'put-chapter-flow': ['PUT', () => `/chapters/${encodeURIComponent(required('chapter'))}/canvas-flow`],
    'submit-doubao': ['POST', '/doubao/enqueue'],
  };
  const route = routes[operation];
  if (!route) throw new Error(`Unsupported operation: ${operation}. Available: ${Object.keys(routes).join(', ')}`);
  const [method, path] = route, resolvedPath = typeof path === 'function' ? path() : path;
  const input = method === 'GET' ? undefined : JSON.parse(await readFile(required('input'), 'utf8'));
  if(operation==='save-base-image-style'&&(!input||typeof input.id!=='string'||!input.id.trim()||input.type!=='image'||typeof input.title!=='string'||!input.title.trim()||typeof input.prompt!=='string'||!input.prompt.trim()))throw new Error('save-base-image-style requires an explicitly authorized existing image-style id, original title and complete prompt; cannot create styles or call models');
  if (operation === 'chat-turn-status' && (!input || Object.keys(input).length !== 1 || typeof input.sessionKey !== 'string' || !input.sessionKey.trim())) throw new Error('chat-turn-status requires only the exact sessionKey; this operation cannot resume or submit a turn');
  if(operation==='chat-submit'&&(!input||input.stream!==false||input.queueMode||input.resetSession||!input.sessionKey||!input.clientPendingId||!input.modelKey||!input.canvasProjectId||!input.canvasFlowId||!input.chatContext?.skill?.id||!['system','user','marketplace'].includes(input.chatContext.skill.source)))throw new Error('chat-submit requires one explicitly authorized selected Skill, exact model/scope/session/clientPendingId and stream:false; no reset, queue, retry or media generation');
  if (operation === 'recover-canvas-video' && (typeof input?.id !== 'string' || !input.id.trim() || !['projectId', 'episodeId', 'shotId'].every(key => typeof input.target?.[key] === 'string' && input.target[key].trim()))) throw new Error('recover-canvas-video requires the original task id and its exact projectId, episodeId and shotId');
  if(operation==='production-import'&&(!input||!input.scope||typeof input.scope.projectId!=='string'||typeof input.scope.flowId!=='string'||typeof input.rawJSON!=='string'))throw new Error('production-import requires scope.projectId, scope.flowId and rawJSON');
  if(operation==='image-submit'&&(!input||!['text_to_image','image_edit'].includes(input.kind)||typeof input.prompt!=='string'||!input.prompt.trim()||!input.extras||typeof input.extras.modelKey!=='string'||!input.extras.modelKey.startsWith('local:')||input.extras.n!==1||!input.extras.generationContext?.projectId||!input.extras.generationContext?.nodeId))throw new Error('image-submit requires an explicit local modelKey, image kind, prompt, n:1 and generationContext.projectId/nodeId; paid image authorization is required');
  if(operation==='image-result'&&(!input||typeof input.taskId!=='string'||!input.taskId.trim()||!['text_to_image','image_edit'].includes(input.taskKind)))throw new Error('image-result requires the original taskId and exact image taskKind; this never resubmits');
  if(operation==='rename-chapter'&&(!input||Object.keys(input).length!==1||typeof input.title!=='string'||!input.title.trim()))throw new Error('rename-chapter only accepts an explicitly authorized chapter title');
  if(operation==='save-flow'&&(!input||typeof input.id!=='string'||typeof input.name!=='string'||typeof input.projectId!=='string'||!input.projectId.trim()||typeof input.ownerId!=='string'||!['project','chapter','shot'].includes(input.ownerType)||input.ownerType==='project'&&input.projectId!==input.ownerId||!Number.isInteger(input.expectedRevision)||input.expectedRevision<0||!input.data||!Array.isArray(input.data.nodes)||!Array.isArray(input.data.edges)))throw new Error('save-flow requires id, name, original projectId/ownerType/ownerId, expectedRevision and a complete preserved data.nodes/data.edges graph');
  if(operation==='guide-update'&&(!input||typeof input.canvasProjectId!=='string'||typeof input.canvasFlowId!=='string'||!input.args||typeof input.args!=='object'||!['start','publish','revise'].includes(input.args.operation)))throw new Error('guide-update requires canvasProjectId, canvasFlowId and args.operation=start/publish/revise');
  if(operation==='image-reconcile'&&(!input||!input.canvasProjectId||!input.canvasFlowId||!input.args?.nodeId||!input.args?.taskId||input.args.waitSeconds!==0))throw new Error('image-reconcile requires project, flow and exact nodeId/taskId with waitSeconds:0');
  const payload = method === 'GET' ? undefined : operation === 'image-upload-url' ? await existingImageUpload(input) : operation==='video-upload-file'?await existingVideoFileUpload(input):JSON.stringify(['guide-update','image-reconcile'].includes(operation)?{toolName:operation==='guide-update'?'tapcanvas_creative_guide_update':'tapcanvas_image_reconcile',canvasProjectId:input.canvasProjectId,canvasFlowId:input.canvasFlowId,...(input.chapterId?{chapterId:input.chapterId}:{}),args:input.args}:input);
  if (operation === 'production-context-tool' && (!input || input.toolName !== 'tapcanvas_production_context_get' || !input.canvasProjectId || !input.canvasFlowId || Object.keys(input.args || {}).length)) throw new Error('production-context-tool requires exact read tool, canvasProjectId, canvasFlowId and empty args');
  if (operation === 'media-evidence-tool' && (!input || input.toolName !== 'tapcanvas_media_evidence_get' || !input.canvasProjectId || !input.canvasFlowId || !Array.isArray(input.args?.inputs) || !input.args.inputs.length)) throw new Error('media-evidence-tool requires exact read tool, current scope and explicitly attached node inputs');
  const session = await fetch(`${base}/auth/session`);
  if (!session.ok) throw new Error(`Local session failed: ${session.status}`);
  const cookie = session.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  if (!cookie) throw new Error('Local session did not issue cookies');
  if(operation==='save-base-image-style'){
    const existing=await fetch(`${base}/admin/ai/node-presets?type=image`,{headers:{Cookie:cookie},signal:AbortSignal.timeout(45000)});
    if(!existing.ok)throw new Error(`Existing image-style check failed: ${existing.status}`);
    const items=await existing.json(),current=Array.isArray(items)?items.find(item=>item.id===input.id):undefined;
    if(!current||current.scope!=='base'||current.type!=='image')throw new Error('Image-style id does not exist in the current base library');
    if(current.updatedAt!==required('expected-updated-at'))throw new Error('Image style changed; stop without overwriting');
    for(const key of ['title','description','referenceImageUrl','styleReference','enabled','sortOrder'])if(!isDeepStrictEqual(input[key]??null,current[key]??null))throw new Error(`Only the authorized style prompt may change; preserve ${key}`);
  }
  const response = await fetch(`${base}${resolvedPath}`, { method, headers: { Cookie: cookie, Origin: option('origin') || 'http://localhost:5285', ...(payload instanceof FormData ? {} : { 'Content-Type': 'application/json' }) }, body: payload, signal: AbortSignal.timeout(operation==='chat-submit'?600000:operation==='media-evidence-tool'?150000:45000) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${operation} failed (${response.status}): ${text}`);
  const result = operation === 'pro-events'
    ? { contentType: response.headers.get('content-type'), events: text.split(/\r?\n\r?\n/).filter(frame => frame.trim()).map(frame => {
      const lines = frame.split(/\r?\n/), event = lines.find(line => line.startsWith('event:'))?.slice(6).trim() || 'message';
      const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
      return { event, data: data ? JSON.parse(data) : null };
    }) }
    : JSON.parse(text), output = option('output');
  if (output) { await writeFile(output, JSON.stringify(result, null, 2)); console.log(JSON.stringify({ operation, status: response.status, output })); }
  else console.log(JSON.stringify(result, null, 2));
  return result;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
