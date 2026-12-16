# SmartQ Skill 测试用例与浏览器测试套件

本仓库包含 SmartQ 技能的完整测试资产：

- **105 条测试用例文档**（`TC-SMARTQ-001` ~ `TC-SMARTQ-105`），覆盖凭据检查、模型解析、document + wiki 知识库创建、知识上传与 `parse_status` 轮询、导入 URL、写入 / 编辑 Markdown、单库混合搜索、跨库语义搜索、删除知识条目、共享知识库权限门禁、`image_info` 处理、错误处理与技能适用边界；
- **浏览器测试套件**：用纯 HTML + 原生 JavaScript 重新实现的 119 条可执行测试（unit 70 / api 39 / manual 10），**无构建步骤、无外部依赖、无 CDN**，双击 `index.html` 即可运行。

## 目录结构

```
.
├── README.md                          # 本文件（项目说明）
├── .gitignore
├── docs/
│   ├── smartq_test_cases.md           # 105 条 TC-SMARTQ 测试用例文档（Markdown）
│   └── smartq_test_cases.csv          # 同一用例集的 CSV（UTF-8-SIG，8 列）
└── smartq-browser-tests/              # 浏览器测试套件（可直接打开）
    ├── index.html                     # 浏览器测试运行器（全中文界面）
    ├── js/
    │   ├── rules.js                   # 与网络无关的纯规则函数（凭据检查、模型解析、请求体构造、共享库门禁、image_info 等）
    │   ├── smartq-client.js           # SmartQ API 客户端（fetch 封装、requireSuccess、parse_status 轮询、错误解析）
    │   ├── tests-unit.js              # 离线规则测试（70 条，无需凭据即可执行）
    │   ├── tests-api.js               # 在线 API 契约测试（39 条，缺配置自动 skip）
    │   ├── tests-manual.js            # 人工（manual）用例与检查清单（10 条）
    │   ├── runner.js                  # 迷你测试运行器（注册、筛选、执行、统计、导出）
    │   └── app.js                     # index.html 的界面控制逻辑
    ├── tools/
    │   ├── cors-proxy.mjs             # 零依赖 Node 静态服务器 + 反向代理（可选，解决浏览器跨域）
    │   └── smoke.mjs                  # 可选：Node 下离线冒烟验证（跑 70 条 unit 测试，不联网）
    ├── mapping.md                     # 105 条 TC-SMARTQ-NNN → JS 测试的完整映射表
    └── README.md                      # 浏览器测试套件的详细使用说明
```

## 如何打开浏览器测试

### 方式 A：直接双击

直接双击 `smartq-browser-tests/index.html`（或用浏览器打开 `file:///<路径>/smartq-browser-tests/index.html`）。

- 所有 JS 用普通 `<script>` 标签加载，`file://` 下无模块跨域问题；
- 离线规则测试（70 条）无需任何配置即可点「只运行离线规则测试」运行。

### 方式 B：本地静态服务器（推荐给 API 测试）

```bash
cd smartq-browser-tests
node tools/cors-proxy.mjs            # 默认 http://127.0.0.1:8787/index.html
node tools/cors-proxy.mjs --port 9000

# 或者任意静态服务器
python3 -m http.server 8080          # http://127.0.0.1:8080/index.html
```

### 可选：Node 下离线冒烟

```bash
cd smartq-browser-tests
node tools/smoke.mjs                 # 不联网，跑 70 条 unit 测试
```

## 如何配置 SMARTQ_BASE_URL / SMARTQ_API_KEY

在页面顶部「① 配置区」填写：

| 配置项 | 说明 |
|---|---|
| `SMARTQ_BASE_URL` | API 根地址（含 `/api/v1`），如 `https://your-smartq-host/api/v1` |
| `SMARTQ_API_KEY` | 密码输入框（`type=password`）；**仅保存到 sessionStorage**，关闭标签页即清除，不写 localStorage |

其余夹具（`kb_id` / `kb_name`、`shared_kb_id` / `shared_kb_name` / `org_name`、`viewer_kb_id` / `viewer_kb_name`、`faq_kb_id`、`knowledge_id` / `manual_knowledge_id`、`query_text` / `query`、`url`、`pollMaxAttempts` / `pollIntervalMs`、`matchCount`、`runId` 等）见 `smartq-browser-tests/README.md`。

**CORS**：浏览器直连 SmartQ API 若被拦截（`Failed to fetch`），二选一：

1. 让 SmartQ 服务端为测试来源返回 CORS 头；或
2. 用套件自带的反向代理（本地测试）：

```bash
node tools/cors-proxy.mjs --port 8787
```

然后把 `SMARTQ_BASE_URL` 设为：

```
http://127.0.0.1:8787/__proxy?url=<URL 编码后的 SmartQ 基础地址>
```

## 测试的三种方式（unit / api / manual）

| mode | 数量 | 说明 |
|---|---|---|
| unit | 70 | 走 `js/rules.js` 纯函数断言，离线执行，不联网（也用假 fetch 离线验证客户端封装与轮询） |
| api | 39 | 走真实 SmartQ API；缺凭据、缺夹具、未开写开关、未确认删除时自动 skip 并给出原因 |
| manual | 10 | 触发话术 / 智能体行为 / 人工确认，页面提供人工检查清单与「标记通过 / 标记不通过」按钮 |

注册测试共 **119 条**。同一条 TC 可能拆成多条 JS 测试（后缀 `-U` / `-B` / `-API`），例如 `TC-SMARTQ-054-U` + `TC-SMARTQ-054`。
**105 条 TC-SMARTQ-NNN → JS 测试的完整映射见 [`smartq-browser-tests/mapping.md`](smartq-browser-tests/mapping.md)**：
105 个 base 编号全部有去向；按 TC 主实现方式：unit 56、api 28、api+unit 11、manual 10；只有 manual 的 10 条为 001、002、003、004、046、070、072、084、085、105。

## 原始用例文档与 CSV

- `docs/smartq_test_cases.md` — 完整测试用例文档（含概述、环境与占位符说明、逐条用例步骤与预期结果）。
- `docs/smartq_test_cases.csv` — 同一用例集的结构化数据，UTF-8-SIG，列：`用例编号,用例名称,类别,优先级,前置条件,测试步骤,预期结果,判定标准`。
- 统计：105 条；优先级 P0 47 / P1 51 / P2 7；类别 功能 35 / 异常 26 / 边界 24 / 权限 13 / 触发 7。

## 安全提示

- **不要把任何真实密钥提交进仓库**：`SMARTQ_API_KEY`、`invalid_api_key`、`sourceTenantApiKey`、GitHub token 等一律在运行时输入，不要写进文件。
- 浏览器套件里 API Key 只保存在 `sessionStorage`，不写 `localStorage`。
- 写操作用例默认关闭：需开启「允许写操作」才会创建知识库 / 上传 / 写入 Markdown / 编辑；删除还需要「允许删除」+ 页面确认（`TC-SMARTQ-069` 仅在 `confirmDelete=true` 时才真正 `DELETE`）。
- 每次运行带 `runId`，新建资源名带 `TC-<runId>-` 前缀，便于识别与清理。
- 注意：`DELETE /knowledge/:id` 是真实删除；`POST /knowledge-bases` 创建的知识库没有删除 API，需在 SmartQ 控制台 / 租户管理侧清理。
- 本仓库的测试用例与浏览器套件**生成阶段不调用任何真实 SmartQ API**，不创建 / 修改任何 SmartQ 资源。
- 请只使用专用测试租户与测试夹具，清理只删除本次运行创建的对象。
