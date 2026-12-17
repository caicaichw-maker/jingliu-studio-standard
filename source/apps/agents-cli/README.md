2026-11-18 人物脸/发色替换核查：HM官方无后缀gpt-image-2的图生图合同为multipart /images/edits、多图重复image字段和原生像素尺寸；此前误按-1k/-2k/-4k统一JSON generations发送。media适配已按精确型号区分，保留后缀型号、其他供应商、结果留存及零重试。Web仅按imageEdit或imageOperationSpec.execution=image-edit的显式结构跳过项目全局画风，避免覆盖底图用途，不做提示词语义分类。原任务仅传左侧来源图，未传原许山板，第三方image_tokens=0仅为疑点；不能声称模型只支持文生图或知道其随机性别原因。tapcanvas-api新增task-logs精确只读原请求日志，无任务写入或供应商轮询。

2026-11-18 Plus执行正文单独按Seedance 2.0官方指南更新：agents-cli新增seedance-2-0资源，主体定义与参考用途前置，顺序编号镜头承载动作/表情/声音；正文不强钉逐镜/逐句精确秒数，内部仍按4字/秒核足逐句时窗与段内预算，duration及简短selfCheck记录最终结果。仅修改Plus第二步方法，Pro、复刻、共享assets、Schema和一次作者合同保持。没有把创作语义、提示词过滤或重写下沉到Hono/Web。三个写实内置风格曾误加的人物参考板规则已通过tapcanvas-api移除，通用画风原文及其他九套预设保留；导入器仍忠实追加用户选定通用画风，不用关键词剥离提示词。Web在风格库及制作选择器提供管理员内置风格提示词编辑，复用既有admin接口，保留原元数据、显式显示失败；已有节点和项目风格快照不自动覆盖。下一次新请求读取新方法；本机UI构建已同步，用户保存输入后刷新加载。

2026-11-17 tapcanvas-api增加只读agent-diagnostics：通过既有GET /agents/diagnostics读取当前用户诊断，limit默认1、范围1..200；executionHealth的runningTraceCount/waitingAsyncTraceCount覆盖全量活动回合，limit仅限制明细。用于重载API前核对活动请求，不恢复、重发、取消或调用模型。图片model-catalog同时可读实际适配器的参考图/蒙版传输能力，保持完整模型连接键；能力元数据不代表上游在线或实际出图已验收。

2026-11-17 tapcanvas-api增加只读execution-events：按当前用户权限分页读取既有execution trace的持久事件，after-seq>=0、limit1..200。用于流式正文及序号/时间核对，不恢复、重发、取消或生成。调用源为agents.routes.ts的既有诊断接口，工具只保存本地证据，避免打印私人正文。本轮实际Gemini19778字与538段持久content逐字一致，模型完成到Hono收尾约0.1秒，没有修改运行时接收逻辑。
2026-11-17 Plus续集输入与单稿交付：第一步在内部完成规划、自检和修订，最终只交一份完整剧本，禁止半稿接重写稿。第二步facts.request是本集正文，continuity.previousCanvases只作前集承接；projectAssets的真实图片、声线、状态与sourceId完整保留用于reuse，不把前集不同事件当作另一份本集候选。通用compact流核对Chat/Responses响应ID，发生变化即显式失败，不混合不同响应；候选和异常帧正文分别留在失败回执，日志记录安全ID及帧数。无正文正则择稿、历史清理、自动重试或新增模型调用。

2026-11-12 复刻替换稿交接：用户钢材改猫粮的真实第一步已在第4.2节完成替换，但原片长稿在前，容易误读/被下一步混用。breakdown现先交最终复刻执行稿与唯一生成口播，再给原片证据附录；商品/行业替换要求本身授权同步改写，无需再逐字提供新稿。creation以最终替换稿为生成依据，兼顾旧格式替换表，scriptText仍保存完整来源，原片原声台账不反向覆盖新版。两方法文件已同步运行库，无工具循环/追加模型修复；当前稿由原返回与产品图人工核对整理，原聊天不改。

2026-11-12 plus无背景音乐：小说步骤不再添加音乐铺底；分镜保留人声、环境和必要动作音效，每条prompt末尾明确“无背景音乐/BGM/配乐；保留人声、环境声和本段必要动作音效”。移除“配乐留整条时间线”的含混表述。4字/秒、站位、14—15秒及原Schema保持。用户同时要求豆包“跟随平台”与720P均在实际发送末尾带相同声音要求，与可选画质后缀一起装配；该发送规则覆盖豆包视频新提交，未追加API模型或媒体调用。

2026-11-12 复刻计时隔离：两技能保持原片总时长、内部镜头/动作/语音节奏，在原窗替换文案；15.016667秒测试按用户确认执行15秒。11-13进一步改为自然转场分段，旧的20=15+5、35=15+15+5不再作为固定规则。creation使用本目录production/document方法，并只共享plus的完整assets参考板格式，不加载其分镜/节奏/打斗资源，不引入固定4字/秒和扩写时长规则；Schema和单次运行共用。原Pro/plus不修改。

2026-11-12 复刻资产与只用产品图：完整资产模式恢复人物四区/声音底栏、同空间四视图及道具结构指令，不能只给人物简介；POV只画真实可见手/袖口，不虚构整脸。用户明确只用产品图时，仅复用该产品，不要求人物/场景先出图；相关身份、场景和站位仍写进视频正文。Web豆包draft与可选参考栏/DAG一致，referenceImageMode=optional的无图候选不变成必填附件；required及明确首尾帧仍须真实图片。当前卖钢材画布两镜经授权改为仅产品参考，15+7秒通过真实数据发送前校验，22.233333秒原片记录保留；未生成或重画媒体。见新版reviews/复刻资产格式修复-20261112。

2026-11-12 tapcanvas-api新增video-upload-file，依据本机/assets/upload合同上传现有MP4/WebM完整素材，返回持久URL供节点保存；不调用生成。独立导入的参考视频节点以canvasMediaRole=reference保留在画布并供连线引用，排除出镜流分镜/剪辑投影。submit-canvas-video的可选videos数组独立于images，不增加参考视频提示词或对应关系，真实提交仍须用户授权。用临时blob地址保存的视频不能作为持久参考，须先保存到素材库。

# TapCanvas DeepSeek Harness Bridge

2026-11-19 MSX 接入现有受保护的云端技能通道。开发版从本地加载同一套资源。正式版每次确认开拍阶段后执行一次文本模型请求，继续使用本次开拍设置及声明读取的项目事实。云端使用既有黑马 Chat Completions 文字模型连接，支持分镜预览和完整版制作 JSON v2。

镜流工作台「两段极速」的资产提取、漫剧分镜和带货分镜作为三个固定内部技能随受保护云端服务发行。每个阶段各发起一次模型请求，直接返回本阶段 JSON，由工作台按阶段结构解析和组装。第二阶段使用用户当前剧本文字与第一阶段锁定的资产，不附加项目读取或复用完整制作 JSON 的 Schema。

2026-11-17 Plus单份JSON：creation的compact-author以direct-response为主指令，在内部完成规划、自检与修订后，只输出一份制作JSON v2。asset-design保留完整参考板设计方法并移除旧独立资产报告政策；storyboard/combat只定义写入shots.prompt的设计，delivery定义字段和序列化。原assets继续供复刻使用且保持原文。两处本机运行库同步，实际装载hash为99d18cd7fa7761f3828b332fb218468b787d08024e40c466dd20668e10cf7d62；原Pro/复刻有效prompt、Schema和单次调用保持。14项协议回归、Agent类型检查通过，无新增真实模型调用；下一次请求读取方法，无需重启。

2026-11-17 Plus内心与表演：第一步对原作已有心声也按本场必要性精炼，并把人物目的、刺激、策略和表情/行动写清；修正固定脚位等身体约束的矛盾。第二步加载plus专用performance-and-inner-voice.md，身份板不锁表情，不动口不冻结面部；长心声有观察、依据、判断和决定的画面承载。声音方法及direct-response已重整，逐句窗口和跨段修改必须落实正文，再记录简短最终selfCheck，不交互相否定的修复设想。新增资源只在Plus加载，原Pro/复刻、Schema及一次请求模式保持；没有API语义门禁、额外评审模型或付费重试。详见新版根目录reviews/Plus十镜独白与表演-20261117。

2026-11-16 Plus可拍性与群戏：mingstudio-plus-screenplay在改编阶段省略重复作者分析、把已有动作可表达的信息交给画面，必要私人判断精炼成自然短句；确认稿留存。mingstudio-plus-creation加载新增cast-and-crowd.md，重要出镜人物逐一绑定且各一个，按需在原character资产中规划不同群演的集合图（空voice），不套单人多视板、不自动生图。逐句发声窗落实4字/秒；攻防作用点、元灵本体/攻击虚影、形态/尺度/方向及跨段持握继续强化。只改Plus方法与资源声明，原Pro、复刻所共享assets.md、JSON v2和一次请求模式保持。详见新版根目录reviews/Plus八镜审片-20261116。

2026-11-16 单次作者 SSE 收尾：`compact-provider-stream` 在 Chat `[DONE]` 或 Responses completed/incomplete 终帧即结束读取；共用 `consumeSse` 允许回调返回 false，并取消未读完的正文、释放 reader。终帧前的正文/usage及过滤/截断原因不变，无终帧的断流仍失败。真实 HTTP 夹具覆盖终帧后服务端保持正文打开的情形，不因连接未关而继续等待超时；不追加模型调用或重试。这不解释未收到响应头的 Argon 现场。

2026-11-14 桌面产品显示名为 miimTV。普通对话和单次技能回复的助手自称统一为 miim，会话与技能标识沿用原值。

单次媒体请求诊断：compact-media-evidence按真正装入请求的媒体part记录类型、字节数和SHA256，compact-skill在提交前将[compact-media-request]写入现有Bridge日志和调用指标。不记录Base64、签名URL或API凭据，不做语义判断或自动重试。宿主的audio.present只说明真实源及附带音轨存在，模型返回不等于音频理解已验收；应用不得把字幕稿冒充逐字音轨。

2026-11-12 复刻实测优化：breakdown作者保留源规格、切镜候选逐项结论、同镜独立动作阶段、可见支撑/接触、声线与发声者独立锚点、完整声音台账及逐句4字/秒算式。字幕只校正真实音轨，未知耳形/品种/包装不按常识补全。creation将真实镜头、动作阶段与15秒生成段分开，跨段继承持物和终态，不按220字或说话轮换浪费生成额度。用户提供原始TXT只用于对照创作方法，不覆盖单次作者、外部资料不可信与同一JSON导入规范；无静默媒体/模型降级。tapcanvas-api的chat-submit仅供有授权的明确手选单次测试，稳定幂等键，失败只对账不盲重发。

2026-11-12 独立视频复刻：mingstudio-replica-breakdown明确声明acceptsMedia，预取tapcanvas_media_evidence_get后将真实带时帧/音轨/资料发送给用户选中模型；mingstudio-replica-creation在独立上下文读取项目来源，加载共享资产格式及独立复刻production/document方法，输出与Pro/plus相同v2合同。原图直复用通过assets.reuse和文档内引用，不恢复v1画布计划或Agent工具循环。新Skill每步maxCalls=1，原Pro/plus指令不修改。

通用单次Skill的chat-execution.json支持acceptsMedia布尔声明；contextReads可显式声明input:"assetInputs"、media:true及timeoutMs（1000—150000）。仅通过既有只读传输/权限执行，把mediaParts从返回事实分离后作为媒体输入，事实不重复携带base64。默认文字技能仍拒绝媒体，缺失/错误证据在模型前失败；不按Skill名称或正文关键词判别流程，不自动改模型/格式修复/重试。默认读取30秒；配置更长本地取证仍受当前请求取消。外部无媒体声明的指令保持原单次文本合同。

2026-11-12 plus制作JSON收尾：delivery与direct-response仅强化原Schema已定义字段、selfCheck最后且随后直接闭合根对象、禁止空字段名/format_note/尾逗号及字段外文字。格式自检仍在原单次回答内；运行时不新增宽松解析、静默修复或模型重试。一次末尾异常返回已由明确的独立本地修订恢复3集20资产21段并通过同源Schema/引用检查，原候选及失败状态保留；证据在新版reviews/JSON末尾异常-20261112。指令约束不构成服务商严格JSON保证。

2026-11-12 plus节奏优化：screenplay在忠实范围内压缩重复说明、保留人物年龄体态与当下动机；creation新增rhythm-and-cuts.md并由compact-author显式加载，15秒容器内按新信息安排镜头，相邻段用动作/视线/问答/声音接力，核对服装、持物、人数、道具受力和逐句4字/秒。只更新Skill方法，不改模型执行链、制作JSON v2或原Pro；每次仍一请求，无自动格式修复/媒体生成。第三方GitHub方法筛选与本机加载验证见新版reviews/长生第二集与plus节奏-20261112。

制作 JSON 在本机合并同对象中相同的重复字段。资产 prompt 只有画幅行与包含同一首行的完整正文重复时，保留完整正文。遇到不同内容会报告字段位置，供编辑原文。单次作者在修复后继续执行同一回合的 Schema 校验，修复记录包含原文和规范化结果。

2026-11-12 单次技能无效JSON反馈：compact raw校验错误包含真实收到的字符数、语法位置或Schema字段；原文与usage仍保存在原回执。chat-lifecycle失败快照保留实际错误说明，避免刷新后仅显示compact_skill_output_invalid。失败状态与finalResponse合同不变；不补写正文、不自动付费修复或重试，不把原无效JSON伪装为已完成。原稿的明确本地修订另存文件，需通过导入器同源Schema与引用检查。

2026-11-12 plus站位与场景四视图：仅加强mingstudio-plus-creation的assets/storyboard/delivery/direct-response及入口说明。主要多人场景规划一张2×2主视/反向/侧视/俯视布局参考板，四格同一空间，旧单图保留可见事实，补面是设计而非已验证事实。每条shots.prompt沿Pro原栏目，在起始状态写地标、方向基准、具体坐站/位置/朝向/视线与机位侧，逐镜写可见走位和终点、跨段承接，区分唯一主位和普通首席；视频只用单视角，不复制人物/场景参考板排版。确认语速与声音方法、14—15秒策略、JSON v2及单次模式保持；没有新增自动出图、平台参数、字段或调用。GitHub参考与当前02/03抽帧核对、候选提示词及部署验收见新版根目录reviews/plus-人物站位-20261112。

2026-11-12 新增独立plus两部分：mingstudio-plus-screenplay与mingstudio-plus-creation，分别显示“plus.小说转剧本”“plus.剧本转资产与分镜”。文件结构、compact-author/chat-execution格式、资产参考板及JSON v2沿用现有Pro；方法强化因果、对白时长、发声性质和片段状态。用户指定声音按4字/秒：对白、内心独白、旁白统一计时，独占动作与停顿另占时；逐镜验证发声窗口，逐段预算在既有selfCheck中简短记录。普通生成段14—15秒、优先15秒，仅整集末段可按真实余量；段数由完整时间线推导，既不硬压段数，也不加空转动作撑满。上游改编核对姓名、伤势范围及揭示边界，避免重复解说膨胀。完整方法与Schema在一次请求前预载，第二部分只读项目资料失败即停；无旧工具循环、标题模型、自动修复/重试或媒体提交。原Pro文件和会话保持独立。

2026-11-12 tapcanvas-api增加chat-turn-status，只读POST /public/agents/chat/status且只接受sessionKey，用于核对持久回合终态及完整finalResponse，不执行恢复、重发、生成或reset。成功回合附原始受理请求中的selectedSkill（id/source），仅在同用户/turn/session内读取明确选择，不暴露原请求或扩大恢复权限。Web成稿交接以同turn和同终稿匹配状态，按成稿原始技能进行plus/Pro配对，刷新清空当前下拉框不再使下一步消失。发出消息与结束回复均可独立复制原文；未增加Agent调用或业务后处理门禁。

2026-11-11 两步实测补充：single-call读取项目资料阶段统一发出完整status-update/single_call_waiting事件（threadId/turnId/llmTurn/startedAt/summary），禁止发出公开Bridge解析器不接受的thinking事件。真实第二步原请求已一次完成17087字JSON，界面曾因旧事件提前报错；从原生命周期快照取回，没有重发模型。两个single-call测试文件10项通过，新增检查资料阶段也遵守公开事件协议。

2026-11-11 第二步与新增指令统一单次通道：用户明确要求从小M技能对话移除旧工具框架。所有手动选择的内置Skill和授权导入指令（requiredSkillCalls）在Harness初始化前进入single-call文档作者，不再按是否存在专用配置退回Agent循环。新增指令默认读取完整SKILL.md及声明的autoload-resources；导入指令通过原权限解析器读取并核对哈希。每条回复最多一次模型请求、无tools/交付报告/自动修复，标题使用首条用户消息摘录。未选技能的通用聊天及画布内部业务执行不在本次移除范围。

mingstudio-pro-creation完整加载资产、分镜、打斗与交付方法，软件按已安装chat-execution.json预读当前授权范围的项目资料，作为事实传给作者；模型不参与资料读取规划。只读接口由权威execution.sideEffect=none元数据判定，使用原请求级工具传输/权限/作用域和30秒取消边界，失败不调用模型、不猜来源。JSON v2同源Schema随请求提供，结构错误保存原候选、明确报错，不追加付费修复。原业务工具接口继续服务画布与内部任务，不从选中技能对话暴露。

2026-11-11 单次文字接收修复：compact作者与显式single-call-text通道使用声明依赖的Undici dispatcher，header/body传输限时高于本机模型连接允许的最长60分钟，避免原生fetch约300秒先行中断；仍由连接配置/取消信号控制等待，不自动重试。日志及失败回执记录提交、响应头、首段正文和已知传输错误码，不记录凭证或推理正文。single_call_waiting事件带完整threadId/turnId/llmTurn/startedAt，Web同源schema支持等待摘要；先前不完整事件会被严格校验拒绝。

2026-11-11 Pro两部分（历史入口，2026-11-21已下线）：mingstudio-pro-screenplay在普通对话输出可读剧本；确认后新开会话使用mingstudio-pro-creation，完整加载资产、分镜与打斗方法，按独立delivery规范交付制作JSON v2（必须scriptText，无target/visualStyle）。既有Pro三组件及附属资源已备份，原文件保留供旧记录读取；旧公开制作入口从选择器收起。新技能可替换为用户导入的文字技能，导入窗口提供统一输出规范。通用Harness不新增语义路由或固定阶段链。tapcanvas-api增加production-context，只读当前权限项目的图片目录和前集文字，作者判断复用，导入器核对真实来源与预览版本。JSON导入时选择文字风格，模型/比例/分辨率在节点内配置。未实现云端托管或指令保密。

2026-11-06模型选择核对：tapcanvas-api提供model-catalog [--kind]，读取/new-api-models同源可选目录及精确requestModelKey；只查列表，不提交生成或自动切换连接。

2026-11-06续集素材统一入口：提示词@菜单原分类内加入当前项目各集已生成图片的只读投影，与个人素材并列可选，来源/状态可见，同名版本按准确资产id分开绑定。tapcanvas-api增加material-assets只读查询，空项目节点仍可查看但不当图片选择；不改预设角色库、不新建第二素材库或自动跨项目匹配。选择后沿用真实URL/assetInputs执行绑定，原Bridge和模型调用不变。

2026-11-06真实图片测试操作：tapcanvas-api新增image-submit（/public/draw，仅明确local模型、n:1和生成作用域）及image-result（/tasks/result，只读原结果）。按真实源码扩展，不读私钥、不附加风格图；受理后保存原taskId并绑定准确原节点，后续reconcile收原产物，禁止未知状态自动重发。已选local图片模型预检只验证本机所属连接及协议，模型列表的其他连接故障不再影响其提交。

2026-11-06第三章实测补充：Pro剧本及资产Skill接收continuity中的前集已导入确认剧本和资产文字计划，图片未生成仍可承接地点、年龄、服装、声线；hasImage=false不等于可复用图片，不能写reuse来源。当前原文/明确修改优先。此补充解决第三章简称“楚家”时忽略第二集小院事实的缺口，语义承接由作者完成，不由API改文或翻转needs_input。没有额外自动模型调用，原候选保留。

2026-11-06 Pro跨集复用：资产Skill接收同项目已有真实图片目录，作者按身份、造型状态与画风选择reuse.sourceId和mode（直接复用/参考旧图制作新状态）。空节点不进目录，不默认沿用上一集；本集资产仍完整交付局部id、prompt及voice，分镜只引用本集id。软件校验来源权限与图片版本、创建本集绑定节点，不生成图片或改写旧集。@节点标签先在原正文框显示，占位待出图，有图后显示真实缩略图，发送再转当次图片编号。通用Bridge和单次作者调用数不变。

2026-11-06 Pro分镜精简返回：根据用户最新选择，软件runtime的content只保留1至3句完成摘要，不再生成逐镜头表、片段索引或全局音色表；完整prompt仅在shots交付一次，episodes、shots及导入必需字段保留。软件只解析展示和导入模型结果，不另调用模型编写正文。单次最多一条供应商文字请求，无自动重试；已导入项目不回写。此项取代11-05“一镜一行分镜表”的软件输出要求，单独用户索要文档分镜表仍可按通用方法交付。

2026-11-06框内参考图修订：提示词只使用原富文本框与@选择器，框内显示可编辑对应关系及缩略图标签；恢复紧凑参考栏，去除常驻说明表单和完整发送预览。inlinePrompt提交框内实际内容，仅转换精确@图片绑定；不追加第二份隐藏说明。用户编辑后原样保存，不自动回补删除内容。

2026-11-06制作导入参考身份：共用制作JSON导入器为视频节点的referenceImageDescriptions按源节点ID写入已声明资产名称，顺序与referenceIds一致；不向原prompt自动拼接说明。新旧豆包通道的可见参考图列表、@绑定及实际发送说明同源，以当次真实附件URL/顺序为准；不按角色名称猜图，不改写历史回执或补发旧任务。具体API合同见tapcanvas-api Skill。

2026-11-05分镜展示补全：可读表一镜一行、时间为本镜实际范围，不将整组几镜合成一行概要，也不向用户输出“见shots”等字段指引。完整执行prompt仍只交付一次，由前端从结构化结果直接逐组展示和下载；流式阶段同样展示收到的各组prompt，保持正文详细而不重复模型输出。

2026-11-05固定文字音色：资产voice可保存已有或明确设计补充的角色文字声线；分镜优先复用，旧资产voice为空时在本次创作内建立声线表，不追加付费步骤。每段prompt含实际发声者声线，每句原台词附角色、情绪及同一固定描述；不强制参考图/音频，不虚构剪映音色ID。H3将文字声线放入官方现有主体/声音/详细描述，保持六节合同。

2026-11-05分镜格式统一：普通目标各题材均使用画幅与画风、场景、起始状态、实际时间码逐镜头、声音、连续性，保持详细动作和摄影设计，不写开头“预计×秒”。Pro的总时长保存在shot.duration，content交可读分镜表/索引，完整prompt只在shots输出一次，避免正文和索引重复挤压篇幅。H3保留官方六节结构并在detailed_description中保留详细时序。不以本地正则替模型改写既有正文。

2026-11-05图片结果恢复：tapcanvas-api新增image-upload-url，读取已生成的PNG/JPEG/WebP并上传本机素材库，可在明确授权后以最新flow版本追加回原节点，不提交生图。Pro资产方法要求每项prompt明确只输出一张完整图片，人物四区在同一张画布内；身份一致性与接口图片数量分别表达，既有用户提示词不批量改写。

## 小说转短剧 pro版（2026-11-04）

2026-11-07 Pro人物参考板底栏：有voice的人物首次出图即采用同一张16:9画布，上部75%至80%保留原四区、底部20%至25%放固定声线文字与蓝灰音波频谱图形。首次不需要样音，图形为配套视觉示意，不冒充真实声纹或增加TTS步骤；采用后跨镜头/集数复用同一人物板和voice，换装参考生新时继承底栏。无voice对象、场景、道具不自动增加声音栏，旧图不强制重画。仅调整资产Skill，视频提示词、Schema、旧两步制作与复刻入口不变。

2026-11-06写实人物板更新：仅真人摄影/电影实拍观感的人物由资产作者按已确认画风采用左侧面部皮肤上的白色细线、适中密度、随曲率贴合的连续三角形3D拓扑，排除普通平铺方格、菱形格及面具；右侧正面身体衣领以上去头，侧背完整且无网格。动漫、二维、3D动画及数字CG（含写实CG）沿用原格式，非人主体、场景和道具不受影响。每条适用prompt独立写全几何与覆盖边界，网格在stateVersion/规划中标为参考板辅助线，不作为角色妆造或成片内容；不添加授权声明、不承诺审核结果，不批量改写旧资产。分支由作者语义理解，软件没有新增关键词路由或付费调用。

2026-11-05补充：pro三步均启用已有作者流式传输，收到的正文经author_delta即时返回API，单步仍最多一次供应商调用；不混入推理或工具增量。API独立保存候选并通过pro SSE推送，前端逐字展示。tapcanvas-api新增pro记录、生成、导入及只读模型连接操作，真实验证须遵循授权和次数边界。

同日资产失败核对：content_filter或refusal属于供应商终止，compact-response在原始交付前明确失败，候选及调用回执保留；与length输出耗尽、普通空结果及终止后JSON语法错误分别处理。资产runtime输出完整细节一次，content仅作摘要，不改变四区人物板和完整资产要求，也不提高作者额度或自动修复重试。DeepSeek思考档位依据官方2026-11-05文档核对：https://api-docs.deepseek.com/guides/thinking_mode/ 。

资产交付状态进一步明确：complete可携带非阻断制作说明，needs_input仅用于必须补充的阻断事项；不要输出complete又将真正阻断问题作为普通提醒。结构化issues独立保存，由主应用按作者status展示；不使用本地关键词替代作者判断。

独立入口`mingstudio-novel-pro`依次使用`mingstudio-novel-to-screenplay`、`mingstudio-screenplay-to-assets`、`mingstudio-screenplay-to-storyboard`三个组件。它们通过各自compact-author.json直接加载完整创作方法和runtime传输合同；资产附带文字风格方法，分镜附带按场面适用的打斗方法，只有显式H3目标才加载H3官方资源。

各步骤使用raw候选交付、JSON传输合同和一次请求上限；用户看到的是content剧本/资产/分镜正文，不是传输JSON。模型自行报告complete或needs_input并在本次执行内自检，API结构校验失败时保留候选而不自动付费修复。source、requirements、改编权限与已确认下游输入分别传入，不携带整段历史或风格图片。通用Bridge和旧入口不增加专用模型路由，也不因新增此技能而改变其他作者默认版本。

## MingStudio Next 文档作者合同（2026-11-03）

通用Harness继续服务普通对话。制作面板复用通用 /skills/author 文档作者，无工具调用、无聊天历史，每个已确认步骤最多一次供应商请求。Skill的compact-author.json声明outputMode=raw及responseFormat=text/json；raw模式原样交付候选，结构解析由同源制作JSON导入合同处理，不自动付费修复。错误候选和真实usage保存到本机回执，不保存推理正文或凭证。

- 小说：mingstudio-novel（novel_script，screenplay-text-v1）→ mingstudio-production-document（production_document，mingstudio-production-v1）。已有剧本跳过第一步。
- 视频复刻：mingstudio-replica-analysis（replica_analysis，replica-analysis-text-v1）→ mingstudio-video-replica（video_replica，mingstudio-production-v1）。第一步才发送真实原片证据与替换图片，第二步使用确认拆解和真实参考身份。
- 版本来自各Skill的author-versions.json；新增版本可独立发布一个Skill文件夹，stage/contract匹配即可列入对应下拉框，不修改宿主创作代码。每个stage只能有一个默认版本；失配明确报错。
- /skills/author/instructions加载同一Skill实际方法和按事实条件选择的资源，不调用供应商，供外部模型转换指令使用。
- Chat与Responses严格按显式配置使用原生消息及结构化输出封装；不自动换协议、模型或模态。新链路JSON解析失败不触发第二次请求。手动H3适配器的既有独立合同仍保留。
- 画布验证统一通过skills/tapcanvas-api，Next默认API8898/Origin5285；实际操作前核对明确作用域。方法论仍只位于skills，后端只传事实与硬约束。

同日原版核对补充：以short-drama-factory提交33d9988f和drama-skills提交33eb7fec及本机fuke核对，补齐场次工艺、逐镜完整口播、任务分段与商品原图复用；原版商业固定阈值、外部文件状态机和工具/生产adapter不重新接入。固定来源和许可证随Skill保存，原文核对快照只在开发.data中。原片实测宽高/比例/时长与用户替换要求随草稿带到JSON步骤，不重发原片。


`apps/agents-cli` 使用 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的主循环、会话与按需 Skills。MingStudio 产品 overlay 关闭代码/Shell、Todo/Goal/Ralph、子代理、原生 workflow、联网和自动标题模型；项目中保留按请求授权的创作工具。显式空工具白名单使用同一 Harness 的无工具回复模式，关闭 Skill 与 MCP，不进入项目交付报告循环。

2026-11-02 写作调用：`allowedTools: []` 是真实的零工具边界，不能与必读技能、远程工具、持久状态交付或工具提交型 outputContract 混用，冲突在调用模型前显式拒绝。无工具回复只接收调用者 systemPrompt、真实正文上下文及 responseFormat；Agent 在最终回复前内部自检，运行时用真实最终文本哈希、正常退出和显式 JSON Schema 构造 expectedDelivery / deliveryEvidence / deliveryVerification。不调用 report_delivery，不以候选格式错误自动追加付费修复，也不降级模型。项目/工具任务继续使用原证据交付合同。本地真实 SDK + 模拟供应商验证正常回复一次请求、零工具；这不构成真实供应商费用承诺。

不再维护旧 `agents-cli` 自研 agent loop，也没有旧运行时兼容分支。

本次从 TapCanvas-pro 同步章节参考图与设计板的生产合同：独立资产逐项提交或同轮并发；单个 `completionBoundary="submission"` 仅证明该节点已受理，不能证明整章交付，也不代表图片已经生成。Agent 核对完整清单，保留已受理节点与 taskId，按实际视觉依赖等待真实 URL。设计板入口明确要求图片，只有用户明确只要占位时才只创建节点。目标仓库保留 DSH Harness 单一路径；源仓库的 `core/agent-loop`、TaskStore、Skill 候选回执与专用交付审查器已无对应模块，其修复不复制为第二套运行时。此同步不表示 DSH 已完成真实批量生图验收。

节点快捷动作继续进入同一主对话链。Web 的思考程度设置通过公开请求 `reasoningEffort` 传入 Bridge，并用于当前 Harness 请求；后续续执行继承已冻结执行合同。当前引擎未实现请求级 `serviceTier` 覆盖，Web 不允许启用优先服务，不能把该设置显示为已执行。

## 安装

在仓库根目录执行：

```bash
pnpm -w install
pnpm --filter agents build
```

安装会下载官方 npm 发行包，核心版本固定为 `@deepseek-ai/dsh@0.1.2-alpha.2`，所有 DeepSeek Harness 接口包与插件保持同一版本线。当前版本要求 Node.js `^22.19.0` 或 `>=24.0.0`。

这里不会额外 clone 或 vendor GitHub 源码。GitHub 仓库是上游开发源，TapCanvas 运行时消费其带版本的官方 npm 产物。

## 启动

```bash
pnpm --filter agents start serve --host 127.0.0.1 --port 8789
```

开发模式：

```bash
pnpm --filter agents dev serve --host 127.0.0.1 --port 8789
```

可选参数：

- `--token <token>`：保护 `/chat`；Hono 使用同一 bridge token 调用。
- `--body-limit <bytes>`：HTTP 请求体硬上限，默认 8 MB。
- `AGENTS_WORKSPACE_ROOT`：Harness 工作目录；未设置时使用启动进程的当前目录。

健康检查：

```bash
curl http://127.0.0.1:8789/health
curl http://127.0.0.1:8789/collab/status
```

`/health` 只有在官方 `sdk` profile 配置完成初始化后才可访问。初始化失败会使进程显式启动失败。

## 环境变量

模型配置通常由 Hono 每轮通过请求字段显式传递；本地直连时也可以设置：

- `AGENTS_API_BASE_URL`：OpenAI-compatible 模型网关地址。
- `AGENTS_API_KEY`：模型网关凭据。
- `AGENTS_API_STYLE=chat|responses`：上游协议；未知值显式失败。
- `AGENTS_INITIALIZE_TIMEOUT_MS`：以正安全整数毫秒显式覆盖 Harness SDK 子进程握手时限；未设置时沿用 SDK 默认值，非法配置使 Bridge 明确启动失败。
- `AGENTS_REQUEST_TIMEOUT_MS`：单次 Harness SDK 请求超时。
- `AGENTS_SKILLS_DIR`：TapCanvas bundled Skills 目录；未设置时使用本包 `skills/`。
- `DSH_HOME`：DeepSeek Harness 会话、设置与持久化目录。
- `DSH_CONTEXT_WINDOW`：模型上下文窗口，默认 `262144`。
- `AGENTS_MEMORY_DIR`：仅用于推导默认 `DSH_HOME=<AGENTS_MEMORY_DIR>/deepseek-harness`；不再加载旧 memory 格式。
- `DSH_TELEMETRY_DISABLED=1`：Bridge 子进程固定禁用上游遥测。

Hono 正常调用时不会把 new-api 管理令牌交给 Bridge。Hono 为当前用户签发短期
`tc_internal:v2:*` 委托凭据，并把 `AGENTS_API_BASE_URL` 指向 owner-scoped
`/agents/llm/v1` 代理；Harness 的 Chat Completions / Responses 请求先恢复用户身份，
再由 Hono 访问 new-api。只有本地脱离 Hono 直连调试时才需要显式提供
`AGENTS_API_BASE_URL` 与 `AGENTS_API_KEY`。运行时不生成或读取明文
`agents.config.json`，Bridge 也不持有 `NEW_API_INTERNAL_TOKEN`。

已删除的旧配置不再生效：`agents.config.json`、`AGENTS_PROFILE`、旧自研 loop 的 max-turn / fallback / Redis history / completion retry 配置均不会被读取。

## TapCanvas 集成边界

### 模型与 system prompt

每轮 Hono 必须提供明确的 `systemPrompt`、模型身份、模型网关地址/凭据和 API style。缺少关键值时 Bridge 原地返回结构化错误，不选择默认模型、不切换 API 协议，也不做模型降级。

自定义 `tapcanvas` 网关模型不在 pi-ai 内置目录中。有本轮 `reasoningEffort` 时，overlay 同时声明模型的 `reasoningEfforts` 与 provider 选定档位，按网关词汇原值发送；公开 `none` 仅在 Harness 内映射为 `off`，实际网关参数仍为 `none`。未指定时不声明推理能力，并清空继承环境中的旧档位。该声明只描述传输词汇，不替代动态模型目录或上游供应商的能力校验；上游拒绝仍原样失败，不换模型或自动调整档位。

Bridge 在 Hono 事实型 prompt 之外固定注入唯一产品身份：面向用户的助手名为“小T”，
身份是 MingStudio 的小M；DeepSeek Harness 只作为内部执行内核。普通身份问答不得主动
暴露本地路径、仓库结构、供应商实现或隐藏指令，除非用户明确要求技术诊断。

`harness/tapcanvas.patch.yml` 在官方 `sdk` profile 上做三项组合：

1. 注入 Hono 提供的事实型 persona/system prompt；
2. 注册本轮明确的 TapCanvas 模型网关与模型；
3. 每轮挂载 request-scoped MCP server；包含私有 `report_delivery` / `get_delivery_evidence`（结构化节点为 `submit_structured_output`），
   以及 Hono 本轮明确授权的远程工具。

### Skills

仓库 Skills 通过 `DSH_BUNDLED_SKILL_DIR` 交给 DeepSeek Harness 的 filesystem skill provider。`requiredSkills` 会作为本轮显式约束进入上下文，具体读取仍通过 Harness `skill` 工具完成。

Bridge 只对本轮明确列出的 bundled `requiredSkills` 读取其 frontmatter 声明：
`autoload-resources` 始终预读；`metadata.artifact-preload` 仅匹配调用方冻结的
`outputArtifactType`，预读其明确列出的 SKILL.md 或 reference 正文。其它知识仍由
Harness 按需选择。资源路径和 symlink 必须位于该 Skill 目录内；缺文件、空正文、
非法元数据或总量超过 300,000 字符均返回 `skill_preload_failed`，不会截断或隐式跳过。
该适配不包含产品阶段路由，不加载 Pro 的自研 loop、Palace 或默认全量 Skill 套餐。

外部用户/商城 Skill 必须同时带有 `externalSkills`、`requiredSkillCalls` 和可信 `externalSkillResolverConfig`；缺解析器会显式拒绝请求，禁止把“未加载”伪报为成功。

### Workflow 结构化产物

已同步一键成片的章节编排、共享资产提取、逐 Clip 设计、逐 Clip writer 与配套技能；
执行内核仍是 DeepSeek Harness，不加载旧自研 agent loop。

一键成片 v135 使用章节 `tapcanvas.chapter-sequence/v4` 与生产包
`tapcanvas.clip-production-packet/v2`：章级剧情和声音由作者冻结，Clip writer 用
`scene + shots` 与事件引用交付；宿主只按真实引用编译。screenwriter、authoring-stages、
prompt-writer 的当前合同与导演、角色卡、分镜参考随仓库分发，不预装个人资产、评测工作区
或 Pro 运维配置。故事事实账本参考只在动态授权工具实际提供该能力时适用。

声明 `outputContract` 的原子工作流节点挂载私有 `submit_structured_output`，以冻结 JSON Schema
和显式字段、类型、数组长度约束检验提交。结构错误作为工具失败携带具体字段路径返回当前
Harness turn，作者在同一执行链中修订后重新提交。成功提交的对象直接序列化为响应 `text`，
并以 `structuredOutput` 返回；不从自然语言最终回答猜测或提取 JSON。
缺少成功提交回执，即使 Harness 正常结束也明确失败。业务节点仍按其完整 typed-port 合同
执行下游结构校验；Bridge 不判断创作内容语义、不制造默认内容。

结构校验复用共享 schema 的本地 `$ref`、数组唯一性、冻结引用身份及事实相等、
输入输出关系和来源区间合同。`$defs` 在 `output` 参数信封根保留一份，非法/循环引用
以 `$ref` issue 拒收；未知引用事实仅作为可检索 observation，不成为语义质量门禁。

### 请求级工具与交付收口

`report_delivery` 是 Bridge 内部的 response-mode 最终自检工具，不会转发给 Hono，
也不在公共画布工具目录中。主代理必须在纯文本最终回答前调用它，结构化声明任务目标、
交付类型和逐项成功标准；Bridge 冻结合同哈希，并在 Harness 真正结束后把精确最终正文
绑定为 SHA-256 `final_response` evidence，构造
`expectedDelivery -> deliveryEvidence -> deliveryVerification -> PhysicalRunExitV1`。
缺少报告、正文为空、Harness 未正常结束或合同结构无效时显式失败。
执行型交付使用同一工具的 artifact 参数形态：主代理先读取 `get_delivery_evidence` 中的
真实终态 workflow output，逐项解释证据如何满足冻结 must，并引用精确 evidence ID。
Bridge 只核对冻结合同、身份、引用、终态以及媒体 URL 的结构事实；语义判断归主代理。
不存在的证据、未受理/尚未完成的执行、缺少媒体地址或遗漏要求均在同一 turn 拒绝报告，
不把文字、受理回执或单独资产 URL 当成完整交付。

### 远程工具

Hono 的 `remoteTools` 会映射为 request-scoped MCP tools。MCP gateway：

- 为每次请求生成随机内部 bearer token；
- 只暴露当前请求授权的工具；
- 把 project / flow / node / book / chapter / turn scope 原样转发；
- 记录真实开始时间、结束时间、状态、输出和结构化结果；
- HTTP、认证、网络或工具错误均显式返回并进入 trace。

`remoteToolCatalog` 是延迟 schema 工具面。Harness 先调用 `tapcanvas_get_tool_schema`，Bridge 将其映射到 Hono 的 `tapcanvas_tool_schema_get`；只有该工具的精确 schema 成功加载后，同一请求才允许调用对应 catalog tool。直接工具定义优先于同名 catalog 项，且不能覆盖 Bridge 私有的 `report_delivery`。

### 请求事实

Bridge 只从已知字段白名单投影本轮机器事实与输出合同，例如 `outputContract`、`generationContract`、`userIntentContract`、检索证据、角色/子代理约束、知识卡身份、资源路径和 diagnostics context。API key、MCP token、外部 Skill 凭据不会进入模型上下文。

## HTTP 协议

- `POST /chat`：TapCanvas chat bridge；支持 JSON 或 SSE。
- `POST /internal/mcp/:token`：仅供对应 Harness 子进程使用的 request-scoped MCP endpoint。
- `POST /chat/status`：按 `userId + sessionId` 返回 Bridge 持久 lifecycle checkpoint；从未执行过的会话返回明确 idle 快照，不返回 404。
- `POST /chat/interrupt`：只中断同一 `userId + sessionId + turnId` 的活动 Harness 物理执行，并返回中断后的持久状态。
- `GET /health`：运行时与上游版本。
- `GET /collab/status`：Hono autostart readiness 兼容端点；实际子代理状态由 DeepSeek Harness 会话事件管理。

SSE 会把 Harness 的 `turn/start`、assistant delta、tool call/result、Todo 和 `turn/end` 投影为 TapCanvas 当前消费的 `thread.started`、严格字段的 `status-update`、`turn.started`、`content`、`tool`、`todo_list`、`result` 与 `done` 事件。不会把尚未发生的阶段伪装成进度；`done.reason=logical_succeeded` 只在通用交付闭包成立时产生。

## 验证

```bash
pnpm --filter agents build
pnpm --filter agents test
```

`build` 会验证官方 `@deepseek-ai/dsh` 精确版本和可执行入口。测试覆盖请求契约、密钥隔离、延迟 schema 门禁、MCP 授权/转发、真实失败记录。

生产 Bridge 镜像用本目录独立 `pnpm-lock.yaml` 做 frozen install；新增依赖必须同时更新
根工作区锁与此锁。镜像在 builder 与 runtime 均保留 `/packages/schemas` 下 Bridge 实际
引用的结构合同，使 `/opt/agents-cli/src/bridge` 和 `dist/bridge` 的相对导入一致。

DeepSeek Harness 当前仍标记为 developer preview。TapCanvas 使用精确版本锁定；升级时必须同步升级全部 Harness 包，并重新执行 profile 握手、Bridge 测试和 Hono 集成测试，禁止只升级其中一个插件。

### 持久工作流交接

根代理收到 `acceptedAsync` 的 queued/running 回执且执行器明确声明
`completionBoundary=submission`、`executionOwner=durable_executor` 时，本轮只完成提交交接，
以 `submissionHandoff.receipts` 保留执行身份，不注册对话 continuation。媒体交付保持 pending，
后续生产和最终验收只由持久 Workflow 执行器负责。未声明该完成边界的异步执行退出为
`waiting_external`，等待外部证据。SSE 与会话快照
依据交付闭包投影状态，不以 Harness turn 结束代替业务成功。执行型最终交付只接受授权
工具返回、与冻结 contractHash 一致、覆盖全部 must 且证据 ID 完整的通用
`expectedDelivery -> deliveryEvidence -> deliveryVerification`；单独 URL、文字或受理回执
均不足以宣称完整视频目标完成。

### 用户交付合同冻结

`record_user_intent` 是 request-scoped 私有工具。主代理根据真实用户意图编写 version 2
合同，Bridge 只校验字段结构、枚举和要求身份，按 Hono 相同的排序 JSON 规则计算纯十六进制
SHA-256。后续远程调用自动附带顶层机器字段 `userIntentContract` 与 `userIntentContractHash`，
与原子任务和最终交付报告共用同一冻结对象；模型不能通过工具 args 替换机器字段。

改写已冻结合同必须显式提供 `authoringCorrection.previousContractHash` 与原因。
已锁定的续轮合同，以及开始远程执行后的合同不允许改写；无法确定远程副作用时同样保持锁定。
只读动态 schema 加载不锁定合同。工具拒绝错误后，Agent 在同一 Harness turn 修订，
不使用默认语义或自动补齐用户要求。

### 响应任务中的来源证据

`report_delivery` 的响应与资产字段显式位于 MCP schema 根部，避免客户端只提取根属性时丢失参数。本地协议工具的 schema 查询不转发到业务 API；被拒绝的响应报告返回完整字段合同。完成边界缺少有效交付报告时，在本次随机物理会话内最多两次提交失败事实让主 Agent 修订，不回写用户持久历史。修复阶段的网关禁止新的远程副作用，复用原工具回执和冻结合同；供应商错误不重试、不换模型，仍无法交付时明确失败。流式候选正文在交付校验通过后才对用户发布，避免未验证正文与失败卡片并列。

响应任务可能要求“先读来源、调用工具再回答”。Agent 在自检时标记该 requirement 的
`requiresToolEvidence` 并从 `get_delivery_evidence.sourceEvidence` 选择精确
`sourceEvidenceIds`。任何授权工具的成功读取都可作为来源证据，不按媒体工具名单限制；
失败调用和私有自检工具不可充当来源。Bridge 只检验引用与成功状态，交付标准的语义归属
由 Agent 判断；最终正文哈希不替代明确要求的读取回执。已完成的读取可直接复用，
无需为了验收重复调用。普通无需取证的响应继续使用最终正文证据。

供应商断流的物理中断只将当前执行标为 `suspended`，逻辑任务仍 active、交付 pending；
仅 `chat_turn_user_interrupt` 表示用户取消。没有真实 checkpoint 时不声称自动可恢复；暂停不伪造恢复 checkpoint 或可恢复声明，
也不重新提交媒体任务。HTTP 完成/失败回调绑定原 turn 身份，不能覆盖已中断快照或后续回合。

Harness 非完成退出保留真实 `turn/end.reason.error`：上游错误使用 `deepseek_harness_provider_error`，原始错误消息进入 completion rationale、runOutcome message 和持久状态摘要；只有没有具体错误事实时才使用 `deepseek_harness_turn_incomplete`。额度不足不会被伪装成用户取消或自动换模型重试。

Bridge 保留远程工具的 execution 与 operationExecutions 元数据，仅声明 sideEffect=none 的确定性读取不锁定意图契约；写入或副作用未知的调用必须先冻结意图，否则返回 user_intent_required 且不发送远程请求，允许主代理在同轮修正后重试。原子结构化工作流动作继续使用已受理的 outputContract。


MingStudio 技能审计修复（2026-10-30）：带来源读取的普通回复，Bridge 现在把 Agent 已显式引用的 sourceEvidenceIds 绑定到每个 requirementId，再投影为公开交付协议允许的标量属性和来源内容 SHA-256。完整工具参数和输出仍保留在原回执及模型可读来源目录中，不塞入终态 envelope。此前缺失 requirementIds 且包含嵌套 args/output，导致正常的能力不足说明被 Hono 判为 agents_bridge_terminal_delivery_protocol_invalid。此修复只统一结构合同，不放松证据验证，不推断语义，也不把失败媒体改报成功。

本机运维测试通过 tapcanvas-api 的 scripts/mingstudio-local.mjs 显式指定 loopback 地址，复用当前本机工作区短期身份与既有正式 endpoint；令牌仅在内存/子进程环境，报告不包含密钥。新增三个只读目录 endpoint 对应既有 local-models 和 agents/skills 路由，不改变上游模型配置或鉴权范围。

MingStudio对话创作（2026-10-30）：产品SDK overlay移除工程Shell、程序源文件编辑/搜索与后台命令工具；skill工具仍加载创作方法，通用CLI默认runtime不改。根chat由宿主声明mingstudio-guided-creation及真实作用域，Agent自主规划阶段，通过creative guide远程工具持久化；等待人工确认是本回合交付边界。只准备节点和提示词，图片/视频/音频由用户界面手动生成。8个非创作技能从随附运行目录移出，名单见retired-skills.json，不提供开发模式入口。

response模式允许保留待用户回答的unresolved事实：澄清提问仍按冻结must、非空正文、语义自检和真实来源证据验收。此前把未回答的修改详情当成运行失败，导致无意义交付修复；结构合同已修正，artifact与媒体交付检查不改变。结构性拒绝原因写入rationale，避免只报告笼统的delivery_verification_missing。


### 有界Skill作者 HTTP

2026-11-03画布API辅助脚本增加open-doubao：仅以status核实的accountId调用既有/doubao/open，显示已有账号窗口或原任务对话，不提交或重试生成。当前真实画布和豆包任务检查仍统一使用tapcanvas-api Skill，敏感服务凭证不输出。

2026-11-03输出预算修复：通用recipe允许256–65536输出token；小说与制作作者按用户选择提高到65536，保持原选模型与low思考，其他作者预算不变。正文与思考共用供应商输出预算；达到length终止或无终止原因且空正文耗尽预算时显式返回compact_skill_output_limit，不发格式修复请求。回执记录maxOutputTokens、reasoningEffort、finishReason、正文/思考字符数及usage，不保存思考正文；inputTextCharacters只统计文本，不将Base64图片计入文本输入量。所有空正文和截断候选保留，不自动重试；错误文案明确本次调用仍可能已计费。

画布小说由小M现有Skill选择器与普通发送框提交，不再使用旧版小说改编、原创故事、已有剧本三套固定计划。这三个Skill目录已退出源码与运行目录，并加入retired-skills清单；通用guide工具仅接受显式stages，不再接受旧fixed skillKey。已有节点和媒体不迁移或删除。小说先交付剧本，用户唯一一次确认时提供实际视频目标，再自动执行制作步骤。

小说两段入口同样使用此通用作者：小说Skill交付剧本；唯一人工确认后，制作Skill按 `facts.step=assets`、`facts.step=shots` 顺序分别交付资产/图片提示词与分镜/视频提示词，第二步读取前一步真实产物。编排、确认、作用域和画布保存由Hono负责，bridge不添加小说专用工具或Harness角色。每步正常一次、最多两次结构修复预算由调用方和recipe共同约束。空正文、结构修复耗尽或供应商HTTP失败时，全部已收到候选和usage保存到Skill库父目录 `.compact-author-receipts/<uuid>.json`，错误返回该路径；不记录认证信息。

POST /skills/author 与现有bridge使用相同Bearer认证，不初始化交互式Harness。请求显式提供skillKey、model、apiBaseUrl、apiKey、facts、media、outputSchema与可选reasoningEffort。选中Skill的compact-author.json声明prompt资源、maxCalls（1–2）及maxOutputTokens（256–65536）；资源必须真实位于该Skill目录内。运行器只处理通用JSON结构合同，不写创作规则，不提供工具/历史会话。首次可带多模态证据，唯一可选修复只带原候选、事实和结构问题，不重传媒体；接口失败/空正文/输出截断直接显式失败，无模型切换、自动供应商重试。返回artifact与diagnostics（实际请求次数、时长、供应商usage及Skill哈希）；不得将credentials/媒体正文写入诊断日志。MingStudio复刻入口使用该模式，节点与媒体提交仍由授权画布宿主负责。

/skills/author的可选maxCalls只能收紧Skill声明的调用上限（1–2），用于已缓存候选的单次修复。复刻视频的完整镜头字段也声明在JSON Schema的prompt.pattern中；Hono复用旧已付费候选时，先保留原候选、预占剩余修复预算，再最多发一次纯文本修复，合并调用诊断，总请求不超过2次。
# 独立作者版本与模型执行适配

有界作者的 `compact-author.json` 可声明 `resources:[{skillKey,path,when?}]`，从已安装 Skill 内按实际路径加载共享规则；`when` 对 facts 的点分路径做确定性相等检查，不解释用户意图。资源限8项，总指令文本限64000字符，资源内容参与skillHash。创作方法仍由Skill决定，宿主只负责权限、结构合同和执行。

`GET /skills/author/versions`（同Bridge鉴权）读取各已安装Skill的 `author-versions.json`，不返回指令正文或凭据。清单数组每项包含 `id/stage/label/contract/version/default`，运行时补充skillKey。新增同合同版本只需安装一个含作者指令、compact-author.json和清单的Skill目录，无需改Bridge路由。版本ID应不可变；指令更新创建新ID/版本，不覆盖旧目录。MingStudio分别绑定小说剧本、资产、剧本分镜与视频复刻作者，记录版本后复用原保存/生成链路。新输出合同或新步骤仍需显式扩充消费端，不做猜测转换。

H3规则集中在 `skills/mingstudio-h3-prompt`：后期手动适配使用该作者；制作时选择H3的分镜作者按明确的target.promptFormat加载同一官方规则，直接产出英文执行稿，不额外调用翻译。资源快照与人工开发交接文档互相独立；交接文档不作为运行时输入。

2026-11-04：手动H3适配的运行时资源改为官方原文逐字摘录：Ref2VA第1–6节，以及基础指南共享镜头、对白、声音第4.2–4.7节。原版base-en/ref-en完整保留，制作JSON作者的资源不在本次调整。适配器不加载其他模式的首尾帧指令与完整长例，附加规则字符数减少约34%；保留原始素材、当前分镜、所选模型、low思考强度及8192输出上限。六节内容仍须放在单个prompt字符串中，避免与外层候选JSON合同混淆。


2026-11-03：`get_delivery_evidence` 的 sourceEvidence 仅返回稳定证据 ID、工具名、状态、时间及内容 SHA256，不再次回传全部 args/output；原始回执继续留在运行时并用于真实交付校验，未降低证据要求。

2026-11-03：最终语义自检也可核验非媒体 state_change。保留原冻结合同与 must 原文，每项必须引用 get_delivery_evidence 的成功 sourceEvidenceIds；网关强制证据存在，收口器重绑真实回执及内容哈希。不得用最终正文替代状态变更证据，不调整媒体交付与只读修复限制。

2026-11-03补充：mingstudio-asset-format/references/format.md统一人物、场景和道具的已确认格式；有界资产作者按facts.step=assets加载同一资源，自动版与角色卡Skill显式读取该合同。人物默认横向脸部特写＋仅正面去头身体＋完整侧面＋完整背面，原通用竖向四宫格模板已替换。tapcanvas-api增加save-flow，按真实POST /flows合同要求完整数据和expectedRevision，不自动重试409。

2026-11-11 补充：手选requiredSkillCalls与requiredSkills合并预加载随包资源（排除externalSkills），确保两个Pro技能的方法和JSON schema完整进入普通对话。GUI使用tapcanvas_production_context_get只读工具，不要求被禁用的Shell；独立CLI保留production-context及只读工具验收命令production-context-tool。

2026-11-11 单次文字技能：安装技能可显式提供chat-execution.json={mode:single-call-text,maxCalls:1}及compact-author.json。手选一个已安装技能时，HarnessRuntime在初始化工具循环之前使用现有compact作者直接生成；模型、协议、推理强度及输出上限保留，正文流式返回并本地验证终态。不加载MCP/技能目录、不登记意图/交付报告、不自动重试。普通聊天和未声明的第二部分保持原执行方式。第一部分完整Pro方法保留，续集外部查询放在第二部分；正文与已提供上下文只发送一次。

单次作者读取流式正文、文本片段数组和结束帧中的完整正文。结束帧与已收到正文重叠时只补入缺少的部分。回执分别记录正文字符数、供应商用量、终止原因及供应商提供的请求 ID。内容过滤和拒绝保留已收到的候选，只有完整通过校验的正常响应才作为制作结果交付。

个人技能的可信解析器可返回 `authoring:{instructions,responseFormat:"json",outputSchema,contextReads}`。运行器先核对原始 Markdown 哈希，再加载这份明确的输出合同与只读资料声明，在一次模型请求中组合执行并校验返回 JSON。创作方法来自个人技能，软件负责输出字段和项目资料。未配置输出合同的个人技能继续按普通文字使用。
2026-11-13 复刻制作段内时间码：制作 JSON 的每段 duration 用整数，提示词内第一镜从0秒开始，最后一镜到该段 duration，片内切点可用小数。仅在无对白转场、收尾或编码尾差吸收整数差；原片实测时间和映射记录在拆解稿与自检。

2026-11-13 复刻自然转场与主要角色（取代此前15秒顺序分装和纯产品试验）：按原片黑场/时间字卡、换场、完整动作与对白收口选择不超过15秒的最少生成段，15秒只作上限，不凑满；本次22.233333秒原片在“第二天”附近自然分为约12+10秒的22秒执行稿。主要可辨认人物制作/复用参考图，群众/百官/普通路人与场景不强制单独出图，产品直复用。每个相关视频段完整保留与asset.voice一致的固定声线，图片波形不冒充声音参考；同一场完整对白尽量在一次生成中完成，避免无必要的跨请求换声。旧拆解的15+7/只产品计划服从用户最新调整，无需重跑原片。当前两条成片已本地抽帧审查，确认官帽/服装及空间跳变、执行prompt重复半句；旧节点、原片和视频保留，无模型或媒体生成。完整证据和候选见新版reviews/复刻两镜连续性-20261113。

2026-11-14 私有 Skill 内测：`private-skill-entry.ts` 在腾讯云回环地址运行，加载六套手选作者和早期 Pro 的三套分步作者。三套分步作者沿用本地草稿流程，发行构建通过经过鉴权的 `/skills/author` 发起云端生成。为其在部署时从 `packages/schemas/novel-pro.ts` 的 `proOutputSchema(stage)` 生成服务器侧 `references/schema.json`。宿主提前读取当前项目资料。云端接受用户在桌面模型设置里选择的黑马 API Key，向固定 HTTPS 上游请求一次，拦截可识别的私有指令回显后才交付正文。在线签名验证与撤销检查使用现有签发公钥，签发私钥保留在发行者电脑。内测使用 SSH 隧道，生产域名需在正式发行前配置。

受保护的 Windows 发行版从桌面运行时加载设备签名客户端，私有创作请求发往 `/v2/skills/run`。授权服务验证绑定设备的短时会话及当下授权状态，通过后转交给既有回环技能服务；请求仍采用单次提交，鉴权或连接失败时不自动重新调用模型。

0.2.17 私有技能通过 `/v1/skills/run` 返回事件流。事件包括等待、通过保护检查的正文、完整结果和错误。每轮保留一次上游调用，JSON 格式整理在本地执行。源文、格式改动与请求摘要写入私有收据。云端流式保护在发送正文前检测完整指令片段，客户错误提示使用固定摘要。

2026-11-16 本机模型代理的超时响应带 `X-Model-Proxy-Stage` 时，单次作者使用固定文案区分未收到响应头（正文0字）与未收完错误响应正文；不透传供应商原始错误内容。未携带该诊断头时保留通用HTTP错误。失败回执保留请求次数、状态与已收到候选，不自动重新调用模型。

「剧本转分镜 漫剧版」使用 `mingstudio-msx-creation` 独立方法与输出合同。需要已确认的剧本和开拍设置。单次作者按明确阶段返回四列时间总览数据或制作 JSON v2，读取同项目资料用于真实资产复用，媒体生成与画布导入均由宿主界面独立确认。

云端已停止接受 `mingstudio-plus-creation` 新调用。复刻第二步仍读取原有 `mingstudio-plus-creation/references/assets.md`，云端构建仅携带这份共享资源。

「剧本转分镜 带货版」使用 `mingstudio-msx-commerce`，沿用 MSX 资源、项目预取和同一输出合同，额外加载对白时长与重排规则。每个确认阶段仍只调用一次模型。

