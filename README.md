# 镜流 Studio Standard

免费的本地 AI 短剧 / 漫剧与短视频分镜工作台。使用标准版不需要账号、不绑机器码；所有工程、素材与模型 API 密钥均保存在本机。支持通过自带模型 API 密钥或外部 AI 生成的统一制作 JSON v2 完成从剧本、角色资产到分镜视频制作，并一键导出剪映草稿。Pro 功能不包含在本仓库。

## 下载安装

| 系统 | 安装包 |
| --- | --- |
| **Windows 10 / 11（64 位）** | **[下载 EXE（343 MB）](https://github.com/caicaichw-maker/jingliu-studio-standard/releases/download/v1.0.0/JingliuStudio-Standard-Setup-1.0.0-x64.exe)** |

下载后直接安装，不用自己编译、不用额外装 Node.js 或数据库。其他版本和校验值见 [Releases](https://github.com/caicaichw-maker/jingliu-studio-standard/releases)。

安装包暂未做 Windows 代码签名，首次打开时如出现「Windows 已保护你的电脑」，点「更多信息」，再点「仍要运行」即可。

**Windows** 安装包已带齐全部运行工具，装好后在顶栏点「模型」填入自己的模型 API 密钥就能用。

### 使用说明与 AI 助手自助答疑（豆包 / TRAE / DeepSeek / Cursor / Codex）

- **完整操作说明书 & 常见报错排查**：请先阅读 **[USAGE.md（保姆级使用说明书）](USAGE.md)**（含 API Key 配置、统一制作 JSON v2 模板、角色资产锁脸、剪映草稿导出与常见报错自救）。
- **让 AI 助手帮你安装或教你使用**：直接复制本仓库地址发给 **豆包 / DeepSeek / TRAE / Cursor / Codex**，说一句：

> 请阅读这个项目的 `AGENTS.md` 和 `USAGE.md`，帮我安装或一步步教我使用镜流 Studio Standard：`https://github.com/caicaichw-maker/jingliu-studio-standard`

> **开源支持边界**：本仓库为免费开源标准版，不提供作者一对一私聊答疑；使用问题请优先查看 [USAGE.md](USAGE.md)、复制仓库地址向豆包/DeepSeek 提问，或在 [Issues](https://github.com/caicaichw-maker/jingliu-studio-standard/issues) 交流。

## 1.0.0 更新

剧本工作台
- 多集项目管理与剧本草稿自动持久化。
- 完整保留「统一制作 JSON v2」导入与组装器：可用任意外部大模型生成标准 JSON 后直接导入工作台，自动拆分为角色/场景/道具资产与分镜表。

资产与角色一致性
- 角色、场景、道具三类资产卡，支持多种画面比例、参考图绑定、裁剪镜像、九宫格切图与跨集复用。
- 支持接入用户自己的图像生成 API 生成与替换资产图。

分镜制作与剪映导出
- 分镜总览与视频制作双视图，支持镜头排序、提示词放大编辑与整集连播审片。
- 内置标准视频 API 接入（火山方舟 / MiniMax / 标准 OpenAI 兼容协议），同时支持直接导入本地生成的 MP4 片段。
- 已完成分镜支持一键导出剪映草稿，直接进入剪映继续精剪与发布。

升级到 Pro
- 点击工作台右上角「升级 Pro」或步骤条「④ AI 剪辑 · Pro」，可直接查看 Pro 版的功能说明、价格与获取方式，无需先在标准版注册登录；标准版照常免费使用。
- 标准版与 Pro 共用同一本机工程目录，已有项目、资产与分镜无需迁移。

## 标准版与 Pro 边界

| 模块 | 镜流 Studio Standard（本仓库开源） | 镜流 Studio Pro（闭源商业版） |
| --- | --- | --- |
| 账号与授权 | 免登录、免机器码、遵循 AGPL-3.0 免费使用 | 独立安装包，与标准版共用本机工程目录 |
| ① 剧本 | 多集管理 + 制作 JSON v2 导入组装 | + 云端私有创作技能库（热更新） |
| ② 资产 | 资产卡、参考图、裁剪/九宫格、单张 API 生图 | + 批量并发生成队列与自动恢复 |
| ③ 分镜制作 | 分镜总览、标准视频 API、本地导入、连播审片、导出剪映草稿 | + 多账号并发批量生视频引擎与高级镜头体检 |
| ④ AI 剪辑 | 不含源码（可在软件内查看说明） | 完整第四步 AI 剪辑台（离线语音校对、自动避让、重复动作检测、四轨剪映草稿） |

## 从源码运行

环境要求：
- Node.js `>= 22`
- pnpm `>= 10`

启动本地开发：

```sh
cd source
pnpm install
pnpm run dev
```

构建生产前端：

```sh
cd source
pnpm run build:web
```

## 开源协议与声明

- 源代码遵循 [GNU AGPL v3.0](LICENSE) 开源。
- 上游开源基础组件版权声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 名称与视觉商标保留说明见 [TRADEMARK.md](TRADEMARK.md)。
