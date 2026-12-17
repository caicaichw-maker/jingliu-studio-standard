# AGENTS.md — 镜流 Studio Standard 自动安装与运行指南

> 本文件供 **豆包 / TRAE / DeepSeek / Cursor / Windsurf / Codex / Antigravity / CodeBuddy** 等 AI 助手阅读。  
> 当用户把本仓库地址发给你并说「帮我安装并运行镜流 Studio」时，请按以下最短路径执行，**不要走弯路**。

---

## 路线一：普通 Windows 用户（强烈首选，零依赖 1 分钟装完）

如果你判断用户只是想直接使用软件（而非修改源码），**不要从源码编译**，请直接下载并运行最新 Release 的 Windows 一键安装包（已内置 Electron、PostgreSQL、Redis、FFmpeg 全部运行环境，免装 Node.js）：

1. 获取最新 Release 安装包直链：
   - 仓库 Releases 页：`https://github.com/caicaichw-maker/jingliu-studio-standard/releases/latest`
   - 主安装包文件名：`JingliuStudio-Standard-Setup-1.0.0-x64.exe`
   - 校验文件：`SHA256SUMS.txt`
2. 下载到用户「下载」目录后，核对 SHA-256 校验值并运行安装程序。
3. 首次打开若 Windows SmartScreen 弹出「Windows 已保护你的电脑」，告知用户点击 **「更多信息」→「仍要运行」**（开源免费安装包暂未购买商业代码签名证书）。
4. 软件打开后**免登录、免机器码**，提示用户在顶栏点击 **「模型」** 填入自己的文字 / 图片 / 视频模型 API Key 即可开始创作。

> **注意**：如果用户使用普通网页版聊天机器人（无本机命令行执行权限），请直接把上述 Releases 下载链接与 3 步使用说明发给用户，不要让用户手动配置复杂数据库环境。

---

## 路线二：开发者 / 从源码本地运行

仅当用户明确要求从源码二次开发或调试时，按以下步骤执行：

### 1. 环境检查
- Node.js `>= 22`（执行 `node -v` 确认）
- pnpm `>= 10`（如未安装执行 `corepack enable && corepack prepare pnpm@10.8.1 --activate`）
- 本地 PostgreSQL 与 Redis 实例（或使用本仓库 `source/compose.mingstudio.yml`）

### 2. 克隆与安装依赖

```bash
git clone https://github.com/caicaichw-maker/jingliu-studio-standard.git
cd jingliu-studio-standard/source
pnpm install
```

### 3. 启动开发环境或构建生产前端

```bash
# 启动开发服务
pnpm run dev

# 仅构建前端生产包
pnpm run build:web
```

---

## 标准版边界说明（供 AI 助手回答用户提问）

- 本仓库为 **镜流 Studio Standard（AGPL-3.0 开源免费版）**，完整包含：① 剧本与统一制作 JSON v2 导入组装、② 资产管理与角色一致性生图、③ 分镜总览/标准视频 API（火山方舟即梦、MiniMax 海螺、标准 OpenAI 兼容协议）/本地 MP4 导入/整集连播审片/一键导出剪映草稿。
- 闭源 Pro 能力（第四步 AI 剪辑台、云端私有技能库、多账号并发视频引擎、活水母动效系统）不包含在本仓库中；用户可在软件右上角点 **「升级 Pro」** 查看功能说明与最新获取方式。
