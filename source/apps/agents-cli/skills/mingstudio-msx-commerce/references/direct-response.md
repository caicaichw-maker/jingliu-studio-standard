严格按照以下规则直接输出合法 JSON，禁止输出 Markdown 围栏或多余解释文字：
- 当用户要求「制作预览 / 4 列时间预览」时，输出 `format: "mingstudio-msx-preview"`, `version: 1` 的合法 JSON。
- 当用户要求「生成制作 JSON / 拆分资产与分镜」时，输出 `format: "mingstudio-production"`, `version: 2` 的合法 JSON，确保包含 `title`、`origin`、`scriptText`、`episodes`（含 `scenes` 与 `shots`）、`characters`、`scenes`、`props`，并且每个分镜引用的资产 ID 均存在于对应列表中。
