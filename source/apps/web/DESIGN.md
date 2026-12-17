# MingStudio Web · 执行映射

2026-11-05 用户批准的豆包原生工作台“暖白＋淡香槟”仅作用于 `apps/mingbrowser/src/canvas-workbench` 本地外壳；它不改变本文件的 Web 暗色主题、主页、提示词或画布规范，也不向远端豆包网页注入主题。局部契约见 [doubao-champagne-workbench.md](../../docs/design/doubao-champagne-workbench.md)。

视觉真源为 [../../Design.md](../../Design.md)，实际位置 `D:/MingStudio-Next/source/Design.md`。本文件只说明 Web 如何执行该规范；2026-11-04 用户批准的黑灰/银白/低饱和紫色方向取代旧蓝青与 Apple 蓝色规则。产品行为以 [../../PRODUCT.md](../../PRODUCT.md) 为准，主页构图以 [neural-workspace.md](../../docs/design/neural-workspace.md) 为准。

## 主题与样式来源

| 来源（相对 apps/web） | 执行责任 |
|---|---|
| `src/styles.css` | 共享表面、文字、边界、半径与间距 CSS 变量；CSS border-strong 当前为 rgba(198,203,211,.24)。 |
| `src/dark.css` 与 `src/styles.css` 的 studio/canvas/media-empty 规则 | 微灰黑编辑器/展开小M基底、略亮输入区与工具栏、灰色节点和安静边界；左上常规灰字名称及容器收缩。 |
| `src/canvas/CanvasGridBackground.tsx` | 极弱点阵颜色与原缩放淡出；保留现有显示/隐藏控制，不再强制隐藏。 |
| `src/ui/chat/ChatComposerAppearance.css` | 小M输入区使用 studio-panel/border，与全局展开态规则一致。 |
| `src/canvas/nodes/{TaskNodeCard.tsx,TaskNode.tsx}` 与 `taskNode/components/{GenerationOverlay.tsx,GenerationOverlay.css,MediaEmptyState.tsx,ImageContent.tsx}` | 轻量壳/完整节点共享真实执行反馈和空媒体身份；保留已有重命名、媒体与生成动作。 |
| `src/theme/mingStudio.css` | 品牌动作/选中态/占位/状态与连线变量的紫色覆盖，文本选择、caret、焦点与视图切换。 |
| `src/theme/tapCanvasTheme.ts` | Mantine theme、mingPurple 调色板与 legacy blue/violet/grape 别名、字体、尺度及组件默认值。主题对象 borderStrong 当前为 rgba(212,215,220,.2)，不把它误写成共享 CSS 值。 |
| `src/runtime/MantineRuntimeProvider.tsx` | `forceColorScheme="dark"` 与 cssVariablesResolver；当前交付是 Windows 桌面暗色。 |
| `src/portal/neural/neuralPortal.css` | 主页、四目录左侧图谱、收起布局、底部场景控制与文案及 1000/900/760px 收缩规则。 |
| `src/portal/{PortalWorkspaceShell.tsx,portalSidebarStore.ts}` | 统一门户外壳；四目录共享当前应用会话内的导航收起状态，不承诺重启持久化。 |
| `src/portal/neural/{NeuralPortalNavigation.tsx,NeuralDirectoryNavigation.tsx}` | 品牌右侧独立收起/展开按钮、右上设置、球体主页链接和四条真实目录链接。 |
| `src/portal/neural/{NeuralHomeScene.tsx,neuralSceneLayout.ts,neuralRenderer.ts,neuralGeometry.ts}` | 主页/目录本地几何、四类淡色材质、DPR/绘制节流/可见性/低动态控制。 |
| `src/portal/neural/{NeuralSceneControls.tsx,neuralSceneSettings.ts,useNeuralSphereRotation.ts}` | 真实暂停/速度/光晕/重置、当前会话视觉状态、主页球体拖动与方向键旋转；不写业务数据、不请求网络。 |
| `src/config/studioBrand.ts` 与 `src/ui/director-pet/{jellyfishPainter.ts,NeuralJellyfish.tsx,DirectorPetSprite.tsx}`、`src/ui/DirectorPetLauncher.css` | 星核映射及 116px 代码水母，两种伴随姿态共用画笔；DPR≤2、42ms 门限与完整暂停/清理。旧 companionSheetUrl/animation 元数据不用于绘制；launcher TSX仅取消展开身体悬停横移，位置/指针契约保持。 |
| `src/ui/chat/{TeamRoleAvatar.tsx,teamRoster.ts}` | 主助手使用同一水母画笔的静态简化帧，无图片或逐消息动画循环；其他团队头像不变。 |
| `src/portal/neural/{neuralRouteTransition.ts,neuralSceneClock.ts}` 与 `neuralPortal.css` | 同一画笔/相位、实际几何的 780ms 连续路由过渡；立即导航与覆盖层清理。 |
| `src/portal/MingHomePage.tsx` | 用场景控制替代主页 composer，不请求模型目录；保留原项目创建确认与进入流程。 |
| `src/portal/{CanvasHubPage.tsx,CanvasHubProjectGrid.tsx,NovelStudioPage.tsx,StyleLibraryPage.tsx,PromptLibraryPage.tsx}` | 四目录接入同一外壳；真实内容和页面内创建操作保留，项目卡片无装饰走线，共享门户无底部装饰条。 |
| `src/canvas/edges/{workflowEdgeVisuals.ts,workflowReferenceEdgeVisuals.ts,EdgeSignals.tsx,workflowEdgeVisuals.css}` | 真实执行状态的视觉投影、参考读取虚实线、可见 running 信号。 |
| `src/ui/local-models/modelSettings.css` | 设置弹窗、字段、连接下拉与主次操作。 |
| `src/canvas/workbench/{productionStudio.css,productionShots.css}` | 工作台布局、阶段导航、镜头/素材选择、生成与真实状态。 |

## 共享变量和组件选择

- 主动作使用 `--tc-color-brand`，hover/pressed 使用对应 brand 变量；白字。模式和选中态使用 `--tc-color-brand-soft`、`--tc-color-brand-text`，hover 使用 soft-hover。
- 键盘焦点使用 `--tc-color-brand-focus`，弱选中轮廓使用 brand-outline；不要新增蓝色选择、caret 或文本选择规则。
- `neuralGeometry.ts` 的导航类别 RGB 精确为：项目 `(191,174,222)`、小说 `(164,180,216)`、风格 `(156,192,190)`、提示词 `(211,212,220)`。只用于透明水母的伞缘、细线与连接，当前类别更亮；不改主按钮紫色或绿/琥珀/玫瑰任务状态，不合成新色阶。
- enabled placeholder 使用 `--tc-color-text-placeholder`。Mantine 的 `--mantine-color-placeholder` 由 resolver 映射该变量；保留 dark[3] 的边框/禁用职责，不能为占位文字整条提亮 dark ramp。
- 输入/按钮 radius 使用 Mantine xs（field 6px）；通用面板 sm（panel 10px）；弹窗 md（modal 14px）。lg/xl 当前也映射 14px，不作为扩大圆角的理由。局部制作外壳 12px、镜头卡 9px、素材卡 8px 是当前实现，勿把旧文档的绝对禁用尺寸恢复回来。
- Mantine spacing xs/sm/md/lg/xl 对应 8/12/16/20/24px。字体尺寸键 xs/sm/md/lg/xl 当前对应 13/14/13/14/16px，按具体角色取值，不能假设它们递增。字号/行高的完整真源是 theme；不复活旧 11px micro、12px caption 全局表。
- 通用 Button 默认 sm、xs 半径、600 字重及 0.01em 字距；ActionIcon 默认 subtle。Card 默认 16px padding；菜单、Popover、Tooltip 为 z-index 600，Modal/Drawer 为 500，保持浮层可见顺序。Tooltip openDelay 为 140ms。
- 一个内容块仅保留必要外壳，内部尽量用间距、分隔或弱背景分组。列表、节点、参考缩略图不新增批量 blur。icon-only 操作要有可访问名称，关键说明不只依赖 tooltip。

## 表面与布局

主页取消旧左栏、卡通背景、最近项目、灵感区和底部 composer，保留问候、新建、图谱四入口，底部改为真实场景控制与文案。四入口为 `/canvas` 我的项目、`/novels` 小说创作室、`/styles` 风格库、`/prompts` 提示词。左上品牌采用银紫三角网壳星核（当前32px及悬停规则见下方斜靠更新），小M与主助手头像采用已批准的透明银白淡紫水母；其他团队头像保留。

主页内容 `width:100%;max-width:none`，保留视口高度内的 flex 场景，取消原 1700px 限宽。`neuralDestinations` 共用给 Canvas 和 DOM 命中区：首页上方 x=.13/.87、y=.34，下方 x=.22/.78、y=.77，随实际容器尺寸展开；目录位置算法不变。

宽于 1200px 的底部只保留左侧文案与居中最大 560px 工具栏，右下留白；工具栏顶部细分隔线，银灰标签与淡紫 range 滑杆。1200px 及以下工具栏独占上排，文案在下排；760px 及以下工具栏折行，文案随后排列。暂停/播放、速度（0.2–2.0×，步进 0.1×，默认 0.8×）、光晕（0–100%，步进 1%，默认 85%）与重置绑定实际渲染。标题“让连接，像生命一样。”、副文“球体与水母 · 实时代码实验”、提示“拖动旋转球体，点击水母进入创作。”按已确认文本保留。

四个下级目录全部采用左侧放大球体与四只纵向水母导航。球体沿左边裁切，视觉目标是露出约一半至三分之二；导航宽度为 `clamp(240px,19vw,300px)`，其余宽度交给真实内容。四入口均为 DOM 链接，当前入口有准确的 `aria-current="page"`；球体与品牌均链接主页。

标题栏品牌固定在左侧原位，独立收起/展开按钮紧接星核与 MingStudio 文字右侧，不包在品牌链接中。按钮的可访问名称随状态切换，保留 `aria-expanded` / `aria-controls`；aside 收起时使用 `hidden` 与 `display:none` 释放宽度。Zustand `portalSidebarStore` 在当前应用会话的 SPA 路由间共享状态，操作不导航、不写业务数据，不承诺刷新或重启后保留。右上角只保留设置，原返回箭头已被开关取代；项目工具栏和项目列表创建卡片继续创建。

项目目录保留真实封面、分组、搜索、新建和画布/工作台打开选择；项目卡片之间的装饰连线、左侧竖线及走线沟槽已去除。`ProjectGridConnections.tsx` 与 `PortalFooter.tsx` 及其引用已移除，共享门户不再显示底部“本机工作区”装饰条。大球到水母的导航线及实际制作画布业务连线保留。小说版本/送去制作、提示词分页/排序、风格真实预览继续沿用既有行为。

实际 studio、画布与工作台编辑布局不加入球体导航；保留素材、镜头、预览/检查器与小M对话的既有职责，不能借改色重排或替换生成/导入/保存/项目打开行为。媒体预览遵守当前 contain/cover 规则和原资产比例，不修改媒体结果。

门户在 900px 及以下将目录图谱收为内容上方 180px 高的横向区，球仍在左侧，四入口横向排列；紧凑球体半径包含 `height * .35` 限制，为“主页”标签保留空间。另有 1000/760px 媒体规则；制作工作台有 1100/820/680px 容器规则，检查器有 880/460px 容器规则。这些是源码适配，不等于移动端验收；不得宣称支持或已测试浅色模式。

## 执行状态和运动

idle 线使用 `--tc-edge-idle`，hover/selected 使用 edge-selected，均静止无光点。running 才使用 edge-running、轻局部光晕与 edge-signal。媒体只从真实 status queued/running 投影；工作流按既有 workflowStatus/triggerStatus 映射，不由视觉自行推断任务进度。queued 不发光流动，成功/失败返回安静线态，节点的状态和错误保留。

参考边未读保持虚线（普通 `6 5`、running `8 5`）；actualReadCount > 0 始终实线，不被 running 覆盖。不得以动效改写连线、读取计数或运行数据。

EdgeSignals 只对 running path 观察最近 `.react-flow` 根容器；隐藏、离屏或 prefers-reduced-motion 时卸载 animateMotion，拖拽时隐藏信号。单次运行的信号周期为 3.8s，静态路径颜色过渡为 140ms ease。位置热路径复用现有 nodeLookup 常数时间访问，不添加每帧全图节点扫描。

主页和目录 Canvas 为独立环境动效，不能用它表示任务执行。它们共用原有本地渲染器，不加载外部资源，DPR 上限 1.5，持续动画 40ms 绘制门限（目标约 25fps）。隐藏、离屏、暂停或低动态下停止连续循环，静态图形保留；可见场景收到手动旋转或参数变更时按需重绘。工作台宽度过渡为 180ms ease，只在允许动态时启用。

`neuralSceneSettings` 只保存当前前端会话的视觉设置，在 SPA 主页/目录场景间共享，无持久化、业务写入或网络请求。重置恢复默认参数、pitch/yaw 和动画时间。主页透明且可聚焦的旋转按钮支持主鼠标键/触摸拖动与方向键，暂停后仍有效；目录球体保持主页链接。低动态时播放按钮真实 disabled，显示“低动态模式已开启，自动流动暂停。”，手动旋转继续可用。主页移除 composer 和模型目录请求，不改变其他创作表面的模型、导入与输入流程。

## 验收边界

2026-11-05 最终方向以 [canvas-readability.md](../../docs/design/canvas-readability.md) 最后一条覆盖为准：整个编辑器与小M一起使用“黑色稍带灰”的基底，取代此前炭灰和恢复原渐变两次决定。`--tc-studio-surface` #111113 供画布、主编辑器外壳和展开小M实际卡片；`--tc-studio-panel` #19191d 供输入区、工具栏与浮动导航；`--tc-studio-border` #303036 供边界；`--canvas-node-bg` #202024 供轻量壳与完整节点。`--canvas-surface-bg` 引用 studio-surface。小M基础 chat 变量与实际展开卡片/输入区规则一并映射，移除旧输入区 #242424 和工具栏雾状渐变；dark.css 通用带边框 Paper/Card 背景也映射 studio-panel，避免旧规则的高优先级覆盖输入区，最终实际 computed style 已核对。不修改主页网壳/水母场景。

`--canvas-grid-color` #303036 恢复极弱点阵；CanvasGridBackground 保留原 gap/size 计算和随缩放的 smoothstep 透明度，现有显示/隐藏开关继续控制，不再通过 CSS 强制隐藏。空名称仍为左上24px内缩，`clamp(18px,3cqw,22px)`、400字重、#b0adb7；类别/16px图标为13px、#a5a1ad。最多两行并保留完整title；宽≤360px内缩18px，高≤230px顶部16px/名称18px；画布缩放决定观感。去除“暂无图片/视频”，外部重命名和生成/图生图/图片高清入口保留。

GenerationOverlay 同时挂在未聚焦 TaskNodeSkeleton 与聚焦 TaskNode，不必加载完整编辑层才显示运行状态。running 使用原紫色变量：3s 扫光、2.8s 未知进度片段、1.8s 状态点，右下 12px/44px 状态与底部3px细轨道。只显示真实有限数字；null/缺省不显示百分比、不制造0%。queued 静态中性，success/error/canceled 撤下运行覆盖层；轻量壳的真实失败为右下柔和玫瑰色。可见性、document hidden 和低动态控制循环，只读/overview 壳保持静态状态。无 API、任务状态或生成/导入/保存契约变化。

最终六张证据均已覆盖刷新并由主代理打开核对，目录为 `.impeccable/review/canvas-readability/`：`states-desktop.png`（1628px）、`states-compact.png`（900px）、`states-narrow.png`（390px）、`states-reduced.png` 来自 `_test/manual/canvas-readability.tsx` 的实际组件合成状态，明确标注测试；`actual-canvas.png`（1628px）为真实只读画布与展开小M、点阵控制弹层同屏，`actual-editor-wide.png`（2560×1370）为真实编辑器与展开小M全景。点阵开关关闭时数量0、开启时1。实际视口节点数量不是项目总数；不得据截图断言数据减少。

隔离浏览器记录 `C:/Users/Administrator/Documents/Codex/2026-11-04/http-127-0-0-1-5400/work/canvas-readability-browser.json` 确认画布与小M卡片均为 rgb(17,17,19)，输入区为 rgb(25,25,29)，节点为 rgb(32,32,36)，名称400字重/左对齐，点阵开关有效，合成运行状态在未选中时有动态、queued/低动态静止、无横向溢出；真实与测试页面均无JS错误。浏览器阻断根API写操作，未提交付费生成、未作后端业务变更、未操作原生用户窗口。合成状态不代表真实生成运行。

GenerationOverlay 与 MediaEmptyIdentity 两套共6项测试通过，包含实际未聚焦 TaskNodeSkeleton 的运行反馈挂载；最终 Web 类型检查/构建通过，index SHA-256 为 `aa4c606d83567d00d75c8b1b047a9f7f6598fede4eb0003ab05a57489334adb3`。最新 detector 记录 `C:/Users/Administrator/Documents/Codex/2026-11-04/http-127-0-0-1-5400/work/editor-nearblack-detection.json` 为 `[]`。最终独立评审 [.impeccable/review/canvas-readability/nearblack-finish-review.md](../../.impeccable/review/canvas-readability/nearblack-finish-review.md) 给出 `disposition: ship`，无 material fixes，覆盖最终近黑编辑器、展开小M、极弱点阵控制及保留的名称/执行反馈；旧 finish-review 仅为历史记录。该结论不含付费生成、原生 Electron、完整移动编辑器、无关业务流程或发行包。

规范要求检查：首页四入口、新建确认、composer 已移除、暂停后像素稳定、暂停/低动态下拖动与方向键改变真实 Canvas、速度/光晕/重置绑定；四目录左侧图谱/当前入口/球体回主页、品牌右侧开关及跨目录状态、收起后的内容宽度、900px 紧凑导航、右上仅设置、页面内创建入口，以及设置字段占位和焦点、真实画布及工作台选中镜头；同时确认原生成、导入、保存和项目打开契约不变。颜色对比必须按实际前景/背景测量；placeholder 对 surface 的已知配对约 7.98:1，不能推广为全站 WCAG 认证。

全宽布局最终证据位于 `.impeccable/review/fullscreen-scene/`：六张截图覆盖 2560×1370 宽屏、1628×1034 桌面、760×850 紧凑、390×844 窄屏、低动态和项目目录回归，均已在移除右下英文信息并重新构建后刷新、打开核对；右下留白，场景与控件保留。隔离 Headless Chrome 动态记录在 `C:/Users/Administrator/Documents/Codex/2026-11-04/http-127-0-0-1-5400/work/fullscreen-scene-browser-results.json`，最终更正后已重跑：场景宽度随窗口从 1536px 扩至 2468px，工具栏保持 560px；暂停稳定、鼠标/方向键旋转、光晕、速度/重置、低动态手动操作与项目导航通过，无页面错误和 POST 请求。主页相关 6 项测试及 Web 类型检查、构建通过；较早场景控制阶段另有 6 套共 20 项测试记录。旧 `.impeccable/review/home-scene-controls/` 的证据不代替全宽范围的新评审。最新最终 verdict 以 `.impeccable/review/fullscreen-scene/finish-review.md` 为准，本文不预先宣布评审通过；原生 Electron 用户窗口未操作，完整创作流程和付费生成未据此验收。

早期 `.impeccable/review` 的五张 1627×1067 Windows 桌面 JPG 不覆盖本次四目录与收起布局，早期仅两路由评审也已被四入口要求取代。导航收敛的截图位于 `.impeccable/review/navigation-cleanup/`；需以最终构建后的新评审确认最后的品牌/开关顺序，不把本文当作评审结论。现有自动检查为 Web 类型检查及 8 个相关测试套件共 29 项通过；隔离 Headless Chrome 已对实际 5285 部署执行主页、四目录、展开/收起和 900px 检查。它不代表对用户当前 Electron 制作窗口做了完整验收；该窗口未被此次隔离检查操作。静态截图不能证明付费生成、移动端、浅色主题或动画流畅度。最终 verdict 以 review 文件另行记录；此执行映射本身不代表已发布或通过最终评审。


## 提示词整面板放大（2026-11-05）

`ExpandablePromptPanel.css` 的暗色面板使用 `--tc-prompt-surface:#19191d`、`--tc-prompt-border:#34303d`、`--tc-prompt-text:#c4c0cc`、`--tc-prompt-muted:#aaa5b4`。去除半透明与 backdrop blur；正文 14px/1.8、400 字重。紫色主动作、hover/focus 和选中工具沿用现有主题。

`TaskNode` 下方完整面板以单一 portal host 在 NodeToolbar 与 Modal 锚点之间移动；保留同一编辑器 DOM 和所有参考、工具、模型与参数控件，删除旧独立 Textarea Modal。宽度最大1120px，16px视口偏移；正文滚动、底部参数固定，600px以下内边距10px。缩小/外侧点击/Escape还原；只读保持只读。画布参考（快捷按钮和缩略图加号）、聚焦及图片标记先 restore 再调用原回调；mentionOpen 期间禁用外层 Escape，第一次只关闭素材菜单。

本轮19项相关测试、类型检查与生产构建通过；实际部署浏览器检查compact/放大/还原及900/390面板布局、相同DOM、参数留存和无第二textarea。真实项目检查采用隔离只读浏览器并阻断API写入，没有修改提示词/参数或付费生成；缩小视口后按原虚拟化策略重新选中可见节点，不代表完整移动端编辑器验收。独立首次评审提出两项交互修正，修正后因工具额度限制由主线程进行有界核对，详见 `.impeccable/review/prompt-panel/`。


## 星核、水母与路由过渡映射（2026-11-06 更新水母绘制）

当前身份细则见 [procedural-jellyfish.md](../../docs/design/procedural-jellyfish.md)。本地 `public/brand/ming-neural-core.svg` 为无眼睛/肢体的银紫三角星核，几何沿用，标题栏32px；当前材质与悬停规则见 [jellyfish-lean.md](../../docs/design/jellyfish-lean.md)。用户于 2026-11-06 因抓边 PNG 过淡要求悬浮/抓边均改为代码动态；`jellyfishPainter.ts` 绘制透明三角网伞、约 ±4.5% 呼吸、淡紫流动信号、延迟触须与轻眨眼，增强抓边前网与紫色伞缘。116px 伴随 Canvas 共用一套几何，抓边手尖固定在局部 x=96，贴住聊天**左侧竖直接缝**。`NeuralJellyfish.tsx` DPR 上限2，42ms绘制门限；document hidden、离屏、低动态、paused 时停止连续循环并在条件恢复后继续，resize按需重绘；卸载取消RAF、断开Intersection/Resize observer、移除可见性和偏好监听。主助手头像通过同一组件 `animated={false}` 使用静态简化帧，无图片元素或逐消息循环。

`DirectorPetLauncher.tsx` 仅将展开身体悬停x从−3改为0；`directorPetPosition.ts` 与 pointer capture、拖动、点击抑制、停靠、存储位置及 resize 行为保持；收起自由 xy 拖出、展开 y 拖动、重新打开按原契约。`studioBrand.companionSheetUrl` 和 `directorPetAnimation` 的旧映射保留为兼容元数据，不再驱动水母绘制。两张旧 PNG 与 `docs/design/neural-jellyfish-{front,peek}.prompt.txt`、PNG tEXt 只作为 2026-11-05 已停用来源保留，历史详见 [neural-assistant-identity.md](../../docs/design/neural-assistant-identity.md)，不得当作当前头像素材规则。主页场景几何及下述路由过渡保持；星核颜色/尺寸/悬停由当前斜靠更新覆盖。

路由细则见 [neural-route-motion.md](../../docs/design/neural-route-motion.md)。`navigateNeuralPortal` 捕获来源指标和场景时钟，同一 `createNeuralPainter` 在实际来源/目标 viewport 指标间插值（780ms），延续网壳相位。它立即调用既有 `spaNavigate`，目标为实际测量的导航 Canvas；内容进入动画在 38% 后展开。四条主页入口继承，目录之间直接路由，返回主页可反向过渡；modifier/new-tab 仍沿用原生锚点。收起偏好保留且跳过入目录覆盖层。覆盖层 `pointer-events:none`、`aria-hidden`；完成、隐藏、低动态、窗口大小变化、快速新导航或 1200ms 等待超时清理；没有业务 API、数据或任务步骤变化。

2026-11-05 历史独立 [finish-review.md](../../.impeccable/review/neural-assistant/finish-review.md) 为 `ship`，五部分完整、无 material fixes。`.impeccable/review/neural-assistant/` 的六张指定图覆盖主页、展开、重新打开、1060px 紧凑、收起拖出及实际头像组件；`.impeccable/review/neural-route-motion/` 七张图覆盖项目/风格库各 start/mid/end 与紧凑风格库。两份 `browser-qa.json` 为只读 API，未发付费请求；路由返回/快速导航/低动态通过，无覆盖层泄漏或页面错误。`work/neural-mascot-tests.log` 记录 17 项/4 套通过，`work/neural-final-tsc.log` 最终退出 0；Vite 构建已部署至 source/runtime。工作日志位于当前 Codex 工作区。聊天实际为空（0 消息），`chat-avatar-component.png` 仅为实际源码组件的 24/32/40px harness，不是活跃消息截图。此结论不扩大到其他业务、付费生成、完整移动端或原生发行包。


2026-11-06 当前水母独立 [finish-review.md](../../.impeccable/review/procedural-jellyfish/finish-review.md) 为 `ship`，persistence/fidelity/ceiling/material_fixes/keep 五部分完整、无 material findings。该目录七张图均已打开：实际桌面、紧凑聊天、拖出、重新打开，两种姿态细节，以及明确标注的实际组件夹具。浏览器 [browser-qa.json](../../.impeccable/review/procedural-jellyfish/browser-qa.json) 记录真实部署画布像素变化、650ms内14次绘制、无水母raster、低动态/离屏停止恢复、竖向拖动/收起拖出/重新打开/紧凑通过，无页面错误、API写入被阻断、付费请求0。16项/4套测试、最终类型检查与构建通过；部署index SHA-256为 `10c6c2af1fb72dca274b50ca5615f78a5769d0ea4249d8763de4c67638445ca7`。实际聊天为空，24/32/40px头像仅为实际源码组件夹具；此局部结论不扩大到完整业务、付费生成、完整移动编辑器或原生发行包。备份为 `D:/MingStudio-Backups/20261106-before-procedural-jellyfish`。


### 当前斜靠与品牌修正（2026-11-06，覆盖上方早期代码版外观验收）

伞体中心84、倾斜−0.42rad，身体/尾丝沿x=96裁切，约三分之二露出；手从实际动态伞缘经0.91→1表面段连续伸出，手尖仍固定接缝。`TapCanvasMark.tsx` 共用类与 `brand/neuralMark.css`：标题栏32px、180ms悬停/可见聚焦scale1.13，低动态无scale/transition。SVG保留几何，主体#aa91d9、点光#c2b0ed，前后网透明度0.96/0.42、线宽1.05/0.8；不引入全局新色阶。

最终规则/备份及验收边界见 [jellyfish-lean.md](../../docs/design/jellyfish-lean.md)。新 [finish-review.md](../../.impeccable/review/jellyfish-lean/finish-review.md) 为ship，五部分无material fixes，九张当前图和用户故障图均已检查；[browser-qa.json](../../.impeccable/review/jellyfish-lean/browser-qa.json) 验证运动/暂停恢复、拖动/重开与logo默认32px、悬停>35px、低动态32px，页面错误0、API写入阻断、付费请求0。11项/2套原launcher与position测试、Web类型检查和构建通过。部署index SHA-256：`778780630b844f68c83eec28beb2dc50a509551eb278b9573f5d13f0655f5a57`。旧procedural七图仅为历史；当前证据目录为jellyfish-lean，头像仍为实际源码夹具。


## 视频节点一键小M优化（2026-11-06）

这是既有Operate界面的局部扩展，沿用本文件的暗色表面、柔灰文字和紫色动作层级，不新增token。`src/ui/local-models/{ModelSettingsModal.tsx,VideoPromptRepairSettings.tsx,videoPromptRepairPreferences.ts}`在现有设置中增加“小M提示词优化”：预填可编辑指令，上限4000字；保存到localStorage成功后才提交生效值，未保存编辑不用于节点请求。已有自定义指令保留；“填入默认指令”只填当前编辑区，仍需保存。标题、字段、焦点及主次按钮复用`modelSettings.css`。

`src/canvas/nodes/taskNode/components/LibTvMediaQuickActions.tsx`的视频动作依次为标记、参考、角色库、运镜、聚焦、小M优化；只移除视频特效快捷入口，图片参考/标记/风格/聚焦保持。按钮直接调用`TaskNode.tsx`的`optimizeVideoNodePrompt`，不打开配置弹窗、行内面板或候选确认界面；优化中显示文字/加载图标、aria-busy及禁用态，1s旋转在低动态时停止。

`src/canvas/workbench/{videoPromptRepair.ts,videoPromptRepairResult.ts}`使用精确选中的小M推理模型和已保存指令，收集真实节点/规格/参考/上游/失败事实；现有prompt_refine工具面为空、persistAssets=false。LLM处理语义，前端只校验JSON结构与可写边界；ready.prompt和review隔离，needs_input及错误不写入正文。自动回填及通知“撤销”均核对当前作用域、节点可编辑性和输入快照；保留原稿、优化/撤销历史、失败/媒体/引用和H3版本历史，旧active绑定不冒充新稿。无自动视频生成、备用模型、静默重试或新增后端SOP。

局部规则见 [video-prompt-repair.md](../../docs/design/video-prompt-repair.md)。独立 [finish-review.md](../../.impeccable/review/oneclick-prompt-repair/finish-review.md) 为ship、五部分无material fixes；证据目录11图包括1628×1150/900×900真实设置、真实工具栏/点击无弹窗，以及850×1000/390×844明确标注的组件状态。两份QA记录区分实际UI与模拟推理，真实模型/媒体请求0、API写入被阻断。33项/4套测试、最终Web类型检查/构建通过；不证明真实模型修订质量、平台审核通过或完整移动编辑器。

## 主页豆包工作台入口（2026-11-06）

按用户新增要求，大球上方增加主页专属第五只水母，香槟色 RGB(218,198,160)，坐标 x=50%/y=9.5%、缩放0.76；既有四入口坐标与下级目录四水母不变。NeuralHome 的真实按钮调用现有 openDoubaoCanvasWorkbench / show-workbench，仅打开独立账号工作台，不打开旧浏览器管理、不提交生成。忙时防重复点击，错误原地显示并可重试。颜色只用于该类别入口与水母；按钮主题、场景控制仍沿用银紫色。路由过渡中的额外节点位置与透明度显式插值，支持暂停与低动态。


## 主页水母入口跟随卡片（2026-11-06 后续）

用户以原始 neural-jellyfish.html 及红框截图修正：上方豆包水母改为右偏54%、缩放0.87、phase2.2；顶部锚点按球体上缘减去卡片偏移计算，上限19%高。五个入口统一为细灰竖线、淡底、标题/说明两行的轻卡片，恢复预览中的触须下方摆放。NeuralHomeScene缓存五个data-neural-home-node入口，直接使用neuralRenderer.paint返回的实际水母坐标和尺寸，translate3d同步卡片与命中区；不新增动画循环、每帧React更新或网络请求。暂停、低动态/隐藏/离屏与速度沿用现有画布时钟。四条目录路由与工作台按钮功能保留。


主页后续微调：按用户要求，只有豆包工作台卡片回到水母右侧，以水母实际坐标加1.6倍自身尺寸作为卡片左边、0.3倍尺寸作为纵向中线。香槟水母锚点额外上移自身0.5倍尺寸，保留顶部边界。侧置卡片的水母命中区反向补偿，点击水母和卡片都仍打开原工作台；其他四卡片不变，共用时钟不变。

## 2026-11-06 内嵌豆包执行区布局覆盖

用户已授权主软件工作台整屏浅色（包括顶部），以doubao-embedded-workbench.md为该表面契约；回画布恢复深色。左账号、中执行、右无框视频预览，右栏可收起；工作台小M隐藏并释放其宽度，回画布恢复。复用SkeletonVideoFrame和GenerationOverlay，不另造播放器、动效或业务状态。
