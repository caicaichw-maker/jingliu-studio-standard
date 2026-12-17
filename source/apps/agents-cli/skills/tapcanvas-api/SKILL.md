---
name: tapcanvas-api
description: 按当前miimTV公开API读取、验证和操作项目与章节画布，以及提交和查看豆包视频任务。真实画布操作统一使用本skill的脚本。
---

# miimTV 画布公开接口

- 豆包图片对应关系（2026-11-18）：最终提交的images数组决定唯一图片序号，每张真实附件都由Web/API投射“图片N：名称；用途”，旧inline草稿不能冻结或省略列表。referenceImageDescriptions按源nodeId或精确URL保存用户名称/用途，空用途可取stateVersion；仅用于身份/状态事实，不自动分析图片。productionAssetId保存原制作JSON的精确资产ID，导入和发送只按明确绑定替换成可读名称，不把C001等内部ID当模型知识，也不按名称猜绑定。修已有未生成分镜前读最新revision与任务状态，保留原prompt来源、所有图片/视频、已出片和在途任务；不重发生成。视频仍按原自动连线读取图片节点当前主图。

- 图片节点主图自动参考（2026-11-18）：Web普通image/imageEdit手动生成会读取当前选中主图作为首张edit_target输入，外部连线图为后续参考；useCurrentImageAsReference默认开启，false只关闭本节点底图输入，不删除图片/候选/连线，也不关闭下游视频引用。显式imageOperationSpec及visible_composite_only仍按自身源图合同执行。不要为此建立节点自连线或把所有历史结果写进referenceImages。JSON导入的视频连线保持原样，读取图片节点当前主图；新图成功后或用户切换主图，下次视频提交读取更新后的版本。此为Web节点runner行为；直接调用image-submit仍须显式准备完整有序referenceImages/assetInputs，不会由API自动读取节点图片，不自动生成或重做视频。

- `task-logs --task 原taskId`：GET /tasks/logs?taskId=精确任务&page=1&pageSize=20，只读既有任务的requestPayload、upstreamResponse及状态/时间。依据task.routes.ts的VendorCallLogListQuerySchema；用于核对原图片参考与提示词，不调用模型、不轮询供应商、不重发或改写任务。响应可能包含私人原文，使用--output保存并仅摘取诊断需要的字段，不打印凭据或完整私人稿件。

- `agent-diagnostics --limit 1`：GET /agents/diagnostics，仅只读当前用户诊断，executionHealth包含全量runningTraceCount/waitingAsyncTraceCount，可在重载API前核对活动小M请求；limit只限制明细，不能把明细为空当作无活动任务。没有恢复、重发、取消或模型调用。依据agents.routes.ts、agents.schemas.ts及memory/execution-trace-events.repo.ts。
- 图片model-catalog的meta.imageActionCapabilities来自实际本机适配器，supportsReferenceImages和supportsMaskEdits用于预设执行前检查；它只描述已接入传输能力，不证明供应商额度、在线状态或出图效果。完整local连接键区分同名模型，不用裸名猜渠道；蒙版与2:1全景须满足当前所选连接的能力/规格。

使用 `node scripts/canvas-api.mjs <operation> [options]`。新版默认地址 `http://127.0.0.1:8898`，可用 `--base` 指定。写请求使用本地前端Origin（默认http://localhost:5285，可用`--origin`指定）满足公开接口CSRF要求；脚本不提供人类审批接口。本地会话仅在进程内使用，不打印凭证。`--output` 可保存完整JSON响应，默认打印响应。

操作及真实源码契约：
- `base-image-styles`：GET /admin/ai/node-presets?type=image，只读当前权限可见的基础图片画风完整文字、封面和排序/启用配置，不调用模型。`save-base-image-style --expected-updated-at 原updatedAt --input file.json`：POST同接口，仅接受明确现存id、type=image、原title和完整prompt的UpsertAdminLlmNodePresetRequestSchema输入。脚本先核对原id与updatedAt，且description、referenceImageUrl、styleReference、enabled、sortOrder必须与当前值一致，仅允许修改prompt；禁止借本操作新建/删除预设。用户必须明确授权对应画风改动，回读核对其他风格未变。依据modules/ai/ai.routes.ts及ai.schemas.ts。风格文字由现有导入/换风格机制传递，不按风格名称新增本地语义路由，不自动重画现有图片或重发失败视频。
- `media-evidence-tool --input file.json`：POST /public/agents/tools/execute，只接受{toolName:"tapcanvas_media_evidence_get",canvasProjectId,canvasFlowId,chapterId?,args:{inputs:[{nodeId,url?,mediaType:"video"|"image",role}]}}。当前画布必须恰有一条显式附上的真实视频；图片参考须已明确类别，role=context仅事实资料。按权限核对节点和当前URL，再用软件自带FFmpeg/ffprobe提取带时间画面及真实音轨，返回sourceMedia、references和mediaParts。无模型、无媒体生成、无画布写入；最多120秒原片，超时/不可读明确失败。完整结果可能含媒体base64，使用--output保存，不打印正文。
- 复刻制作使用与Pro/plus相同的v2导入器。`production-import`可另传videoAspect（支持9:16等现有画幅）；v2 origin=replica必须明确传入该选择，写入新视频节点，不改JSON合同或原片。reuse仅使用已核对的项目真实sourceId；referenceIds引用文件内部资产id，信息资料不冒充生成参考。
- 豆包节点`referenceImageMode="optional"`只把当前已选择且有真实图片URL的候选作为附件；未出图的可选人物/场景不构成执行前置。`required`及明确`firstFrameFromNodeId`/`lastFrameFromNodeId`仍要求真实资产。用户明确只用产品图时，先读最新revision，仅保留其产品图片引用/连线并明确排除其余候选，保留全部资产节点、图片、结果和原文来源；不能借此删素材或提交生成。提交时仍按真实附件顺序转换引用、校验4–15秒整数时长，不能悄悄截断小数或发送占位URL。
- 新豆包画布任务会由原生宿主自动在全部参考图片/其他手动视频之后上传随软件内置的5秒黑屏文件，不需要在画布创建节点、添加手动videos项或改写提示词/对应关系。若已有同字节文件则去重后末尾仅上传一次；自动视频占用原3段上限中的1段。旧任务回执、原视频取回不补传新附件，不因此重新生成。
- 手动导入供连线引用的独立视频素材节点保存 `data.canvasMediaRole="reference"`，仍保留kind=video、真实URL和所有连线；镜流分镜/剪辑/生成投影排除这些参考素材，引用读取不排除。对既有节点补标识须先确认其真实导入来源、读取最新revision，仅改明确目标字段，不按文件名推断，不覆盖新图或新视频。分镜显示编号按有序shotId映射，不使用剪辑数组位置，拆分片段仍用同一分镜号。
- `video-upload-file --input file.json`：POST /assets/upload，输入 `{projectId,name,path}`，读取本机现有 MP4/WebM 完整文件并保存为素材，不生成视频。校验文件头及30MB单文件上限；后续画布节点应保存返回的持久素材URL，不能持久保存临时blob地址。
- `submit-canvas-video --input file.json`：POST /doubao/canvas-workbench/enqueue，沿用该路由的目标、账号、参数及图片合同；可额外携带 `videos:[{name,url}]`（最多3项）。视频读取完整文件并作为独立附件上传，不转成图片，也不自动附加视频名称或对应关系。此操作会提交真实生成；仅准备/上传测试不能调用它。
- `memory-project-sessions --input file.json`：POST /memory/project-sessions，按memory.schemas.ts接受{projectId,flowId?或chapterId?,limit?}，只读当前用户可见的项目会话索引，不调用模型。
- `memory-context --input file.json`：POST /memory/context，按memory.schemas.ts接受{sessionKey,recentConversationLimit?,limitPerScope?}，只读该用户的已保存消息与记忆，不重新生成或修改画布。
- `conversation-restore --input file.json`：POST /memory/conversations/restore，按ConversationRestoreSchema输入{projectId,flowId,conversationId:UUID,messages:[{role:"user"|"assistant",content}]}，仅将用户要求恢复的真实已保存文本写入当前权限画布的独立会话；不覆盖已有独立消息，不改活跃会话、不调用模型，相同输入幂等。恢复说明须准确标明来源，不能伪造原对话内容。
- `image-submit --input file.json`：POST /public/draw，明确授权后仅提交一次图片任务。依据apiKey.routes.ts的PublicDrawRequestSchema及runPublicTask异步图片队列；输入`{kind:"text_to_image"|"image_edit",prompt,extras:{modelKey:"local:连接/精确模型",n:1,imageSize?,referenceImages?,assetInputs?,generationContext:{projectId,nodeId,chapterId?|flowId?},persistAssets:true}}`。不读取密钥、不改写提示词、不自动附加全局风格图。只接受n:1；返回`{vendor,result:{id,status,...}}`后保存原taskId，用image-result或image-reconcile收原结果，不重复提交。新任务受理后，先读最新画布并以原revision把该节点标running、保存taskId/imageTaskId/imageTaskKind/vendor及精确imageModel；保留原图、结果、连线和其他字段，不降级已完成的新结果。
- `image-result --input file.json`：POST /tasks/result，输入`{taskId,taskKind:"text_to_image"|"image_edit",prompt?}`，仅查询原图片任务及已存结果。原任务已绑定节点可使用image-reconcile回填；未自动回填时先读最新图，用真实返回asset逐项追加，保留所有旧结果和错误回执。provider失败或状态未知先核对原任务，不自动重发；提交更多图片需要用户在本轮授权的数量内。
- `image-upload-url --input file.json`：只GET已存在的图片URL，按真实PNG/JPEG/WebP字节检查和30MB上限准备文件，再POST /assets/upload持久到新版本机素材库。输入`{projectId,name,sourceUrl,prompt?,vendor?,modelKey?,taskKind?}`，依据asset.routes.ts和CreateAssetSchema；无生成、无模型调用、不传供应商密钥、不跟随重定向。成功返回素材data.url；需恢复原节点时再读最新flow、用save-flow追加imageResults及恢复记录，保留原失败任务和所有已生成资产，不把上传当成原生成任务已通过504成功返回。
- `image-reconcile --input file.json`：POST /public/agents/tools/execute，固定 tapcanvas_image_reconcile；输入 `{canvasProjectId,canvasFlowId,chapterId?,args:{nodeId,taskId,waitSeconds:0}}`。只查询原图像任务、将原结果回填到准确节点；支持仍有原任务ID的本机等待超时节点，服务商确认失败的任务不会重新提交。不调用生成接口。先核对节点任务ID与真实任务结果，保留已有资产。
- `production-format`：GET /production/format，只读同源制作Schema与明确虚构示例，不调用模型。creationSchema是新两部分制作JSON v2，不含target或visualStyle；schema/example保留为已有v1文件读取合同。
- `production-context --project id --flow id [--chapter id]`：GET /production/context，只读当前owner权限下同项目真实图片目录projectAssets与前集文字continuity。图片sourceId可用于v2资产reuse；hasImage=false文字计划只能承接设定，不能当成已有图片。没有当前真实作用域时先请用户打开目标项目，禁止猜测其他项目ID。
- `model-connections`：GET /local-models，只读已配置连接的公开元数据和精确 requestModelKey，不读取密钥、不调用供应商。实际调用必须采用用户指定或界面已选的精确连接，不能自行替换。
- `model-catalog [--kind image|video|text|audio]`：GET /new-api-models?enabled=true&selectable=true，读取与前端同源的可选模型及精确requestModelKey，依据api/server.ts listNewApiModels。可能查询供应商模型列表，但不提交生成，不自动换模型。
- `material-assets [--project id] [--kind character|scene|prop|style|text]`：GET /materials/assets，project存在时由已核实权限内的全部项目/章节画布只读投影素材（含尚未出图节点），省略project则列当前账号个人素材。@菜单把实际有图的项目条目与个人素材合并在原文件夹中；空项目节点不作为可选图片。只读，不复制图、不登记新素材或调用模型。预设角色库是独立来源，不等于此列表。
- `pro-create --input file.json`：POST /novel-pro/drafts，输入遵循 packages/schemas/novel-pro.ts 的 ProCreateSchema；新建独立 pro 制作记录，不调用模型。
- `pro-draft --draft id`：GET /novel-pro/drafts/:id，只读当前记录、版本、候选和错误，不重发生成。
- `pro-project-assets --project id --flow id [--chapter id]`：GET /novel-pro/project-assets，按当前owner及项目权限只读已有真实图片目录（与资产阶段收集函数同源），含sourceId、来源画布、节点、名称、造型状态、音色和实际选中图片URL；没有出图的节点不返回，不修改项目或调用模型。
- `pro-events --draft id`：GET /novel-pro/drafts/:id/events，只读SSE快照；返回contentType和事件。终态立即关闭，运行中等待原请求（脚本最多45秒，超时不取消或重发模型）。可用已完成记录核验流式HTTP合同而不追加付费。
- `pro-generate --draft id --input file.json`：POST /novel-pro/drafts/:id/generate，输入遵循 ProGenerateSchema，包含 stage、expectedRevision、精确 modelKey 和本步已确认内容。每次最多一次文字模型调用，必须有真实文字请求授权；返回202后只读原记录等结果，失败即停，不自动重发或切模型。
- `pro-import --draft id --input file.json`：POST /novel-pro/drafts/:id/import，输入 `{expectedRevision}`；只导入已确认完整分镜，在其原作用域创建节点，不生成媒体。先核对独立测试项目、当前版本与节点，不覆盖生产项目。
- `production-import --input file.json`：POST /production/import，v1输入 `{scope:{projectId,flowId,chapterId?},rawJSON}`。v2短剧传用户确认的creationStyle；v2复刻传原片videoAspect，使用原提示词。两类v2有复用时均传reuseSnapshot（预览时sourceId到imageUrl的映射）。依据 production/production.routes.ts 与共享 creation-document.ts/production-document.ts。导入前核对复用图片未变化。只建立已校验文件声明的节点和参考连线，不调用模型、不生成媒体；同内容哈希幂等，不删除旧结果。验证只用独立命名测试项目，禁止把示例混入用户生产项目。
  导入默认按显式role将人物（含宠物）、场景、道具、视频分列纵排，源剧本在左；媒体初始尺寸遵循每个资产及视频目标的画幅，间距依据实际尺寸计算。重排已存在节点须经用户授权并走先读最新flow、后带expectedRevision保存的流程，只改明确指定的布局字段，不能重新导入或覆盖已生成结果。
  视频导入按已声明资产身份将名称写入referenceImageDescriptions（以源节点ID为键），不改写原分镜prompt。豆包新旧通道由同源格式器将实际images顺序与名称/用途形成“图片N：说明”；UI可见同一份映射，参考图换序后重新编号。可选referenceMentions=[{token,url}]仅为正文@引用的精确绑定，发送时转换为当次图片编号，不作语义推断；原正文与完整发送文本分别留存。不要把旧回执重新排号或重发。
  最新框内编辑方式：界面复用原@富文本编辑器，将对应关系和缩略图标签放在同一正文框，不显示常驻说明表单或完整发送预览。提交可携带inlinePrompt（框内实际文本）；此时只将referenceMentions的精确@token转图片N，不再附加对应表。text保留原节点正文用于回填核对，用户已编辑的正文使用doubaoReferenceLegendMode=inline标记，不回补用户删除的说明。
  Pro跨集资产：资产阶段按owner+project读取所有画布中已有真实图片，由作者显式选择reuse来源与直接复用/参考生新状态，不按名称或上一集优先匹配。分镜引用本集id，导入产生本集节点并保留productionAssetSource溯源；旧集不改。未出图节点不进跨集图片目录。导入与整理均对productionPackageId节点采用同源纵向列和实际尺寸；空资产也在提示词框显示稳定@节点标签，出图后升级缩略图，缺失已选图在实际发送前报出。
- `guide-get --project id --flow id [--chapter id]`：GET /creative-guides，读取当前作用域持久步骤，不生成内容。
- `guide-update --input file.json`：POST /public/agents/tools/execute，固定toolName为tapcanvas_creative_guide_update。输入`{canvasProjectId,canvasFlowId,chapterId?,args}`；仅允许start/publish/revise，args采用creative-guide.domain.ts严格合同；start可含brief（最多8000字）。恢复时先读guide与flow，复用原Agent计划和真实节点，不新生成、不覆盖旧guide、不代为确认或调用媒体。用于明确授权的步骤保存/修订或恢复。
- `author-versions`：GET /creative-guides/author-versions，只读已安装Skill的步骤/版本/输出合同元数据；依据creative-guide/creative-guide.routes.ts，不读取指令正文、不调用模型或生成媒体。
- `pending-tasks`：GET /tasks/pending，只读当前账号持久化的 queued/running 任务快照；依据 task/task.routes.ts，用于重启前核对活动任务，不提交或取消生成。
- `agent-configuration`：GET /agents/capability-bay，只读当前账号的技能、内置能力、已装备工作流与使用记录；依据 agents/agents.routes.ts，不读取密钥或生成内容。
- `chat-submit --input file.json`：POST /public/agents/chat，仅用于用户明确授权的一次手选技能文字调用；必须提供真实modelKey、canvasProjectId/canvasFlowId、独立sessionKey、稳定clientPendingId、chatContext.skill={id,source}及stream:false，按apiKey.schemas.ts的AgentsChatRequestSchema提交。不得带resetSession/queueMode，不自动重试或提交媒体生成。调用可计费；先核对授权和原会话，失败保留原回执，仅用chat-turn-status对账，不能盲目重复提交。assetInputs只能引用本作用域真实已存媒体。非流式等待最长10分钟，宿主仍一次作者请求。
- `chat-turn-status --input file.json`：POST /public/agents/chat/status，仅接受 `{sessionKey}`，读取本会话持久回合的状态、终稿与终态证据；成功回合包含同用户、同turn、同session原始request.accepted中的selectedSkill（id/source，可为空），仅为原选择事实，不代表自动续跑。依据 task/public-agents-chat.ts 的 handlePublicAgentsChatStatusRoute。不带streamEvents，不恢复、续跑、重发、打断或提交模型，用于对照消息turnId核对交付状态。
- `execution-events --trace id [--after-seq 0] [--limit 200] --output file.json`：GET /admin/agents/diagnostics/executions/:traceId/events，按当前用户权限分页读取已存在回合的持久事件，limit为1..200。依据agents.routes.ts的同名只读诊断接口，用于核对流式片段、序号和时间；不续跑、重发、取消或调用模型。回合请求与正文可能包含私人材料，保存本地后只展示诊断汇总，不打印完整事件payload。
- `projects`：GET /projects，读取项目列表。
- `flows --project id`：GET /flows?projectId=:id，读取该项目的画布列表。
- `flow --flow id`：GET /flows/:id，读取指定画布与保存版本。以上均为只读，用于核对原项目画布是否仍在。
- `save-flow --input file.json`：POST /flows，依据 flow.routes.ts 与 UpsertFlowSchema。必须提供 id、name、原 projectId、ownerType、ownerId、expectedRevision 与完整 data（nodes/edges及现有元数据），可带 source=agent。project 所属画布的 projectId 必须等于 ownerId；GET单画布响应不含projectId，调用方须从已核实的项目作用域补全，不能省略。用于用户明确授权的画布修改；先读最新版本，原样保留所有非目标字段和真实资产，409停止，不自动覆盖或重试。脚本强制项目归属、版本与完整图结构，不提供删除能力。
- `retry-doubao --input file.json`：POST /doubao/retry，`{id:accountId,transferId,kind:"continue"|"return"}`。continue仅用于核实sendIntent=false、submittedAt为空的发送前失败任务；已提交仅可用return取回原结果。不得自动重发。
- `status`：GET /doubao/status。查看真实账号、额度、任务回执；不提交。
- `canvas-workbench-status`：GET /doubao/canvas-workbench/status。只读取独立账号池与任务，不读取原浏览器账号；平台额度未知时不推定为2次。
- `cancel-canvas-video --input file.json`：POST /doubao/canvas-workbench/cancel，输入 `{id,target}`，仅停止本机交接；已发送的豆包生成可能继续，已发送回填无法撤回。保留原视频和回执。
- `recover-canvas-video --input file.json`：POST /doubao/canvas-workbench/recover，使用原任务 `{id,target:{projectId,episodeId,shotId}}`。先从状态核实原账号、回执和目标；权限校验后仅跟踪原豆包节点，取回已有视频并回填原分镜。随后读取状态和画布验证，禁止重新点击生成。
- `submit-canvas-video --input file.json`：POST /doubao/canvas-workbench/enqueue，参数与submit-doubao一致。仅使用独立画布账号（已登录且绑定画布）；每次调用只接受一次请求，后台按账号串行，跨账号按执行队列已配置的1–10路调度，失败停止，无自动重新生成。主软件工作台的显式豆包批量按钮先校验和保存当前画布，按原节点逐条调用同一接口；打开工作台、勾选分镜与切换账号本身不生成。真实生成须有用户授权，测试只用独立项目。
- `open-doubao --input file.json`：POST /doubao/open，`{id:accountId}`。依据doubao.routes.ts及桌面宿主managed.open，显示该账号已有窗口；有已提交任务时打开原对话，不创建或重发任务。用于用户要求查看浏览器或生成窗口未显示的排查；先用status核对实际任务账号，不能按列表顺序猜账号。
- `cancel-doubao --input file.json`：POST /doubao/cancel，`{id:transferId}`。停止原隔离浏览器的本机交接，保留原回执和媒体。若用户仅授权取消尚未发送的准备任务，先status核对submittedAt为空且uncertainSubmission为false；已发送的平台任务可能继续，不能承诺撤销。实际取消须有用户指令。
- `bootstrap --input file.json`：POST /projects/bootstrap，`{name,flow:{name,data:{nodes,edges}}}`。创建独立验证项目，不复用用户生产项目。
- `chapters --project id`：GET /projects/:id/chapters。
- `rename-chapter --chapter id --input file.json`：PATCH /chapters/:id，仅接受`{title}`，依据UpdateChapterSchema；用户授权后改指定集标题，不改集序、正文、节点或媒体。
- `create-chapter --project id --input file.json`：POST /projects/:id/chapters，`{title,summary?,productionEpisode?:{previousCanvas:{projectId,kind:"flow"|"chapter",canvasId}|null,handoffNote}}`。
- `chapter-flow --chapter id`：GET /chapters/:id/canvas-flow，返回 `{chapterId,revision,flow}`。
- `put-chapter-flow --chapter id --input file.json`：PUT同路径。请求必须为 `{expectedRevision,flow:{nodes,edges},source:"user"|"agent"}`；先读最新版本并保留所有节点与结果。409是失败，重读后明确重做，不自动覆盖。
- `submit-doubao --input file.json`：POST /doubao/enqueue。请求 `{target:{projectId,episodeId,shotId},title,text,autoAssign:true,model,duration,ratio,images:[{name,type:"reference",url}]}` 或指定accountId代替autoAssign。flow目标episodeId是flow ID，章节目标为 `chapter:<chapterId>`。只提交一次，不轮询重发；错误、取消或超时先检查回执，不擅自重试可能已计费任务。

依据：apps/hono-api/src/modules/{project/project.routes.ts,chapter/chapter.routes.ts,chapter/chapter.schemas.ts,chapter/chapter.canvas-flow.schemas.ts,doubao/doubao.routes.ts}，packages/schemas/video-generation.ts。

写入与真实生成须有用户授权。测试使用独立命名项目，不修改/删除现有生产内容；产出全部保留。此脚本没有确认剧本、删除项目、伪造回传或读取私密服务令牌的能力。需要扩充时先核对实际源码契约。

## H3 工作流和参考音频

H3 模型来自用户模型连接目录，`videoModel` 必须使用目录精确 requestModelKey。多个工作流各自配置 `meta.h3Workflow`，禁止把一个工作流的图片/音频/分辨率能力套给另一个。API 以工作流 ID 组成提交地址；Token 是单独的鉴权密钥，不写入画布。工作流目录及模型配置属于设置接口，不由本脚本写入。

已采用的H3稿绑定模型、时长、画幅与图片/音频的顺序和用途；这些内容变化需重新适配。仅改变输出像素分辨率（例如480p改768p）可以复用现有稿，不修改历史版本，也不自动调用适配；当前分辨率仍必须是所选工作流支持的值。支持768p的H3目录默认分辨率为768p，既有节点的显式选择保留。

视频节点可保存显式音频附件 `h3ReferenceAudios=[{url,name,usage}]`，只接受真实已上传或可读取的 MP3/WAV URL，不接受文本占位或文件名充当资产。数组顺序对应 `<Audio 1>`、`<Audio 2>`、`<Audio 3>`，与图片 `<Picture N>` 分别编号；用途由用户或作者明确给出，不从文件名猜内容。运行时按所选工作流 maxAudios 校验、读取真实音频后以 Base64 发送 `ref_audio_0..2`。旧无音频工作流不能附带音频，禁止静默忽略或截断。附件本身不是音频生成任务，也不等同于已经提交视频；实际付费生成仍走同一节点生成链。参考音频变动会使已采用的 H3 候选绑定失配，须重新适配；历史视频资产始终保留。

production-context-tool：POST /public/agents/tools/execute；input为{toolName:tapcanvas_production_context_get,canvasProjectId,canvasFlowId,args:{}}，只读验证GUI同源项目资料工具，不创建对话或调用模型。
