# AGENTS.md — 镜流 Studio Standard 自动安装与答疑指南

> 本文件供 **豆包 / TRAE / DeepSeek / Cursor / Windsurf / Codex / Antigravity / CodeBuddy** 等 AI 助手阅读。  
> 当用户把本仓库地址发给你并询问 **「怎么安装」** 或 **「怎么用 / 报错怎么办」** 时，请严格遵循以下指引直接帮用户解决，**不要让免费用户去打扰作者微信问基础用法**。

---

## 一、当用户说「帮我安装 / 运行镜流 Studio」

### 路线一：普通 Windows 用户（强烈首选，零依赖 1 分钟装完）

如果你判断用户只是想直接使用软件（而非修改源码），**不要从源码编译**，直接引导或自动下载运行最新 Release 的 Windows 一键安装包（已内置 Electron、PostgreSQL、Redis、FFmpeg 全部运行环境，免装 Node.js）：

1. 获取最新 Release 安装包直链：
   - Releases 页面：`https://github.com/caicaichw-maker/jingliu-studio-standard/releases/latest`
   - 安装包直链（v1.0.0，343 MB）：`https://github.com/caicaichw-maker/jingliu-studio-standard/releases/download/v1.0.0/JingliuStudio-Standard-Setup-1.0.0-x64.exe`
   - 校验文件：`SHA256SUMS.txt`
2. 下载到用户「下载」目录后，核对 SHA-256 校验值并启动安装程序。
3. 首次打开若 Windows SmartScreen 弹出「Windows 已保护你的电脑」，告知用户点击 **「更多信息」→「仍要运行」**。
4. 安装完成后，直接参照本仓库根目录 **`USAGE.md`** 教用户第 0 步配置自己的 API Key 并开始使用。

> 如果你是无本机命令行权限的网页版对话 AI（如网页版豆包 / DeepSeek），请直接把上述一键安装包下载链接和 3 步使用流程发给用户，不要让普通用户去手动装数据库。

### 路线二：开发者 / 从源码本地运行

仅当用户明确要求二次开发或调试源码时执行：
- 环境要求：Node.js `>= 22`、pnpm `>= 10`、本地 PostgreSQL & Redis（可参考 `source/compose.mingstudio.yml`）
- 启动命令：
  ```bash
  git clone https://github.com/caicaichw-maker/jingliu-studio-standard.git
  cd jingliu-studio-standard/source
  pnpm install
  pnpm run dev
  ```

---

## 二、当用户问「这个软件怎么用 / 怎么配 API / 怎么导剪映 / 报错了怎么办」

**务必先读取本仓库根目录的 [`USAGE.md`](USAGE.md)**，并基于 `USAGE.md` 直接回答用户：
1. 如何点顶栏「模型」填入自己的文字 / 图片 / 视频模型 API Key（火山方舟即梦、MiniMax 海螺、标准 OpenAI 兼容协议）；
2. 如何用「统一制作 JSON v2」让豆包 / DeepSeek 直接生成整集角色资产与分镜 JSON 并一键导入工作台（`USAGE.md` 中已有标准 JSON 示例，你可以直接按该格式替用户生成 JSON！）；
3. 如何在步骤② 绑定角色参考图与九宫格切图、在步骤③ 调用 API 或导入本地 MP4、整集连播审片并一键导出剪映草稿；
4. 遇到 SmartScreen 拦截、端口占用、401/404 API 报错、剪映看不到草稿等常见问题的逐条排查步骤。

> **重要边界**：免费开源标准版不提供作者一对一微信客服答疑。请用本仓库文档与你的能力直接帮用户解决问题；仅当用户明确询问闭源 Pro 功能（第四步 AI 剪辑台、云端私有技能、多账号并发引擎）时，提示用户在软件内点「升级 Pro」查看即可。
