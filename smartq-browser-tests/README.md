# SmartQ 技能浏览器测试套件

把上一轮的 105 条 SmartQ 测试用例（`TC-SMARTQ-001` ~ `TC-SMARTQ-105`）用**可直接在网页执行的语言**重新实现的浏览器测试套件：
纯 HTML + 原生 JavaScript，**无构建步骤、无外部依赖、无 CDN**，双击 `index.html` 即可运行。

## 目录结构

```
smartq-browser-tests/
├── index.html              # 浏览器测试运行器（全中文界面）
├── js/
│   ├── rules.js            # 与网络无关的纯规则函数（凭据检查、模型解析、请求体构造、共享库门禁、image_info 等）
│   ├── smartq-client.js    # SmartQ API 客户端（fetch 封装、requireSuccess、parse_status 轮询、错误解析）
│   ├── tests-unit.js       # 离线规则测试（无需凭据即可执行）
│   ├── tests-api.js        # 在线 API 契约测试（需要凭据与夹具；缺配置自动 skip）
│   ├── tests-manual.js     # 人工（manual）用例与检查清单
│   ├── runner.js           # 迷你测试运行器（注册、筛选、执行、统计、导出）
│   └── app.js              # index.html 的界面控制逻辑
├── tools/
│   ├── cors-proxy.mjs      # 零依赖 Node 静态服务器 + 反向代理（可选，解决浏览器跨域）
│   └── smoke.mjs           # 可选：Node 下离线冒烟验证（跑 70 条 unit 测试，不联网）
├── mapping.md              # 105 条 TC-SMARTQ-NNN → JS 测试的完整映射表
└── README.md               # 本文件
```

## 如何打开

### 方式 A：直接双击

直接双击 `index.html`（或用浏览器打开 `file:///<路径>/smartq-browser-tests/index.html`）。

- 所有 JS 用普通 `<script>` 标签加载，`file://` 下无模块跨域问题，可以正常运行；
- 离线规则测试（70 条）无需任何配置即可点「只运行离线规则测试」运行。

### 方式 B：本地静态服务器（推荐给 API 测试）

```bash
# 方式 1：用套件自带的零依赖服务器（同时提供 CORS 代理）
node tools/cors-proxy.mjs            # 默认 http://127.0.0.1:8787/index.html
node tools/cors-proxy.mjs --port 9000

# 方式 2：任意静态服务器也可以
python3 -m http.server 8080          # http://127.0.0.1:8080/index.html
npx serve .                          # 若已安装
```

## 配置说明（页面顶部的「① 配置区」）

| 配置项 | 对应占位符 | 说明 |
|---|---|---|
| SMARTQ_BASE_URL | `{{SMARTQ_BASE_URL}}` | API 根地址（含 `/api/v1`），如 `https://your-smartq-host/api/v1` |
| SMARTQ_API_KEY | `{{SMARTQ_API_KEY}}` | 密码输入框（`type=password`）；仅保存到 **sessionStorage**，关闭标签页即清除，**不写 localStorage** |
| kb_id / kb_name | `{{kb_id}}` / `{{kb_name}}` | 自有 document + wiki 知识库夹具 |
| shared_kb_id / shared_kb_name / org_name | `{{shared_kb_id}}` / `{{shared_kb_name}}` / `{{org_name}}` | 共享给当前租户且 permission=editor 的知识库夹具 |
| viewer_kb_id / viewer_kb_name | `{{viewer_kb_id}}` / `{{viewer_kb_name}}` | 共享且 permission=viewer 的只读夹具 |
| faq_kb_id | `{{faq_kb_id}}` | type=faq 的题库（负向用例） |
| knowledge_id / manual_knowledge_id | `{{knowledge_id}}` / `{{manual_knowledge_id}}` | 已上传 / Markdown 知识条目夹具 |
| query_text / query | `{{query_text}}` / `{{query}}` | 单库混合搜索词 / 跨库语义搜索词 |
| url | `{{url}}` | 可访问的测试网页 URL（导入 URL 用例） |
| invalid_api_key / sourceTenantApiKey | `{{invalid_api_key}}` / — | 可选：401 用例用无效 Key、来源租户 Key |
| pollMaxAttempts / pollIntervalMs | `{{poll_max_attempts}}` / `{{poll_interval_seconds}}` | parse_status 轮询参数（默认 60 次 / 5000ms） |
| matchCount | — | hybrid-search 的 match_count（默认 5） |
| runId | `{{run_id}}` | 运行标识，自动生成；用于命名隔离（`TC-<runId>-...`） |

两个安全开关（默认都关闭）：

- **允许写操作**：开启后才会执行创建知识库 / 上传 / 写入 Markdown / 编辑等写操作；
- **允许删除**：删除类用例需要此开关 + 页面确认后才执行 `DELETE`。

非敏感配置用「记住配置」写入 `localStorage`；`SMARTQ_API_KEY`、`invalid_api_key`、`sourceTenantApiKey` 只写 `sessionStorage`。
点「清除已记住配置」可清空。

## 如何运行

页面「② 运行控制」提供：

- **运行全部测试**：unit（离线规则）+ api（在线契约）+ manual（待人工确认）；共 119 条注册用例
- **只运行离线规则测试（无需凭据）**：70 条 unit 用例，不发任何网络请求
- **运行在线 API 测试**：39 条 api 契约用例；缺凭据/夹具的用例会自动 **skip** 并说明原因
- **停止**：当前用例结束后停止
- **清空结果**：只清本地结果，不删除 SmartQ 资源
- **导出 JSON 报告 / 导出 Markdown 报告**：浏览器下载 `smartq-browser-test-report.json` / `.md`

筛选：类别（功能/异常/边界/权限/触发）、优先级（P0/P1/P2）、方式（unit/api/manual）、状态（通过/失败/跳过/错误/待人工确认/未运行）、关键字（编号或名称）。

### 人工检查清单

「④ 人工检查清单」列出 10 条 **manual** 用例（触发话术 / 智能体行为 / 人工确认类），每条带逐项 checklist 和「标记通过 / 标记不通过」按钮；
标记结果记在 `localStorage`，并计入统计与导出报告。

## CORS 说明（重要）

浏览器端 `fetch` 直接请求 SmartQ API 时，若 SmartQ 服务端没有返回 `Access-Control-Allow-Origin` 等 CORS 头，
浏览器会拦截响应（报 `Failed to fetch`，页面会显示“网络请求失败（无法连接 SmartQ 服务或浏览器 CORS 拦截）…”）。

处理方式二选一：

1. **让 SmartQ 服务端为测试来源返回 CORS 头**（生产环境推荐做法）；
2. **用自带的反向代理**（本地测试）：
   ```bash
   node tools/cors-proxy.mjs --port 8787
   ```
   然后在页面配置区把 `SMARTQ_BASE_URL` 设为：
   ```
   http://127.0.0.1:8787/__proxy?url=<URL 编码后的 SmartQ 基础地址>
   ```
   例如 `http://127.0.0.1:8787/__proxy?url=https%3A%2F%2Fyour-smartq-host%2Fapi%2Fv1`。
   代理会原样转发 `X-API-Key` / `X-Request-ID` / `Content-Type` 并添加 CORS 头。
   （代理只监听 `127.0.0.1`，不记录凭据；请只用于本地测试。）

> 注意：文件上传使用 `multipart/form-data` 时，代理路径同样适用（会保留请求体与 `content-type` boundary）。

## 断言与失败原因

每条用例执行后记录：状态、耗时（ms）、说明；失败时给出「期望 vs 实际」，例如：

- `断言失败；期望 "completed"；实际 "failed"`
- `[PARSE_TIMEOUT] 等待知识解析超时：已轮询 3 次（每次间隔 1 ms）…`
- `HTTP 404 / code NOT_FOUND / …`

## 可重复执行

- 只读用例（列表 / 详情 / 搜索 / 模型解析等）随时可跑；
- 写操作用例由「允许写操作」开关控制，默认关闭 → 未开启时自动 skip；
- 删除前必须：`允许写操作` + `允许删除` 开关 + 用户明确确认（TC-SMARTQ-069 只有在 `confirmDelete=true` 时才真正 DELETE）；
- 每次运行带 `runId`，新建的资源名带 `TC-<runId>-` 前缀便于识别与清理；
- 新建知识库 ID / knowledge_id 会自动回填到配置区（如为空）并写日志；
- 注意：`DELETE /knowledge/:id` 是真实删除；`POST /knowledge-bases` 创建的知识库在技能文档中没有删除 API，需在 SmartQ 控制台/租户管理侧清理。

## 用例的三种方式（unit / api / manual）

| mode | 数量 | 说明 |
|---|---|---|
| unit | 70 | 走 `js/rules.js` 纯函数断言，离线执行，不联网（也用假 fetch 离线验证客户端封装与轮询） |
| api | 39 | 走真实 SmartQ API；缺凭据、缺夹具、未开写开关、未确认删除时自动 skip 并给出原因 |
| manual | 10 | 触发话术 / 智能体行为 / 人工确认，页面提供人工检查清单与标记按钮 |

同一条 TC 可能有多个实现（用 `-U` / `-B` / `-API` 后缀区分），如 `TC-SMARTQ-054-U`（规则）+ `TC-SMARTQ-054`（API）。
完整映射见 `mapping.md`。

## 生成约束

- 本套件生成阶段**不调用任何真实 SmartQ API**，不创建/修改任何 SmartQ 资源；
- 文档与界面全部中文；
- 凭据不写死，全部在页面配置区输入。

## 文件校验（生成时执行）

```bash
node --check js/rules.js && node --check js/smartq-client.js && node --check js/runner.js \
  && node --check js/tests-unit.js && node --check js/tests-api.js && node --check js/tests-manual.js \
  && node --check js/app.js && node --check tools/cors-proxy.mjs

# 可选：Node 下离线冒烟验证（不联网，不需要 DOM）
node tools/smoke.mjs
```
