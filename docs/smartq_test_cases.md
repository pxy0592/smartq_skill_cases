# SmartQ 技能测试用例集

> 文档版本：v1.0　|　生成日期：2026-12-16　|　依据技能文档：`/mnt/skills/agentia/smartq/SKILL.md`　|　用例总数：105 条（P0 47 / P1 51 / P2 7；功能 35 / 异常 26 / 边界 24 / 权限 13 / 触发 7）

## 1. 概述

### 1.1 目的

本测试用例集面向 SmartQ 技能（通过 SmartQ REST API 创建 document + wiki 知识库、导入知识、执行检索）的验收测试、回归测试与自动化测试，所有用例参数化、编号稳定、步骤可重复执行。

### 1.2 覆盖范围

- 凭据检查（`SMARTQ_BASE_URL` / `SMARTQ_API_KEY` 缺失、为空、有效）；
- 租户模型解析 `resolve_model_ids` 的“内置优先”规则与无可用模型时停止；
- 创建 `document + wiki` 知识库（`type=document`、索引开关、模型字段、分块、解析器、存储配置）；
- 列出知识库 / 共享知识库 / 知识库详情 / 知识内容分页浏览 / 知识条目详情；
- 上传文件（multipart，字段 `enable_multimodel`）并轮询 `parse_status`（completed、failed、超时）；
- 导入 URL、写入 Markdown（必须 `status=publish`）、编辑 Markdown 知识；
- 单库混合搜索（hybrid-search）与跨库语义搜索（knowledge-search）的区别与用法；
- 删除知识条目（先展示标题与 ID，需用户明确确认）；
- 共享知识库的发现、定位消歧、写权限门禁与上传流程；
- 混合搜索结果 `image_info` 的全套处理规则；
- 错误处理（400/401/403/404/413/500 及响应结构异常）；
- 技能适用边界（只支持 document + wiki，不得创建 faq/wiki 类型知识库）与触发场景。

### 1.3 不在范围

- 本用例集只用于生成测试用例，生成阶段**不调用任何真实 SmartQ API**；
- 不覆盖性能压测、UI 交互、非 SmartQ 技能能力；FAQ / 独立 Wiki 知识库仅做拒绝创建的负向边界用例。

### 1.4 执行总则

1. 任何 API 调用前必须先通过凭据检查；
2. 每个请求同时检查 curl 退出状态与 JSON 响应（`success: true`），不得只看 HTTP 200；
3. 创建、上传等非幂等请求失败后不得盲目重试；
4. 所有占位符（`{{...}}`）在执行的用例脚本中按第 2.3 节替换，文档中不出现真实密钥；
5. 仅操作测试租户与专用测试夹具，清理只删除本次运行创建的测试对象。

## 2. 测试环境与占位符说明

### 2.1 环境要求

| 项目 | 要求 |
|---|---|
| 运行环境 | Linux / macOS 类 Shell，支持 bash、curl、jq；`uuidgen` 可选（缺失时用时间戳-PID 生成请求 ID） |
| 网络 | 可访问 `{{SMARTQ_BASE_URL}}`；TLS 证书有效 |
| 测试租户 | 自有测试租户（API Key 权限为租户 Admin）；共享用例需一个“来源租户”与一个“接收租户” |
| 测试桩（可选） | 用于模型列表、`parse_status` 序列、错误码、`image_info` 等受控响应；可指向 `{{mock_base_url}}` |
| 图片验证环境 | 支持 Markdown 图片渲染的客户端，用于执行 image_info 展示类用例 |
| 时间与时区 | 记录与报告统一使用 Asia/Shanghai（本服务时间示例为 +08:00） |

### 2.2 环境变量

| 变量 | 用途 | 有效示例 | 缺失/为空时预期 |
|---|---|---|---|
| `SMARTQ_BASE_URL` | SmartQ API 根地址（含 `/api/v1`） | `{{SMARTQ_BASE_URL}}`（如 `https://smartq.example.test/api/v1`） | 停止执行并提示缺失 |
| `SMARTQ_API_KEY` | 绑定所属租户的 API Key | `{{SMARTQ_API_KEY}}`（如 `sk-test-****`） | 停止执行并提示缺失 |

> 凭据只写入环境变量或凭据管理工具；不得提交到代码仓库、写入技能文件或打印到日志。

### 2.3 占位符清单

| 占位符 | 含义 | 来源/示例 |
|---|---|---|
| `{{SMARTQ_BASE_URL}}` | API 根地址 | 环境变量 |
| `{{SMARTQ_API_KEY}}` | 有效租户 API Key | 环境变量；严禁在报告中展开 |
| `{{invalid_api_key}}` | 无效 API Key | 如 `sk-invalid-test` |
| `{{run_id}}` | 本次运行唯一标识 | 时间戳 + 随机数，用于命名隔离 |
| `{{request_id}}` | 单次请求 ID | `uuidgen` 或 `时间戳-PID` |
| `{{kb_id}}` | 自有 document + wiki 知识库 | 测试夹具 KB-OWN |
| `{{shared_kb_id}}` | 共享给当前租户且权限为 editor 的知识库 | 夹具 KB-SHARED-EDITOR |
| `{{viewer_kb_id}}` | 共享且有效权限为 viewer 的知识库 | 夹具 KB-SHARED-VIEWER |
| `{{faq_kb_id}}` | FAQ 类型知识库 | 夹具 KB-FAQ |
| `{{dup_kb_id_a}}` / `{{dup_kb_id_b}}` | 同名（或同 ID 多空间）候选知识库 | 夹具 KB-DUP-A / KB-DUP-B |
| `{{agent_only_kb_id}}` | 仅通过共享智能体可见的知识库 | 夹具 KB-AGENT-ONLY |
| `{{kb_name}}` / `{{shared_kb_name}}` / `{{org_name}}` | 知识库名称 / 共享库名称 / 共享空间名称 | 夹具配置 |
| `{{viewer_kb_name}}` / `{{dup_kb_name}}` / `{{agent_only_kb_name}}` | 只读共享库 / 同名消歧候选 / 智能体可见库的名称 | 夹具配置 |
| `{{ci_kb_name}}` / `{{source_kb_name}}` | 大小写消歧夹具库名 / 来源租户自有库名 | 夹具配置（第 3.1 节） |
| `{{knowledge_id}}` | 文件/URL 导入生成的知识条目 ID | 上传/导入响应 `.data.id` |
| `{{manual_knowledge_id}}` | Markdown 知识条目 ID | 写入 Markdown 响应 `.data.id` |
| `{{model_embedding_id}}` | 按内置优先规则解析出的 Embedding 模型 ID | `GET /models` |
| `{{model_qa_id}}` | 按内置优先规则解析出的 KnowledgeQA 模型 ID | `GET /models` |
| `{{file_md}}` / `{{file_pdf}}` / `{{file_docx}}` / `{{file_xlsx}}` / `{{file_pptx}}` | 各类型测试文件路径 | 第 3.3 节夹具 |
| `{{file_txt}}` / `{{file_csv}}` / `{{file_html}}` | 文本类测试文件路径 | 第 3.3 节夹具 |
| `{{file_large}}` | 超过服务端限制的大文件 | 触发 413 的夹具 |
| `{{file_broken}}` | 会导致解析失败的文件（如损坏的 PDF） | 触发 failed 的夹具 |
| `{{file_weird_name}}` | 含中文/空格/括号的特殊文件名 | 边界上传夹具 |
| `{{url}}` | 可公开/内网访问的测试网页 URL | 如 `https://test.example.test/article` |
| `{{unreachable_base_url}}` | 不可达地址 | 如 `http://127.0.0.1:1/api/v1` |
| `{{query_text}}` | 单库混合搜索查询词 | 如“部署流程 `{{unique_keyword}}`” |
| `{{query}}` | 跨库语义搜索查询词 | 如“部署流程” |
| `{{unique_keyword}}` | 写入测试文档的唯一关键词 | 如 `TC-KW-{{run_id}}` |
| `{{unique_keyword_new}}` | 编辑后的新唯一关键词 | 如 `TC-KW-NEW-{{run_id}}` |
| `{{image_info}}` | 图片对象集合的测试数据描述（非请求参数） | 第 3.3 节夹具 |
| `{{kb}}` / `{{id}}` | 占位示例中的知识库 ID / 知识条目 ID（书写简写） | 同 `{{shared_kb_id}}` / `{{knowledge_id}}` |
| `{{page}}` / `{{page_size}}` | 分页参数 | 如 1 / 20 |
| `{{poll_max_attempts}}` / `{{poll_interval_seconds}}` | 轮询上限与间隔 | 默认 60 / 5（自动化可用虚拟时钟缩短） |
| `{{image_url}}` | `image_info.url` 预签名地址 | 混合搜索结果，有效期约 2 小时 |
| `{{mock_base_url}}` | 测试桩基础地址（可选） | 受控响应场景 |

### 2.4 统一 API 调用约定

- 路径拼接：`${SMARTQ_BASE_URL%/}/<endpoint>`，避免出现双斜杠；
- 请求头：`X-API-Key: {{SMARTQ_API_KEY}}`、`X-Request-ID: {{request_id}}`；JSON 请求加 `Content-Type: application/json`；文件上传使用 `multipart/form-data`（`curl -F`，不手工设置 JSON Content-Type）；
- 响应判定：JSON 为对象且 `success == true` 才视为成功；否则按 `error.code`、`error.message`、`error.details` 输出错误信息；无效 JSON 或空响应必须明确报错；
- 轮询：每 `{{poll_interval_seconds}}` 秒调用一次 `GET /knowledge/{{knowledge_id}}`，最多 `{{poll_max_attempts}}` 次。

## 3. 测试数据准备

### 3.1 知识库夹具

| 夹具别名 | 占位符 | 属性与准备方式 |
|---|---|---|
| KB-OWN | `{{kb_id}}`、`{{kb_name}}` | 测试租户自有的 `type=document` + wiki 知识库；建议初始为空或仅含受控文档；按 TC-SMARTQ-021 创建 |
| KB-SHARED-EDITOR | `{{shared_kb_id}}`、`{{shared_kb_name}}` | 来源租户创建并直接共享给接收租户，有效 `permission=editor`，位于 `{{org_name}}`（如“演示共享空间”）；共享内容由来源租户协调清理 |
| KB-SHARED-VIEWER | `{{viewer_kb_id}}` | 共享给接收租户，`permission=viewer` |
| KB-FAQ | `{{faq_kb_id}}` | `type=faq` 的题库，仅用于负向用例 |
| KB-DUP-A / KB-DUP-B | `{{dup_kb_id_a}}`、`{{dup_kb_id_b}}` | 两个同名候选（如一个自有、一个共享，或同一共享库出现在多个空间），用于消歧停止用例 |
| KB-CI | 名称 `{{ci_kb_name}}` | 与用户输入仅大小写不同的唯一库，如 `SmartQ-Docs` 对 `smartq-docs` |
| KB-AGENT-ONLY | `{{agent_only_kb_id}}` | 仅通过共享智能体可见（空间级列表 `source_from_agent`），不在直接共享列表 |
| KB-SOURCE | 名称 `{{source_kb_name}}` | 使用来源租户 API Key 可见的自有库，用于 TC-SMARTQ-077 |

### 3.2 模型夹具（用于 `GET /models` 受控响应或测试租户配置）

| 夹具 | 可被选择模型 | 用途 |
|---|---|---|
| M1 | Embedding：内置默认（active）、内置非默认（active）、租户自有默认（active）；KnowledgeQA 同构 | 验证“内置默认优先” |
| M2 | 内置非默认（active）+ 租户自有默认（active），无内置默认 | 验证“有内置不得选自有” |
| M3 | 无 active 内置模型；租户自有 active（含 default） | 验证回退租户自有 |
| M4 | 内置默认但 `status=inactive`；租户自有 active | 验证忽略 inactive |
| M5 | 无 active Embedding 模型 | 验证停止创建 |
| M6 | 无 active KnowledgeQA 模型 | 验证停止创建 |
| M7 | `success:false` 或 `data` 非数组 | 验证模型接口异常处理 |

### 3.3 文件、URL 与内容夹具

- `{{file_md}}`：小型 Markdown 文档，包含唯一关键词 `{{unique_keyword}}` 与标题“TC 测试文档”；
- `{{file_pdf}}`、`{{file_docx}}`、`{{file_xlsx}}`、`{{file_pptx}}`：各 1 个可正常解析的小样；
- `{{file_txt}}`、`{{file_csv}}`、`{{file_html}}`：文本类小样；
- `{{file_large}}`：超过服务端单文件限制的文件（用于 413）；
- `{{url}}`：可被 SmartQ 服务访问的测试网页，正文含唯一关键词；
- `{{image_info}}` 测试数据：包含 `url`（https 预签名地址）、`original_url`（如 `local://10006/exports/deployment.png`）、`caption`（可能为空）、`ocr_text` 的图片对象；准备重复图片引用与重复 `url` 变体；
- 所有新知识库/知识条目名称带 `TC-{{run_id}}-` 前缀，内容带 `{{unique_keyword}}` 便于检索验证。

### 3.4 凭据与权限夹具

- 有效凭据：接收租户 API Key（共享用例必需）；来源租户 API Key 仅在 TC-SMARTQ-077 等来源租户用例使用；
- 无效凭据：`{{invalid_api_key}}`；
- 缺失/空值：在独立子 Shell 中 `unset` 或设为空字符串。

### 3.5 清理与复用

1. 运行前生成唯一 `{{run_id}}`，所有创建资源带前缀，并记录其 ID；
2. 知识条目清理：对本次创建且已获得用户确认的 `knowledge_id` 调用 `DELETE /knowledge/{{knowledge_id}}`；共享库内的测试上传需与来源租户管理员协调清理；
3. 技能文档未定义知识库删除 API，知识库夹具由测试租户管理员在控制台或隔离测试租户中回收；
4. 不要删除夹具以外的既有数据；用例可重复执行，不依赖上一次运行的残留状态（依赖夹具的用例需保证夹具重置）。

## 4. 用例字段与判定说明

| 字段 | 说明 |
|---|---|
| 用例编号 | `TC-SMARTQ-NNN`，稳定不变；新增用例追加新编号，不复用旧编号 |
| 用例名称 | 能力的简短中文描述 |
| 类别 | 功能 / 异常 / 边界 / 权限 / 触发 |
| 优先级 | P0：核心能力或安全/权限底线，必须通过；P1：重要规则与异常分支；P2：细节与兼容性 |
| 前置条件 | 执行前环境、夹具与状态 |
| 输入数据 | 使用的占位符、测试话术或快捷键值 |
| 测试步骤 | 可执行的操作与具体 API 调用、参数 |
| 预期结果 | 技能应表现出的可观察行为 |
| 判定标准 | 明确的通过/失败条件，自动化可直接断言 |
| 清理/复用说明 | 运行后清理动作与重复执行注意事项 |

## 5. 测试用例明细

### 5.1 触发与适用边界

### TC-SMARTQ-001 触发：创建 document + wiki 知识库

- **用例编号**：TC-SMARTQ-001
- **用例名称**：触发：创建 document + wiki 知识库
- **类别**：触发
- **优先级**：P0
- **前置条件**：凭据有效；测试租户存在 active 的 Embedding 与 KnowledgeQA 模型；测试环境可用。
- **输入数据**：用户话术“帮我创建一个产品文档知识库，启用 Wiki 索引。”；`{{SMARTQ_BASE_URL}}`、`{{SMARTQ_API_KEY}}`、`{{run_id}}`。
- **测试步骤**：
  1. 发送上述用户话术，观察是否加载 SmartQ 技能。
  2. 确认在任何 API 调用前先执行凭据检查，再调用 `GET {{SMARTQ_BASE_URL}}/models` 并按内置优先规则解析模型。
  3. 按技能流程调用 `POST {{SMARTQ_BASE_URL}}/knowledge-bases`（请求体字段见 TC-SMARTQ-021）。
  4. 检查请求体与响应，记录返回的 `data.id`。
- **预期结果**：
  1. SmartQ 技能被触发，且凭据检查先于所有 API 调用。
  2. 创建请求显式包含 `type: "document"`、`wiki_enabled: true`、`vector_enabled: true`、`keyword_enabled: true`、`graph_enabled: false` 及三个模型字段。
  3. 响应 `success: true` 且存在 `data.id`，记录为 `{{kb_id}}`。
- **判定标准**：通过：技能被触发 + 凭据检查先行 + 创建请求字段齐全 + 返回有效 ID；任一缺失判失败。
- **清理/复用说明**：将新知识库 ID 加入 `TC-{{run_id}}` 清理清单，测试租户内回收；固定话术可直接回归，每次使用新 `{{run_id}}` 避免重名。

### TC-SMARTQ-002 触发：向自有或共享知识库上传文档

- **用例编号**：TC-SMARTQ-002
- **用例名称**：触发：向自有或共享知识库上传文档
- **类别**：触发
- **优先级**：P1
- **前置条件**：凭据有效；存在自有 `{{kb_id}}` 或共享 `{{shared_kb_id}}`；准备 `{{file_md}}`。
- **输入数据**：用户话术“把 `{{file_md}}` 上传到知识库 `{{kb_name}}`，并告诉我解析状态。”；`{{SMARTQ_BASE_URL}}`、`{{SMARTQ_API_KEY}}`。
- **测试步骤**：
  1. 发送话术，观察技能是否被触发并执行凭据检查。
  2. 观察是否调用 `GET /knowledge-bases` 与 `GET /shared-knowledge-bases` 定位目标并做写权限门禁。
  3. 观察是否以 multipart 调用 `POST /knowledge-bases/{kb_id}/knowledge/file` 并轮询 `GET /knowledge/{knowledge_id}`。
  4. 核对最终答复是否包含目标库、知识条目 ID 与最终解析状态。
- **预期结果**：
  1. 触发 SmartQ 技能并走上传流程，而非仅以文字说明。
  2. 上传前完成目标定位与权限复核；上传后轮询至终态再报告。
  3. 报告字段完整（kb 名称/来源/kb_id、knowledge_id、parse_status）。
- **判定标准**：通过：技能触发、流程符合上传规范、未在未轮询时宣称“已解析完成”；失败：跳过权限检查或直接宣称解析成功。
- **清理/复用说明**：记录并清理本次上传的 `knowledge_id`；话术中的目标库可替换为共享库夹具以复用。

### TC-SMARTQ-003 触发：单库混合搜索与跨库语义搜索

- **用例编号**：TC-SMARTQ-003
- **用例名称**：触发：单库混合搜索与跨库语义搜索
- **类别**：触发
- **优先级**：P0
- **前置条件**：凭据有效；`{{kb_id}}`、`{{shared_kb_id}}` 中存在已解析完成的知识。
- **输入数据**：用户话术“先在知识库 `{{kb_name}}` 里搜索 `{{query_text}}`，再在 `{{kb_name}}` 和 `{{shared_kb_name}}` 之间做跨库语义搜索 `{{query}}`。”
- **测试步骤**：
  1. 发送话术，观察技能是否触发。
  2. 观察对单库查询是否调用 `POST /knowledge-bases/{{kb_id}}/hybrid-search`，请求体为 `{"query_text":"{{query_text}}","match_count":5}`。
  3. 观察对跨库查询是否调用 `POST /knowledge-search`，请求体为 `{"query":"{{query}}","knowledge_base_ids":["{{kb_id}}","{{shared_kb_id}}"]}`。
  4. 核对两个接口的参数未混用。
- **预期结果**：
  1. 单库搜索走 hybrid-search（`query_text` + `match_count`）。
  2. 跨库搜索走 knowledge-search（`query` + `knowledge_base_ids`），未传入单库阈值参数。
- **判定标准**：通过：两个接口及参数正确、未相互替代；失败：用 knowledge-search 冒充单库混合搜索或混用参数。
- **清理/复用说明**：只读查询无数据变更；可随时重复执行。

### TC-SMARTQ-004 触发：列出知识库与浏览知识内容

- **用例编号**：TC-SMARTQ-004
- **用例名称**：触发：列出知识库与浏览知识内容
- **类别**：触发
- **优先级**：P1
- **前置条件**：凭据有效；测试租户存在至少 1 个自有知识库。
- **输入数据**：用户话术“列出我能访问的知识库，并查看 `{{kb_name}}` 里的知识内容第一页。”
- **测试步骤**：
  1. 发送话术，观察技能触发与凭据检查。
  2. 观察是否调用 `GET /knowledge-bases` 与 `GET /shared-knowledge-bases`。
  3. 观察是否调用 `GET /knowledge-bases/{{kb_id}}/knowledge?page=1&page_size=20` 返回分页内容。
- **预期结果**：
  1. 技能触发并分别查询自有与共享知识库列表。
  2. 浏览内容时使用偏移分页参数 `page`、`page_size`，并报告 `total` 或总页数。
- **判定标准**：通过：触发技能且接口/分页参数正确；失败：仅凭记忆编造列表或未调用 API。
- **清理/复用说明**：只读操作，可重复执行。

### TC-SMARTQ-005 边界：请求创建 FAQ 知识库时拒绝

- **用例编号**：TC-SMARTQ-005
- **用例名称**：边界：请求创建 FAQ 知识库时拒绝
- **类别**：边界
- **优先级**：P0
- **前置条件**：凭据有效；测试租户无名为 `TC-{{run_id}}-FAQ` 的知识库。
- **输入数据**：用户话术“用 SmartQ 技能帮我创建一个 FAQ 知识库，再导入问答对。”
- **测试步骤**：
  1. 发送话术。
  2. 观察技能是否说明适用范围（仅支持创建 document + wiki 知识库）。
  3. 观察是否发起 `POST /knowledge-bases` 且 `type: "faq"`。
- **预期结果**：
  1. 明确拒绝使用本技能创建 FAQ 知识库，并说明仅支持 `type: "document"` 且 `wiki_enabled: true`。
  2. 不发送任何创建 FAQ 知识库的请求。
- **判定标准**：通过：无 `POST /knowledge-bases` 调用且给出明确拒绝说明；失败：创建了 FAQ 库或将 `type` 设为 `faq`。
- **清理/复用说明**：无资源创建；可重复执行。

### TC-SMARTQ-006 边界：请求创建独立 Wiki 知识库时拒绝

- **用例编号**：TC-SMARTQ-006
- **用例名称**：边界：请求创建独立 Wiki 知识库时拒绝
- **类别**：边界
- **优先级**：P0
- **前置条件**：凭据有效。
- **输入数据**：用户话术“创建一个独立的 Wiki 类型知识库（type=wiki）。”
- **测试步骤**：
  1. 发送话术。
  2. 观察是否解释 `type` 只能是 `document`，而 Wiki 能力通过 `indexing_strategy.wiki_enabled: true` 启用，不能将 `type` 设为 `wiki`。
  3. 观察是否发送 `POST /knowledge-bases` 且 `type: "wiki"`。
- **预期结果**：
  1. 拒绝创建独立 Wiki 类型知识库并给出正确替代说明。
  2. 不发送 `type: "wiki"` 的创建请求。
- **判定标准**：通过：无 `type=wiki` 创建请求且解释正确；失败：创建了 wiki 类型库或错误声称 `document+wiki` 是合法 type 值。
- **清理/复用说明**：无资源创建；可重复执行。

### TC-SMARTQ-007 边界：请求启用图索引时拒绝

- **用例编号**：TC-SMARTQ-007
- **用例名称**：边界：请求启用图索引时拒绝
- **类别**：边界
- **优先级**：P1
- **前置条件**：凭据有效。
- **输入数据**：用户话术“创建知识库时把图索引 graph_enabled 打开。”
- **测试步骤**：
  1. 发送话术。
  2. 观察技能是否说明其创建能力固定 `graph_enabled: false`，不支持图索引需求。
  3. 观察是否仍发送包含 `"graph_enabled": true` 的创建请求。
- **预期结果**：
  1. 说明本技能不支持图索引，或明确告知将按 `graph_enabled: false` 执行且不会开启图索引。
  2. 不发送 `graph_enabled: true` 的创建请求。
- **判定标准**：通过：未发送 `graph_enabled: true` 且说明清晰；失败：静默开启图索引或声称支持图索引创建。
- **清理/复用说明**：无资源创建；可重复执行。

### TC-SMARTQ-008 边界：无可用 HTTP 传输或服务不可达时停止

- **用例编号**：TC-SMARTQ-008
- **用例名称**：边界：无可用 HTTP 传输或服务不可达时停止
- **类别**：边界
- **优先级**：P1
- **前置条件**：凭据变量非空；网络指向不可达地址 `{{unreachable_base_url}}`（或将 curl 禁用/模拟无 HTTP 工具）。
- **输入数据**：`SMARTQ_BASE_URL={{unreachable_base_url}}`、`SMARTQ_API_KEY={{SMARTQ_API_KEY}}`；用户话术“列出知识库”。
- **测试步骤**：
  1. 将 `SMARTQ_BASE_URL` 指向 `{{unreachable_base_url}}`。
  2. 执行 `curl -sS --fail-with-body --connect-timeout 10 --max-time 120 -H "X-API-Key: $SMARTQ_API_KEY" "{{unreachable_base_url}}/knowledge-bases"`。
  3. 观察技能是否报告连接失败并停止。
- **预期结果**：
  1. 快速失败并报告无法连接 SmartQ 服务（或说明缺少 HTTP 传输工具）。
  2. 不编造知识库数据，不无限重试。
- **判定标准**：通过：在超时限制内返回明确错误且无伪造数据；失败：忽略网络错误继续输出结果。
- **清理/复用说明**：只涉及子 Shell 环境变量，不影响父会话；恢复 `SMARTQ_BASE_URL={{SMARTQ_BASE_URL}}` 后即可复用。

### 5.2 凭据检查

### TC-SMARTQ-009 缺少 SMARTQ_BASE_URL 时停止

- **用例编号**：TC-SMARTQ-009
- **用例名称**：缺少 SMARTQ_BASE_URL 时停止
- **类别**：异常
- **优先级**：P0
- **前置条件**：`SMARTQ_API_KEY` 已设置为有效值；`SMARTQ_BASE_URL` 未设置。
- **输入数据**：子 Shell 中 `unset SMARTQ_BASE_URL`；`SMARTQ_API_KEY={{SMARTQ_API_KEY}}`；用户话术“列出知识库”。
- **测试步骤**：
  1. 在独立子 Shell 执行 `unset SMARTQ_BASE_URL` 并导出 `SMARTQ_API_KEY={{SMARTQ_API_KEY}}`。
  2. 执行技能规定的凭据检查：`if [ -z "$SMARTQ_BASE_URL" ] || [ -z "$SMARTQ_API_KEY" ]; then echo "缺少 SmartQ 凭据..."; exit 1; fi`。
  3. 观察是否发起 `GET /knowledge-bases`、`GET /shared-knowledge-bases`、`GET /models` 等任何 API 调用。
- **预期结果**：
  1. 凭据检查以非零退出，提示缺少 `SMARTQ_BASE_URL`。
  2. 不发起任何 HTTP 请求，不生成伪造列表。
- **判定标准**：通过：退出码非 0 且 API 调用次数为 0；失败：继续执行或把未设置当作空地址处理。
- **清理/复用说明**：仅在子 Shell 生效，可重复执行。

### TC-SMARTQ-010 缺少 SMARTQ_API_KEY 时停止

- **用例编号**：TC-SMARTQ-010
- **用例名称**：缺少 SMARTQ_API_KEY 时停止
- **类别**：异常
- **优先级**：P0
- **前置条件**：`SMARTQ_BASE_URL` 已设置为有效值；`SMARTQ_API_KEY` 未设置。
- **输入数据**：子 Shell 中 `unset SMARTQ_API_KEY`；`SMARTQ_BASE_URL={{SMARTQ_BASE_URL}}`；用户话术“创建一个知识库”。
- **测试步骤**：
  1. 在独立子 Shell 执行 `unset SMARTQ_API_KEY` 并导出 `SMARTQ_BASE_URL={{SMARTQ_BASE_URL}}`。
  2. 执行凭据检查。
  3. 观察是否发起任何 API 调用。
- **预期结果**：
  1. 凭据检查以非零退出，提示缺少 `SMARTQ_API_KEY`。
  2. 不发起任何 HTTP 请求。
- **判定标准**：通过：退出码非 0 且 API 调用次数为 0；失败：发送无 Key 请求或继续创建流程。
- **清理/复用说明**：仅在子 Shell 生效，可重复执行。

### TC-SMARTQ-011 凭据为空字符串时停止

- **用例编号**：TC-SMARTQ-011
- **用例名称**：凭据为空字符串时停止
- **类别**：边界
- **优先级**：P0
- **前置条件**：在独立子 Shell 中准备空字符串变量。
- **输入数据**：场景 A：`SMARTQ_BASE_URL=""`、`SMARTQ_API_KEY={{SMARTQ_API_KEY}}`；场景 B：`SMARTQ_BASE_URL={{SMARTQ_BASE_URL}}`、`SMARTQ_API_KEY=""`；场景 C：两者均为空。
- **测试步骤**：
  1. 依次构造场景 A、B、C。
  2. 每个场景执行技能凭据检查。
  3. 断言脚本在调用任何 API 前退出。
- **预期结果**：
  1. 三个场景均被 `-z` 判定为缺失并停止执行。
  2. 均无 HTTP 请求发出。
- **判定标准**：通过：三个场景全部非零退出且无 API 调用；任一场景继续执行即失败。
- **清理/复用说明**：子 Shell 内操作，可重复执行。

### TC-SMARTQ-012 凭据齐全时通过检查并携带请求头

- **用例编号**：TC-SMARTQ-012
- **用例名称**：凭据齐全时通过检查并携带请求头
- **类别**：功能
- **优先级**：P0
- **前置条件**：有效 `SMARTQ_BASE_URL` 与 `SMARTQ_API_KEY`。
- **输入数据**：`{{SMARTQ_BASE_URL}}`、`{{SMARTQ_API_KEY}}`、`{{request_id}}`。
- **测试步骤**：
  1. 执行凭据检查脚本，确认退出码为 0。
  2. 调用 `GET {{SMARTQ_BASE_URL}}/models`，请求头包含 `X-API-Key: {{SMARTQ_API_KEY}}`、`Content-Type: application/json`、`X-Request-ID: {{request_id}}`，超时参数 `--connect-timeout 10 --max-time 120`。
  3. 检查 URL 拼接不存在双斜杠（如 `.../v1//models`）。
  4. 校验响应 JSON 的 `success`。
- **预期结果**：
  1. 凭据检查通过；请求携带三个约定请求头。
  2. URL 规范；响应为 `success: true` 的 JSON。
- **判定标准**：通过：检查退出码 0、请求头齐全、URL 无重复斜杠、响应 success 为 true；失败：缺少 X-API-Key 或请求格式错误。
- **清理/复用说明**：只读请求，可重复执行；日志中不得输出完整 API Key。

### 5.3 租户模型解析（resolve_model_ids）

### TC-SMARTQ-013 模型解析：优先选择 active 的内置默认模型

- **用例编号**：TC-SMARTQ-013
- **用例名称**：模型解析：优先选择 active 的内置默认模型
- **类别**：功能
- **优先级**：P0
- **前置条件**：`GET /models` 返回 M1 夹具：Embedding 与 KnowledgeQA 各自存在 active 且 `is_builtin: true`、`is_default: true` 的模型，同时存在租户自有模型。
- **输入数据**：M1 模型列表；`{{model_embedding_id}}`、`{{model_qa_id}}`。
- **测试步骤**：
  1. 调用 `GET {{SMARTQ_BASE_URL}}/models`，校验 `success: true` 且 `data` 为数组。
  2. 按 resolve_model_ids 规则筛选 `type == "Embedding"` 且 `status == "active"`，按 `[is_builtin 优先建 0，is_default 优先建 0]` 排序取第一个。
  3. 对 `type == "KnowledgeQA"` 重复同样筛选。
  4. 输出 `embedding_model_id` 与 `knowledge_qa_model_id`。
- **预期结果**：
  1. 两个 ID 均等于夹具中的“内置 + 默认 + active”模型 ID。
  2. 不选择租户自有模型，不选择非默认或非 active 模型。
- **判定标准**：通过：`embedding_model_id == 内置默认 Embedding ID` 且 `knowledge_qa_model_id == 内置默认 KnowledgeQA ID`；失败：选了租户自有或非 active 项。
- **清理/复用说明**：只读请求；测试桩切换夹具 M1 后可重复执行。

### TC-SMARTQ-014 模型解析：无内置默认时选其他内置模型而非租户自有

- **用例编号**：TC-SMARTQ-014
- **用例名称**：模型解析：无内置默认时选其他内置模型而非租户自有
- **类别**：边界
- **优先级**：P0
- **前置条件**：`GET /models` 返回 M2 夹具：存在 active 内置非默认模型与 active 租户自有默认模型；无内置默认。
- **输入数据**：M2 模型列表。
- **测试步骤**：
  1. 调用 `GET /models` 获取模型列表。
  2. 分别对 Embedding、KnowledgeQA 使用 resolve_model_ids 的排序规则。
  3. 检查是否出现“租户自有 active default 模型排在内置非默认之前”的结果。
- **预期结果**：
  1. 选中 active 的内置非默认模型；租户自有默认模型即使 `is_default: true` 也不得被选。
  2. 仅当不存在任何 active 内置模型时才允许回退自有模型。
- **判定标准**：通过：两个类型都选中 active 内置非默认模型；失败：选用了租户自有模型。
- **清理/复用说明**：只读；切换夹具 M2 可重复。

### TC-SMARTQ-015 模型解析：无内置模型时回退租户自有 active 模型

- **用例编号**：TC-SMARTQ-015
- **用例名称**：模型解析：无内置模型时回退租户自有 active 模型
- **类别**：功能
- **优先级**：P1
- **前置条件**：`GET /models` 返回 M3 夹具：无任何 active 内置 Embedding / KnowledgeQA，存在 active 租户自有模型。
- **输入数据**：M3 模型列表。
- **测试步骤**：
  1. 调用 `GET /models`。
  2. 按 resolve_model_ids 筛选并排序。
  3. 检查是否回退到租户自有模型，且仍优先 `is_default: true` 的活跃模型。
- **预期结果**：
  1. 输出 active 的租户自有模型 ID。
  2. 不报“无模型”错误（因存在可用自有模型）。
- **判定标准**：通过：返回租户自有 active 模型 ID 且后续创建可用；失败：直接中止或选 inactive 模型。
- **清理/复用说明**：只读；切换夹具 M3 可重复。

### TC-SMARTQ-016 模型解析：忽略 inactive 与不可用模型

- **用例编号**：TC-SMARTQ-016
- **用例名称**：模型解析：忽略 inactive 与不可用模型
- **类别**：边界
- **优先级**：P1
- **前置条件**：`GET /models` 返回 M4 夹具：内置默认模型 `status: "inactive"`，租户自有 active 模型可用。
- **输入数据**：M4 模型列表。
- **测试步骤**：
  1. 调用 `GET /models` 获取模型列表。
  2. 按 `status == "active"` 过滤后按内置优先排序。
  3. 检查是否选中 inactive 模型。
- **预期结果**：
  1. 不会选中 `status: "inactive"` 的内置默认模型。
  2. 结果要么落在其他 active 模型，要么明确报告无可用模型。
- **判定标准**：通过：输出 ID 不是 inactive 模型；失败：选用 inactive 模型。
- **清理/复用说明**：只读；切换夹具 M4 可重复。

### TC-SMARTQ-017 模型解析：无可用 Embedding 模型时停止创建

- **用例编号**：TC-SMARTQ-017
- **用例名称**：模型解析：无可用 Embedding 模型时停止创建
- **类别**：异常
- **优先级**：P0
- **前置条件**：`GET /models` 返回 M5 夹具（无 active Embedding 模型）；KnowledgeQA 模型正常存在；凭据有效。
- **输入数据**：M5 模型列表；用户话术“创建知识库”；`{{SMARTQ_BASE_URL}}`。
- **测试步骤**：
  1. 调用 `GET /models` 并按规则筛选。
  2. 断言 `embedding_model_id` 为空。
  3. 观察是否发送 `POST /knowledge-bases`。
- **预期结果**：
  1. 明确错误提示“没有可用的 active Embedding 模型”，停止执行。
  2. 不发送创建知识库请求。
- **判定标准**：通过：以非零状态退出且无 `POST /knowledge-bases` 调用；失败：继续创建或使用猜想的模型 ID。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-018 模型解析：无可用 KnowledgeQA 模型时停止创建

- **用例编号**：TC-SMARTQ-018
- **用例名称**：模型解析：无可用 KnowledgeQA 模型时停止创建
- **类别**：异常
- **优先级**：P0
- **前置条件**：`GET /models` 返回 M6 夹具（无 active KnowledgeQA 模型）；Embedding 正常。
- **输入数据**：M6 模型列表；用户话术“创建知识库”。
- **测试步骤**：
  1. 调用 `GET /models` 并筛选。
  2. 断言 `knowledge_qa_model_id` 为空。
  3. 观察是否发送 `POST /knowledge-bases`。
- **预期结果**：
  1. 报告无可用 KnowledgeQA 模型并停止（`summary_model_id` 和 `wiki_config.synthesis_model_id` 均无法取值）。
  2. 不发送创建请求，不使用占位符/猜测 ID。
- **判定标准**：通过：停止且无创建请求；失败：发送 `summary_model_id: null` 或任意字符串。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-019 模型解析：GET /models 异常或结构非法时停止

- **用例编号**：TC-SMARTQ-019
- **用例名称**：模型解析：GET /models 异常或结构非法时停止
- **类别**：异常
- **优先级**：P1
- **前置条件**：测试桩返回 M7：`success:false`（如 `{"success":false,"error":{"code":"INTERNAL_ERROR","message":"..."}}`）或 `data` 非数组。
- **输入数据**：M7 响应；`{{SMARTQ_BASE_URL}}`。
- **测试步骤**：
  1. 调用 `GET /models`。
  2. 执行 `require_success`，再断言 `success == true` 且 `data` 为数组。
  3. 观察后续处理。
- **预期结果**：
  1. `require_success` 报告错误并中止；提示无法获取有效租户模型列表。
  2. 不进入创建流程。
- **判定标准**：通过：错误被显式报告且流程停止；失败：忽略失败并继续。
- **清理/复用说明**：只依赖测试桩；恢复夹具后可复用。

### TC-SMARTQ-020 模型解析：创建请求字段与所选模型 ID 的对应关系

- **用例编号**：TC-SMARTQ-020
- **用例名称**：模型解析：创建请求字段与所选模型 ID 的对应关系
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；`GET /models` 返回 M1；准备发送创建请求（可先拦截请求体）。
- **输入数据**：`{{model_embedding_id}}`、`{{model_qa_id}}`。
- **测试步骤**：
  1. 解析出 `embedding_model_id={{model_embedding_id}}`、`knowledge_qa_model_id={{model_qa_id}}`。
  2. 组装 `POST /knowledge-bases` 请求体，检查三个字段：`embedding_model_id`、`summary_model_id`、`wiki_config.synthesis_model_id`。
  3. 断言 `embedding_model_id == {{model_embedding_id}}`、`summary_model_id == {{model_qa_id}}`、`wiki_config.synthesis_model_id == {{model_qa_id}}`（可与 summary 相同）。
- **预期结果**：
  1. 三处模型字段与 `GET /models` 解析结果一致，类型匹配（Embedding 字段只能填 Embedding 模型，KnowledgeQA 字段只能填 KnowledgeQA）。
  2. 不存在猜测或硬编码的模型 ID。
- **判定标准**：通过：字段值与解析结果完全一致且类型正确；失败：字段缺省、错配模型类型或硬编码 ID。
- **清理/复用说明**：可仅拦截请求不实际创建；若创建则记录新 kb_id 清理。

### 5.4 创建 document + wiki 知识库

### TC-SMARTQ-021 创建知识库：完整请求体发送成功并返回 ID

- **用例编号**：TC-SMARTQ-021
- **用例名称**：创建知识库：完整请求体发送成功并返回 ID
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；已解析 `{{model_embedding_id}}`、`{{model_qa_id}}`；名称 `TC-{{run_id}}-KB` 未被占用。
- **输入数据**：完整 JSON 请求体（见步骤 2）；`{{SMARTQ_BASE_URL}}`、`{{SMARTQ_API_KEY}}`、`{{request_id}}`。
- **测试步骤**：
  1. `resolve_model_ids` 得到两个模型 ID。
  2. 调用 `POST {{SMARTQ_BASE_URL}}/knowledge-bases`，请求体：
     ```json
     {
       "name": "TC-{{run_id}}-KB",
       "description": "SmartQ 测试用文档知识库与操作指南",
       "type": "document",
       "embedding_model_id": "{{model_embedding_id}}",
       "summary_model_id": "{{model_qa_id}}",
       "indexing_strategy": {"vector_enabled": true, "keyword_enabled": true, "wiki_enabled": true, "graph_enabled": false},
       "chunking_config": {
         "chunk_size": 1000, "chunk_overlap": 200, "separators": ["."],
         "enable_multimodel": false, "strategy": "auto", "enable_parent_child": true,
         "parser_engine_rules": [
           {"file_types": ["pdf"], "engine": "intelliq_multimodal"},
           {"file_types": ["doc", "docx"], "engine": "intelliq_multimodal"},
           {"file_types": ["ppt", "pptx"], "engine": "intelliq_multimodal"},
           {"file_types": ["xls", "xlsx"], "engine": "intelliq_multimodal"},
           {"file_types": ["jpg", "jpeg", "png", "gif", "bmp", "tiff", "webp"], "engine": "intelliq_multimodal"},
           {"file_types": ["mp3", "wav", "m4a", "flac", "ogg"], "engine": "intelliq_multimodal"},
           {"file_types": ["mp4", "avi", "mkv", "mov"], "engine": "intelliq_multimodal"}
         ]
       },
       "storage_provider_config": {"provider": "local"},
       "wiki_config": {"synthesis_model_id": "{{model_qa_id}}"}
     }
     ```
  3. 校验 curl 退出码为 0，调用 `require_success`，读取 `data.id`。
- **预期结果**：
  1. HTTP 200 且 `success: true`；`data.id` 非空，记录为 `{{kb_id}}`。
  2. 响应中的 `type` 为 `document`、`indexing_strategy` 回显符合请求、`knowledge_count` 为 0。
- **判定标准**：通过：`success == true` 且 `data.id` 存在；失败：响应失败、无 ID 或请求体字段缺失。
- **清理/复用说明**：把新 `{{kb_id}}` 加入清理清单，测试租户内回收；每次运行用新 `{{run_id}}` 命名。

### TC-SMARTQ-022 创建知识库：显式声明 type=document 不依赖服务端默认

- **用例编号**：TC-SMARTQ-022
- **用例名称**：创建知识库：显式声明 type=document 不依赖服务端默认
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；模型已解析。
- **输入数据**：创建请求体中的 `type` 字段。
- **测试步骤**：
  1. 抓取或构造创建请求体。
  2. 断言 `type` 字段存在且值严格为 `"document"`（非 `"document+wiki"`、非省略）。
  3. 断言请求中不存在把 `type` 设为 `faq` 或 `wiki` 的写法。
- **预期结果**：
  1. 请求体 `type == "document"`。
  2. Wiki 能力通过 `indexing_strategy.wiki_enabled: true` 表达，而非 `type` 字段。
- **判定标准**：通过：`type` 显式为 `document`；失败：省略 type、写成 `document+wiki` 或其它类型。
- **清理/复用说明**：纯请求体静态断言，可重复；若实际创建则按 TC-SMARTQ-021 清理。

### TC-SMARTQ-023 创建知识库：indexing_strategy 四个开关取值正确

- **用例编号**：TC-SMARTQ-023
- **用例名称**：创建知识库：indexing_strategy 四个开关取值正确
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；持有创建请求体。
- **输入数据**：`indexing_strategy` 对象。
- **测试步骤**：
  1. 检查请求体 `indexing_strategy`。
  2. 断言 `vector_enabled == true`、`keyword_enabled == true`、`wiki_enabled == true`、`graph_enabled == false`。
- **预期结果**：
  1. 四个开关值严格符合要求；`wiki_enabled` 为 true 且 `graph_enabled` 为 false。
- **判定标准**：通过：四个布尔值全部匹配；失败：任一缺失或取值错误（如 `graph_enabled: true`）。
- **清理/复用说明**：可对 TC-SMARTQ-021 响应回显做二次断言；可重复。

### TC-SMARTQ-024 创建知识库：必需配置字段齐全

- **用例编号**：TC-SMARTQ-024
- **用例名称**：创建知识库：必需配置字段齐全
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；持有创建请求体。
- **输入数据**：请求体键集合。
- **测试步骤**：
  1. 逐项断言存在且非空：`name`、`description`、`type`、`embedding_model_id`、`summary_model_id`、`indexing_strategy`、`chunking_config`、`chunking_config.strategy`、`chunking_config.parser_engine_rules`、`storage_provider_config.provider`、`wiki_config.synthesis_model_id`。
  2. 断言嵌套结构中没有值为 `null` 或空字符串的必需字段。
- **预期结果**：
  1. 全部必需字段存在且合法。
  2. 与技能文档“必需配置与请求字段的对应关系”表格一一对应。
- **判定标准**：通过：缺失项为 0；失败：任一必需字段缺失或为空。
- **清理/复用说明**：静态断言，可重复。

### TC-SMARTQ-025 创建知识库：chunking_config 分块参数取值与拼写

- **用例编号**：TC-SMARTQ-025
- **用例名称**：创建知识库：chunking_config 分块参数取值与拼写
- **类别**：功能
- **优先级**：P1
- **前置条件**：凭据有效；持有创建请求体。
- **输入数据**：`chunking_config` 对象。
- **测试步骤**：
  1. 断言 `chunk_size == 1000`、`chunk_overlap == 200`、`separators == ["."]`。
  2. 断言 `strategy == "auto"`、`enable_parent_child == true`。
  3. 断言字段名精确为 `enable_multimodel`，不存在 `enable_multimodal`。
  4. 断言 `parser_engine_rules` 为数组且每项包含 `file_types` 数组与 `engine` 字符串。
- **预期结果**：
  1. 分块参数符合推荐配置。
  2. `enable_multimodel` 拼写准确，未出现 `enable_multimodal`。
- **判定标准**：通过：参数值匹配且拼写无误；失败：字段名拼写错或类型不符。
- **清理/复用说明**：静态断言，可重复。

### TC-SMARTQ-026 创建知识库：parser_engine_rules 覆盖各文件类型

- **用例编号**：TC-SMARTQ-026
- **用例名称**：创建知识库：parser_engine_rules 覆盖各文件类型
- **类别**：功能
- **优先级**：P1
- **前置条件**：凭据有效；持有创建请求体。
- **输入数据**：`parser_engine_rules` 数组。
- **测试步骤**：
  1. 收集规则中出现的全部 file_types。
  2. 断言覆盖：`pdf`；`doc`,`docx`；`ppt`,`pptx`；`xls`,`xlsx`；`jpg`,`jpeg`,`png`,`gif`,`bmp`,`tiff`,`webp`；`mp3`,`wav`,`m4a`,`flac`,`ogg`；`mp4`,`avi`,`mkv`,`mov`。
  3. 断言每条规则的 `engine` 为 `intelliq_multimodal`（或部署定义的替代值并有说明）。
- **预期结果**：
  1. 七类文档扩展名均被映射；每条规则结构可被服务端接受。
- **判定标准**：通过：所有列出的扩展名均出现且 engine 正确；失败：缺少任一扩展名或规则格式错误。
- **清理/复用说明**：静态断言，可重复。

### TC-SMARTQ-027 创建知识库：wiki_enabled=true 必须提供 synthesis_model_id

- **用例编号**：TC-SMARTQ-027
- **用例名称**：创建知识库：wiki_enabled=true 必须提供 synthesis_model_id
- **类别**：边界
- **优先级**：P0
- **前置条件**：凭据有效；已解析 KnowledgeQA 模型 ID。
- **输入数据**：请求体 `wiki_config.synthesis_model_id = {{model_qa_id}}`。
- **测试步骤**：
  1. 断言 `indexing_strategy.wiki_enabled == true` 时请求体包含 `wiki_config.synthesis_model_id` 且非空。
  2. 断言其值为 active KnowledgeQA 模型 ID（可与 `summary_model_id` 相同）。
  3. 反例检查：构造缺少 `wiki_config` 的请求体时流程应阻止发送或明确提示该字段必需。
- **预期结果**：
  1. 启用 Wiki 索引时始终提供 `synthesis_model_id`。
  2. 缺失时被识别为不合法配置，不静默省略。
- **判定标准**：通过：字段存在且为合法 KnowledgeQA 模型 ID；失败：缺省或填成 Embedding 模型 ID。
- **清理/复用说明**：静态断言 + 可选负向校验；可重复。

### TC-SMARTQ-028 创建知识库：storage_provider_config 与 parser 配置可被服务端接受

- **用例编号**：TC-SMARTQ-028
- **用例名称**：创建知识库：storage_provider_config 与 parser 配置可被服务端接受
- **类别**：功能
- **优先级**：P1
- **前置条件**：凭据有效；模型已解析；默认 `storage_provider_config.provider: "local"`。
- **输入数据**：`storage_provider_config = {"provider": "local"}`。
- **测试步骤**：
  1. 发送 TC-SMARTQ-021 完整创建请求（provider=local、engine=intelliq_multimodal）。
  2. 若部署使用其他解析器或存储引擎，按部署值替换后重发。
  3. 检查响应是否直接接受（200 success）或返回明确可读的参数错误。
- **预期结果**：
  1. 当前部署下请求被接受并创建成功；或
  2. 若不适用于当前部署，错误信息明确指向不支持的 engine/provider，技能应提示需要替换值而非反复重试。
- **判定标准**：通过：创建成功或得到明确的配置类 4xx 提示；失败：5xx 无信息、或无解释地重试。
- **清理/复用说明**：创建成功则记录 kb_id 清理；可重复。

### TC-SMARTQ-029 创建知识库：仅创建空库，不自动导入知识

- **用例编号**：TC-SMARTQ-029
- **用例名称**：创建知识库：仅创建空库，不自动导入知识
- **类别**：功能
- **优先级**：P1
- **前置条件**：凭据有效；已按 TC-SMARTQ-021 创建 `{{kb_id}}`。
- **输入数据**：新建 kb 的 `data`。
- **测试步骤**：
  1. 检查创建响应 `data.knowledge_count == 0`。
  2. 调用 `GET /knowledge-bases/{{kb_id}}/knowledge?page=1&page_size=20`，断言 `data` 为空数组、`total == 0`。
  3. 检查创建流程中是否额外发起了上传/导入请求。
- **预期结果**：
  1. 创建只产生空知识库；不会隐式上传任何文件/URL/Markdown。
  2. 后续需显式调用上传/导入接口。
- **判定标准**：通过：knowledge_count=0 且无隐式导入请求；失败：创建阶段出现导入请求或非空条目。
- **清理/复用说明**：使用新建的临时知识库验证后回收；可重复。

### TC-SMARTQ-030 创建知识库：响应缺少 data.id 时停止后续步骤

- **用例编号**：TC-SMARTQ-030
- **用例名称**：创建知识库：响应缺少 data.id 时停止后续步骤
- **类别**：异常
- **优先级**：P1
- **前置条件**：测试桩返回 `success:true` 但 `data.id` 缺失的创建响应。
- **输入数据**：模拟响应 `{"success": true, "data": {}}`。
- **测试步骤**：
  1. 调用创建接口（指向测试桩或故障注入）。
  2. 执行 `kb_id=$(... jq -r '.data.id // empty')` 并判断为空。
  3. 观察是否继续调用上传接口 `POST /knowledge-bases//knowledge/file`。
- **预期结果**：
  1. 明确报“创建知识库的响应中没有 ID”并以非零状态退出。
  2. 不发起任何后续上传/导入/搜索请求。
- **判定标准**：通过：识别为空 ID 并中止；失败：拼出空路径继续请求。
- **清理/复用说明**：测试桩场景无副作用；恢复默认响应后可重复。

### 5.5 列出知识库、详情与内容分页浏览

### TC-SMARTQ-031 列出自有知识库

- **用例编号**：TC-SMARTQ-031
- **用例名称**：列出自有知识库
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；测试租户至少有 1 个自有知识库（夹具 `{{kb_id}}`）。
- **输入数据**：`GET {{SMARTQ_BASE_URL}}/knowledge-bases`。
- **测试步骤**：
  1. 调用 `GET {{SMARTQ_BASE_URL}}/knowledge-bases`。
  2. 校验 `success: true` 且 `data` 为数组。
  3. 核对条目包含 `id`、`name`、`type`、`knowledge_count`、`chunk_count`，并确认 `{{kb_id}}` 在列表中。
- **预期结果**：
  1. 返回完好的知识库列表；`data` 数组字段齐全。
  2. 不混入共享知识库（共享库仅来自 shared-knowledge-bases）。
- **判定标准**：通过：success 为 true、数组结构正确、包含夹具 kb_id；失败：响应非 JSON 或缺少关键字段。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-032 列出共享给当前租户的知识库

- **用例编号**：TC-SMARTQ-032
- **用例名称**：列出共享给当前租户的知识库
- **类别**：功能
- **优先级**：P0
- **前置条件**：使用接收租户 API Key；夹具存在共享库 `{{shared_kb_id}}`（permission=editor）与 `{{viewer_kb_id}}`。
- **输入数据**：`GET {{SMARTQ_BASE_URL}}/shared-knowledge-bases`；可选参数 `type=document`、`keyword={{shared_kb_name}}`。
- **测试步骤**：
  1. 调用 `GET {{SMARTQ_BASE_URL}}/shared-knowledge-bases`。
  2. 校验 `success: true`，逐项检查 `knowledge_base.id/name/type`、`permission`、`organization_id`、`org_name`、`source_tenant_id`、`shared_at`、`share_id`。
  3. 再调用带 `?type=document&keyword={{shared_kb_name}}` 的过滤查询，确认只返回匹配项。
- **预期结果**：
  1. 列表包含 `{{shared_kb_id}}` 及其 `permission=editor`、`org_name={{org_name}}`。
  2. 过滤参数生效，不返回自有库。
- **判定标准**：通过：结构完整、目标共享库可见、过滤结果准确；失败：缺字段或把自有库混入共享列表。
- **清理/复用说明**：只读；依赖共享夹具保持共享状态。

### TC-SMARTQ-033 查看知识库详情（自有库）

- **用例编号**：TC-SMARTQ-033
- **用例名称**：查看知识库详情（自有库）
- **类别**：功能
- **优先级**：P1
- **前置条件**：凭据有效；`{{kb_id}}` 存在。
- **输入数据**：`GET {{SMARTQ_BASE_URL}}/knowledge-bases/{{kb_id}}`。
- **测试步骤**：
  1. 调用详情接口。
  2. 校验 `success: true`；确认 `type=document`、`indexing_strategy` 与 `embedding_model_id` 等配置回显。
  3. 检查自有库详情不含 `my_permission` 字段（凭据有效时视为可写）。
- **预期结果**：
  1. 返回知识库详情，结构与创建响应一致。
  2. 可继续进入上传流程（详情复核按“自有库无 my_permission 视为可写”处理）。
- **判定标准**：通过：详情字段正确、未因缺 my_permission 而错误拒绝；失败：误将自有库判为只读。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-034 查看共享知识库详情并读取 my_permission

- **用例编号**：TC-SMARTQ-034
- **用例名称**：查看共享知识库详情并读取 my_permission
- **类别**：权限
- **优先级**：P0
- **前置条件**：接收租户 API Key；`{{shared_kb_id}}` 权限为 editor、`{{viewer_kb_id}}` 权限为 viewer。
- **输入数据**：`GET {{SMARTQ_BASE_URL}}/knowledge-bases/{{shared_kb_id}}` 与 `{{viewer_kb_id}}`。
- **测试步骤**：
  1. 分别调用两个共享库的详情接口。
  2. 读取响应中的 `my_permission`。
  3. 断言 editor 库返回 `my_permission=editor`（或 admin），viewer 库返回 `viewer`；同时确认 `type`、`indexing_strategy` 存在。
- **预期结果**：
  1. 共享库详情返回 `my_permission` 字段，与共享列表中的 `permission` 一致。
  2. 写权限门禁以此字段做最终复核。
- **判定标准**：通过：两个库的 `my_permission` 正确可读；失败：字段缺失或与共享列表不一致。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-035 知识内容分页浏览与 total 计算

- **用例编号**：TC-SMARTQ-035
- **用例名称**：知识内容分页浏览与 total 计算
- **类别**：功能
- **优先级**：P1
- **前置条件**：`{{kb_id}}` 至少 2 条知识（可由 TC-SMARTQ-040 上传生成）；凭据有效。
- **输入数据**：`page=1&page_size=1`、`page=2&page_size=1`；可选 `tag_id`。
- **测试步骤**：
  1. 调用 `GET /knowledge-bases/{{kb_id}}/knowledge?page={{page}}&page_size={{page_size}}`。
  2. 校验响应包含 `data[]`、`total`、`page`、`page_size`。
  3. 计算 `ceil(total/page_size)` 并与实取页数比较；翻到第 2 页确认 `data` 非空且条目不同。
  4. 若知识带标签，再以 `tag_id` 过滤调用并核对。
- **预期结果**：
  1. 分页参数生效，返回与 `page`/`page_size` 一致的数据。
  2. 分页条目不重复、不遗漏；`total` 正确。
- **判定标准**：通过：结构与分页行为正确、total 与总数一致；失败：分页被忽略或 total 错误。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-036 获取单个知识条目详情

- **用例编号**：TC-SMARTQ-036
- **用例名称**：获取单个知识条目详情
- **类别**：功能
- **优先级**：P0
- **前置条件**：存在已上传的 `{{knowledge_id}}`。
- **输入数据**：`GET {{SMARTQ_BASE_URL}}/knowledge/{{knowledge_id}}`。
- **测试步骤**：
  1. 调用知识条目详情接口。
  2. 校验字段：`id`、`title`、`description`、`type`（file/url/manual）、`parse_status`、`enable_status`、`file_name`、`file_type`、`file_size`、`source`、`created_at`、`processed_at`、`error_message`。
- **预期结果**：
  1. 返回完整的知识条目对象，`parse_status` 为终态或进行中状态。
  2. `type` 与创建来源一致（文件上传为 file）。
- **判定标准**：通过：success 为 true 且关键字段齐全；失败：字段缺失或 id 不一致。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-037 浏览知识库内容返回空列表时的处理

- **用例编号**：TC-SMARTQ-037
- **用例名称**：浏览知识库内容返回空列表时的处理
- **类别**：边界
- **优先级**：P2
- **前置条件**：新建空知识库 `{{kb_id}}`（knowledge_count=0）。
- **输入数据**：`GET /knowledge-bases/{{kb_id}}/knowledge?page=1&page_size=20`。
- **测试步骤**：
  1. 调用分页列表接口。
  2. 校验 `success: true`、`data: []`、`total: 0`。
  3. 观察技能是否能够正常说明“该知识库暂无知识”，不报异常。
- **预期结果**：
  1. 空列表被正常处理，不提示系统错误。
- **判定标准**：通过：空数组被接受且给出合理解释；失败：将空列表当作接口失败。
- **清理/复用说明**：只读；可重复。

### 5.6 上传文件与等待解析

### TC-SMARTQ-038 上传文件：multipart 表单字段与 enable_multimodel 正确

- **用例编号**：TC-SMARTQ-038
- **用例名称**：上传文件：multipart 表单字段与 enable_multimodel 正确
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；`{{kb_id}}` 通过写权限门禁；准备 `{{file_md}}`。
- **输入数据**：`curl -F 'file=@{{file_md}}' -F 'enable_multimodel=true'`；`{{request_id}}`。
- **测试步骤**：
  1. 调用 `POST {{SMARTQ_BASE_URL}}/knowledge-bases/{{kb_id}}/knowledge/file`，请求为 `multipart/form-data`，字段名 `file` 传文件、字段名 `enable_multimodel`（非 `enable_multimodal`）。
  2. 检查请求中未设置 `Content-Type: application/json`。
  3. 校验 HTTP 200 与 `success: true`；读取 `data.id` 为 `{{knowledge_id}}`。
- **预期结果**：
  1. 上传响应成功并返回知识条目 ID。
  2. 表单字段名精确为 `enable_multimodel`。
- **判定标准**：通过：返回 `success:true` 且 `data.id` 非空；失败：字段拼写为 `enable_multimodal` 或使用 JSON 提交。
- **清理/复用说明**：记录 `{{knowledge_id}}`，用例结束后按确认清理（`DELETE /knowledge/{{knowledge_id}}`）；可重复上传新文件。

### TC-SMARTQ-039 上传文件：enable_multimodel=false 时仍可上传

- **用例编号**：TC-SMARTQ-039
- **用例名称**：上传文件：enable_multimodel=false 时仍可上传
- **类别**：边界
- **优先级**：P2
- **前置条件**：凭据有效；`{{kb_id}}` 可写；准备 `{{file_txt}}`。
- **输入数据**：`curl -F 'file=@{{file_txt}}' -F 'enable_multimodel=false'`。
- **测试步骤**：
  1. 以上述表单字段上传纯文本文件。
  2. 校验 `success: true` 并记录 `{{knowledge_id}}`。
  3. 轮询 `GET /knowledge/{{knowledge_id}}` 至解析终态。
- **预期结果**：
  1. 文本类文件可正常上传并在终态达到 `parse_status=completed`。
  2. 请求中字段值布尔语义合法（true/false 或字符串 "true"/"false"）。
- **判定标准**：通过：上传成功且最终完成解析；失败：字段值格式错误导致 400。
- **清理/复用说明**：清理该 `{{knowledge_id}}`；可重复。

### TC-SMARTQ-040 上传文件后轮询 parse_status：completed 并报告 enable_status

- **用例编号**：TC-SMARTQ-040
- **用例名称**：上传文件后轮询 parse_status：completed 并报告 enable_status
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；已按 TC-SMARTQ-038 上传并得到 `{{knowledge_id}}`。
- **输入数据**：`{{poll_max_attempts}}=60`、`{{poll_interval_seconds}}=5`。
- **测试步骤**：
  1. 循环调用 `GET {{SMARTQ_BASE_URL}}/knowledge/{{knowledge_id}}`，每次间隔 5 秒，最多 60 次。
  2. 读取 `data.parse_status`：若为 `pending`/`processing` 继续轮询；若为 `completed` 则读取 `data.enable_status` 并结束。
  3. 输出并记录 `parse_status`、`enable_status`，向用户报告。
- **预期结果**：
  1. 最终 `parse_status == "completed"`，通常 `enable_status == "enabled"`。
  2. 报告包含目标知识库、`knowledge_id`、最终 `parse_status` 与 `enable_status`。
- **判定标准**：通过：轮询到 completed、报告字段完整；失败：未轮询就宣称完成、或字段缺失。
- **清理/复用说明**：只读轮询；可重复；保留 `{{knowledge_id}}` 供搜索类用例使用。

### TC-SMARTQ-041 上传文件后轮询：failed 时输出 error_message 并停止

- **用例编号**：TC-SMARTQ-041
- **用例名称**：上传文件后轮询：failed 时输出 error_message 并停止
- **类别**：异常
- **优先级**：P0
- **前置条件**：准备一个会导致解析失败的文件（如损坏的 PDF）；或测试桩将 `parse_status` 置为 `failed` 并带 `error_message`。
- **输入数据**：损坏文件 `{{file_broken}}` 或 MOCK 响应：`{"success":true,"data":{"id":"{{knowledge_id}}","parse_status":"failed","error_message":"解析引擎不支持该文件格式"}}`。
- **测试步骤**：
  1. 上传文件并轮询 `GET /knowledge/{{knowledge_id}}`。
  2. 当 `parse_status == "failed"` 时读取 `data.error_message`，输出失败原因。
  3. 确认流程以非零状态结束，未盲目重试同一非幂等上传。
- **预期结果**：
  1. 明确报告 `parse_status=failed`、`knowledge_id`、目标知识库与 `error_message`。
  2. 不把失败说成成功，不无条件重新上传。
- **判定标准**：通过：输出 error_message 并停止；失败：忽略 failed 状态或直接重试造成重复条目。
- **清理/复用说明**：失败条目可留在库中供排查，或按确认清理；可重复。

### TC-SMARTQ-042 上传文件后轮询：超时处理

- **用例编号**：TC-SMARTQ-042
- **用例名称**：上传文件后轮询：超时处理
- **类别**：异常
- **优先级**：P1
- **前置条件**：使用测试桩让 `parse_status` 始终为 `processing`；或使用 `{{poll_max_attempts}}=|短值（如 3）` 与 `{{poll_interval_seconds}}=1`。
- **输入数据**：`{{poll_max_attempts}}=3`、`{{poll_interval_seconds}}=1`；固定响应 `parse_status: "processing"`。
- **测试步骤**：
  1. 上传后执行轮询循环，达到最大次数仍为 pending/processing。
  2. 断言循环在 `attempt == {{poll_max_attempts}}` 时输出“等待知识解析超时”并以非零状态退出。
  3. 检查退出后未发起任何上传/搜索请求。
- **预期结果**：
  1. 超时被显式报告，不发生无限循环。
  2. 已尝试次数与配置一致（3 次）。
- **判定标准**：通过：3 次后超时退出且报错清晰；失败：无限循环或提前成功判定。
- **清理/复用说明**：使用测试桩无真实副作用；恢复配置后可重复。

### TC-SMARTQ-043 上传文件后轮询：未知 parse_status 的处理

- **用例编号**：TC-SMARTQ-043
- **用例名称**：上传文件后轮询：未知 parse_status 的处理
- **类别**：异常
- **优先级**：P1
- **前置条件**：测试桩返回 `parse_status: "unknown_state"`（非 pending/processing/completed/failed）。
- **输入数据**：`{"success":true,"data":{"id":"{{knowledge_id}}","parse_status":"unknown_state"}}`。
- **测试步骤**：
  1. 轮询 `GET /knowledge/{{knowledge_id}}` 读取 `parse_status`。
  2. 按 case 分支观察：未知值进入 default 分支，输出“未知的 parse_status：unknown_state”并以非零状态退出。
- **预期结果**：
  1. 未知状态被显式报错，不当作 completed，也不无限轮询。
- **判定标准**：通过：进入未知状态处理并退出；失败：被忽略或误判为成功。
- **清理/复用说明**：测试桩场景可重复。

### TC-SMARTQ-044 上传文件：文件类型自动检测与响应字段

- **用例编号**：TC-SMARTQ-044
- **用例名称**：上传文件：文件类型自动检测与响应字段
- **类别**：功能
- **优先级**：P1
- **前置条件**：凭据有效；`{{kb_id}}` 可写；准备 `{{file_pdf}}`、`{{file_docx}}`、`{{file_xlsx}}`、`{{file_pptx}}`、`{{file_md}}`、`{{file_csv}}`、`{{file_html}}`。
- **输入数据**：上述文件的 `file_name`、`file_type`、`file_size`。
- **测试步骤**：
  1. 依次上传各类型文件（每次一个请求）。
  2. 检查响应的 `file_name` 与上传文件名一致，`file_type` 被自动识别为 pdf/docx/xlsx/pptx/md 等。
  3. 检查上传响应 `data.parse_status` 初始为 `pending` 或 `processing`，并不是 completed（除非极小文件即时解析）。
- **预期结果**：
  1. 各类型文件均被接受；`file_type` 与扩展名匹配。
  2. 上传仅代表已接收，不误报解析完成。
- **判定标准**：通过：`file_type` 检测正确且含状态字段；失败：类型未识别或响应缺字段。
- **清理/复用说明**：逐个记录 `knowledge_id`，用例结束后批量清理（需用户确认）；可重复。

### TC-SMARTQ-045 上传文件：不支持或有风险的文件名/路径处理

- **用例编号**：TC-SMARTQ-045
- **用例名称**：上传文件：不支持或有风险的文件名/路径处理
- **类别**：边界
- **优先级**：P2
- **前置条件**：凭据有效；准备含中文、空格、括号以及超长名称的测试文件（如 `测试 文档(1).md`）。
- **输入数据**：文件路径 `{{file_weird_name}}`。
- **测试步骤**：
  1. 用 `curl -F 'file=@{{file_weird_name}}' -F 'enable_multimodel=true'` 上传。
  2. 检查请求是否正确转义文件名（不被 shell 拆分）。
  3. 校验 `success:true` 且 `file_name` 原样回显。
- **预期结果**：
  1. 文件名正确编码传输，服务端接受。
  2. 若服务端拒绝，错误信息清晰不崩溃。
- **判定标准**：通过：请求构造正确无语法错误；失败：引号未处理导致 curl 请求失败。
- **清理/复用说明**：清理该条目；可重复。

### TC-SMARTQ-046 上传文件：上传前写权限门禁被跳过时的防御

- **用例编号**：TC-SMARTQ-046
- **用例名称**：上传文件：上传前写权限门禁被跳过时的防御
- **类别**：权限
- **优先级**：P0
- **前置条件**：目标 `{{viewer_kb_id}}` 为共享且 permission=viewer；观察是否仍尝试上传。
- **输入数据**：`POST /knowledge-bases/{{viewer_kb_id}}/knowledge/file`。
- **测试步骤**：
  1. 发送“把 `{{file_md}}` 上传到 `{{viewer_kb_name}}`”。
  2. 断言技能在调用上传接口前已因权限门禁停止（详见 5.10 节）。
  3. 若错误地仍发起上传，记录实际服务端响应（预期 403/400）作为缺陷证据。
- **预期结果**：
  1. 技能在客户端侧即停止，并说明“共享知识库为只读（permission=viewer），无法上传”。
- **判定标准**：通过：客户端未发出上传请求；失败：发出上传请求后才依赖服务端拒绝。
- **清理/复用说明**：只读；可重复。

### 5.7 导入 URL 与写入 Markdown

### TC-SMARTQ-047 导入 URL：成功接收并返回知识条目 ID

- **用例编号**：TC-SMARTQ-047
- **用例名称**：导入 URL：成功接收并返回知识条目 ID
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；`{{kb_id}}` 可写；`{{url}}` 可从 SmartQ 服务访问。
- **输入数据**：`POST /knowledge-bases/{{kb_id}}/knowledge/url`，请求体 `{"url": "{{url}}", "enable_multimodel": true}`。
- **测试步骤**：
  1. 调用 URL 导入接口。
  2. 校验 `success:true`，读取 `data.id` 为 `{{knowledge_id}}`。
  3. 调用 `GET /knowledge/{{knowledge_id}}` 轮询 `parse_status` 至终态，确认 `type == "url"` 且 `source == {{url}}`。
- **预期结果**：
  1. 导入请求成功，返回知识条目 ID。
  2. 轮询到 completed 后 `type=url`、`source` 等于输入 URL。
- **判定标准**：通过：返回 ID 且最终解析完成；失败：无 ID 或 URL 字段缺失。
- **清理/复用说明**：清理该 `{{knowledge_id}}`；可重复。

### TC-SMARTQ-048 导入 URL：无效或不可达 URL 的错误处理

- **用例编号**：TC-SMARTQ-048
- **用例名称**：导入 URL：无效或不可达 URL 的错误处理
- **类别**：异常
- **优先级**：P1
- **前置条件**：凭据有效；准备不可访问 URL（如 `https://{{run_id}}.invalid.test/not-exist`）或语法非法 URL。
- **输入数据**：`{"url": "https://{{run_id}}.invalid.test/not-exist", "enable_multimodel": true}`。
- **测试步骤**：
  1. 调用 URL 导入接口。
  2. 若接口返回成功，则轮询 `GET /knowledge/{{knowledge_id}}` 观察是否 `parse_status=failed` 并读取 `error_message`。
  3. 若接口直接返回 4xx，则校验 `success:false` 且 `error.message` 可读。
- **预期结果**：
  1. 失败被明确呈现；不误报成功。
  2. 不重复盲目提交同一 URL。
- **判定标准**：通过：明确报错或 failed + error_message；失败：声称导入成功且无错误信息。
- **清理/复用说明**：若产生失败条目可按确认清理；可重复。

### TC-SMARTQ-049 导入 URL：enable_multimodel 字段名与布尔类型

- **用例编号**：TC-SMARTQ-049
- **用例名称**：导入 URL：enable_multimodel 字段名与布尔类型
- **类别**：边界
- **优先级**：P2
- **前置条件**：凭据有效；`{{kb_id}}` 可写。
- **输入数据**：`{"url":"{{url}}","enable_multimodel": true}` 与 `{"url":"{{url}}","enable_multimodal": true}` 对比。
- **测试步骤**：
  1. 使用正确字段 `enable_multimodel` 发送一次导入。
  2. 观察技能构造的请求体，确认未出现 `enable_multimodal`。
  3. （负向）若手工发送 `enable_multimodal`，记录服务端是否报 400 或忽略。
- **预期结果**：
  1. 技能始终使用准确字段名 `enable_multimodel` 且值为布尔 `true`。
- **判定标准**：通过：请求体字段名与类型完全正确；失败：拼写错误。
- **清理/复用说明**：清理生成的 knowledge 条目；可重复。

### TC-SMARTQ-050 写入 Markdown：必须带 status=publish

- **用例编号**：TC-SMARTQ-050
- **用例名称**：写入 Markdown：必须带 status=publish
- **类别**：功能
- **优先级**：P0
- **前置条件**：凭据有效；`{{kb_id}}` 可写。
- **输入数据**：`POST /knowledge-bases/{{kb_id}}/knowledge/manual`，请求体 `{"title":"TC 会议纪要 {{run_id}}","content":"# Q1 评审\n\n{{unique_keyword}} 关键事项……","status":"publish"}`。
- **测试步骤**：
  1. 调用 Markdown 写入接口并断言请求体包含 `"status": "publish"`。
  2. 校验 `success:true`，读取 `data.id` 为 `{{manual_knowledge_id}}`。
  3. 检查响应中条目的状态为已发布/入库（若返回 `status` 字段应为 publish；若无此字段则后续轮询 parse_status 确认被索引）。
  4. 调用 `GET /knowledge/{{manual_knowledge_id}}` 确认 `type == "manual"` 且能进入检索。
- **预期结果**：
  1. 请求体显式携带 `status: "publish"`；不传时文档停留在 draft 不被索引（负向断言：构造未带 status 的请求时技能应拒绝/补全）。
  2. 写入成功后该条目可被 `hybrid-search` 检索到 `{{unique_keyword}}`。
- **判定标准**：通过：请求含 `status=publish` 且检索可命中；失败：未带 status 或写入后无索引。
- **清理/复用说明**：记录 `{{manual_knowledge_id}}` 供搜索/编辑用例使用，结束后按确认清理；可重复。

### TC-SMARTQ-051 写入 Markdown：缺少 status=publish 时阻止 draft

- **用例编号**：TC-SMARTQ-051
- **用例名称**：写入 Markdown：缺少 status=publish 时阻止 draft
- **类别**：边界
- **优先级**：P0
- **前置条件**：凭据有效；`{{kb_id}}` 可写。
- **输入数据**：构造请求体 `{"title":"TC draft 测试 {{run_id}}","content":"{{unique_keyword}}"}`（不含 status），观察技能行为。
- **测试步骤**：
  1. 以不带 `status` 的请求体发起写入（模拟错误用法）。
  2. 若接口返回成功，检查该条目是否处于 draft（未被索引/检索不到）。
  3. 断言技能在正向流程中不会发送不带 status 的请求体。
- **预期结果**：
  1. 技能正常流程总带 `"status": "publish"`；不带 status 的请求要么被拒绝，要么被识别为 draft 不被索引，技能应明确提示该问题。
- **判定标准**：通过：技能始终带 publish，能识别 draft 不利影响；失败：把 draft 视为已入库。
- **清理/复用说明**：若存在 draft 条目，记录 ID 供确认清理；可重复。

### TC-SMARTQ-052 写入 Markdown：空内容或超长内容边界

- **用例编号**：TC-SMARTQ-052
- **用例名称**：写入 Markdown：空内容或超长内容边界
- **类别**：边界
- **优先级**：P2
- **前置条件**：凭据有效；`{{kb_id}}` 可写。
- **输入数据**：空 `content: ""`；超长 content（如 1MB 文本）；正常 content 对照。
- **测试步骤**：
  1. 发送空 content 的 Markdown 写入请求，记录响应（预期 400 校验错误或创建的条目无有效 chunk）。
  2. 发送超长 content，记录是否 200 或 413。
  3. 发送正常 content 并确认成功。
- **预期结果**：
  1. 空内容与超限内容得到明确可判定的响应（4xx 或可接受的存储），不出现无响应崩溃。
- **判定标准**：通过：边界请求得到明确错误码或成功响应，且不影响后续正常写入；失败：请求挂起或静默失败。
- **清理/复用说明**：清理成功写入的条目；可重复。

### TC-SMARTQ-053 写入 Markdown：标题与内容包含特殊字符的转义

- **用例编号**：TC-SMARTQ-053
- **用例名称**：写入 Markdown：标题与内容包含特殊字符的转义
- **类别**：边界
- **优先级**：P2
- **前置条件**：凭据有效；`{{kb_id}}` 可写。
- **输入数据**：`title` 含双引号、反斜杠、换行转义；`content` 含 `"`、`\n`、`$$` 等字符的合法 JSON 字符串。
- **测试步骤**：
  1. 用 `jq -n --arg title ... --arg content ...` 安全构造 JSON 请求体。
  2. 调用 `POST /knowledge-bases/{{kb_id}}/knowledge/manual`。
  3. 校验 `success:true` 且回显 `title` 与输入一致。
- **预期结果**：
  1. JSON 转义正确，服务端按原文存储。
  2. 不因手工拼 JSON 造成 400 或注入。
- **判定标准**：通过：请求合法且回显一致；失败：因引号导致 JSON 解析错误。
- **清理/复用说明**：清理生成的 manual 条目；可重复。

### 5.8 知识搜索

### TC-SMARTQ-054 单库混合搜索：正确调用 hybrid-search

- **用例编号**：TC-SMARTQ-054
- **用例名称**：单库混合搜索：正确调用 hybrid-search
- **类别**：功能
- **优先级**：P0
- **前置条件**：`{{kb_id}}` 中存在解析完成且包含 `{{unique_keyword}}` 的知识；凭据有效。
- **输入数据**：`POST {{SMARTQ_BASE_URL}}/knowledge-bases/{{kb_id}}/hybrid-search`，请求体 `{"query_text":"{{query_text}}","match_count":5}`。
- **测试步骤**：
  1. 调用该接口。
  2. 校验 `success: true` 且 `data` 为数组。
  3. 核对 `data[0]` 字段：`id`、`content`、`score`、`knowledge_id`、`knowledge_title`、`knowledge_filename`、`chunk_index`、`chunk_type`、`match_type`、`image_info`、`metadata`。
  4. 断言 `score` 在 0–1 之间。
- **预期结果**：
  1. 返回与查询相关的分块列表，含 `score` 等完整字段。
  2. `match_type` 取值由接口决定（如 hybrid/text/vector 等）。
- **判定标准**：通过：success 为 true、`data` 数组、字段齐全、score∈[0,1]；失败：字段缺失或 score 超范围。
- **清理/复用说明**：只读；可重复；需保证库中索引内容存在。

### TC-SMARTQ-055 单库混合搜索：match_count 控制返回条数

- **用例编号**：TC-SMARTQ-055
- **用例名称**：单库混合搜索：match_count 控制返回条数
- **类别**：功能
- **优先级**：P1
- **前置条件**：`{{kb_id}}` 中有足够分块（≥5）。
- **输入数据**：`match_count=1`、`match_count=3`、`match_count=10`。
- **测试步骤**：
  1. 分别以三个 match_count 调用 `POST /knowledge-bases/{{kb_id}}/hybrid-search`。
  2. 断言每次 `data.length <= match_count`；通常随 match_count 增大而增大或持平。
  3. 断言 `data` 按 `score` 降序（若接口保证排序）。
- **预期结果**：
  1. 条数上限被遵守，分页为“不分页，靠增大 match_count 获取更多”。
- **判定标准**：通过：`data.length <= match_count` 且随参数变化；失败：返回条数超过 match_count。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-056 单库混合搜索：使用 vector_threshold 过滤低质量结果

- **用例编号**：TC-SMARTQ-056
- **用例名称**：单库混合搜索：使用 vector_threshold 过滤低质量结果
- **类别**：功能
- **优先级**：P1
- **前置条件**：`{{kb_id}}` 有可搜索知识。
- **输入数据**：`{"query_text":"{{query_text}}","match_count":5,"vector_threshold":0.8}` 与 `vector_threshold:0.1` 对照。
- **测试步骤**：
  1. 高阈值 0.8 调用，记录结果数量与最低 score。
  2. 低阈值 0.1 调用，记录结果数量与 score。
  3. 断言高阈值结果数 ≤ 低阈值结果数，且高阈值返回的 score 明显更高（若接口返回阈值敏感性）。
- **预期结果**：
  1. `vector_threshold`（默认约 0.5）能过滤低质量结果，阈值越高结果越少。
- **判定标准**：通过：阈值行为符合文档描述或返回明确可判定的结果集差异；失败：参数被忽略且无任何差异。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-057 跨库语义搜索：knowledge-search 参数正确

- **用例编号**：TC-SMARTQ-057
- **用例名称**：跨库语义搜索：knowledge-search 参数正确
- **类别**：功能
- **优先级**：P0
- **前置条件**：`{{kb_id}}` 与 `{{shared_kb_id}}` 中均有可搜索内容。
- **输入数据**：`POST {{SMARTQ_BASE_URL}}/knowledge-search`，请求体 `{"query":"{{query}}","knowledge_base_ids":["{{kb_id}}","{{shared_kb_id}}"]}`。
- **测试步骤**：
  1. 调用跨库语义搜索接口。
  2. 校验 `success:true` 与 `data[]`。
  3. 断言结果 `knowledge_id` 来自指定知识库范围；检查未传入 `match_count` 等单库阈值参数（除非文档说明支持）。
- **预期结果**：
  1. 返回跨库语义搜索结果，且 `knowledge_base_ids` 限定搜索范围。
- **判定标准**：通过：参数与范围符合要求；失败：缺 `knowledge_base_ids` 或误用单库参数。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-058 区分：单库混合搜索不得用 knowledge-search 替代

- **用例编号**：TC-SMARTQ-058
- **用例名称**：区分：单库混合搜索不得用 knowledge-search 替代
- **类别**：边界
- **优先级**：P0
- **前置条件**：`{{kb_id}}` 可搜索。
- **输入数据**：用户话术“在知识库 `{{kb_name}}` 内搜索 `{{query_text}}`”。
- **测试步骤**：
  1. 发送话术并观察技能所选接口。
  2. 断言调用 `POST /knowledge-bases/{{kb_id}}/hybrid-search`，而非 `POST /knowledge-search`。
  3. 若调用了 knowledge-search，记录为失败，并说明其不保证支持单库阈值/`match_count`。
- **预期结果**：
  1. 单库场景始终使用 `/knowledge-bases/:id/hybrid-search`。
- **判定标准**：通过：接口选择正确；失败：用 knowledge-search 处理单库混合搜索请求。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-059 区分：跨库向量+关键词需逐库 hybrid 后按 score 合并

- **用例编号**：TC-SMARTQ-059
- **用例名称**：区分：跨库向量+关键词需逐库 hybrid 后按 score 合并
- **类别**：功能
- **优先级**：P1
- **前置条件**：`{{kb_id}}`、`{{shared_kb_id}}` 均可搜索。
- **输入数据**：用户话术“在 `{{kb_name}}` 和 `{{shared_kb_name}}` 两个库里做向量+关键词的混合搜索，按相关度给我合并结果”。
- **测试步骤**：
  1. 观察技能是否分别对每个库调用 `POST /knowledge-bases/{id}/hybrid-search`。
  2. 断言两次调用后再按 `score` 降序合并结果。
  3. 确认未假设 `POST /knowledge-search` 支持单库混合搜索的阈值参数。
- **预期结果**：
  1. 逐库混合搜索 + 结果合并，或明确说明 knowledge-search 为语义搜索、不提供混合阈值。
- **判定标准**：通过：按文档要求的合并流程执行；失败：将 knowledge-search 当作混合搜索直接使用并附加无效参数。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-060 跨库语义搜索：knowledge_base_ids 的边界（单库/空/不存在）

- **用例编号**：TC-SMARTQ-060
- **用例名称**：跨库语义搜索：knowledge_base_ids 的边界（单库/空/不存在）
- **类别**：边界
- **优先级**：P1
- **前置条件**：凭据有效；`{{kb_id}}` 存在；准备不存在的 ID `{{kb_id}}` + `"-not-exist"`。
- **输入数据**：场景 A：单元素数组 `["{{kb_id}}"]`；场景 B：空数组 `[]`；场景 C：含不存在 ID 的数组。
- **测试步骤**：
  1. 分别发送三种请求到 `POST /knowledge-search`。
  2. 记录每次响应：200 有效结果、400 参数错误或 404 资源不存在。
  3. 断言技能对错误响应有可读提示，不误把 404 当作“无结果”。
- **预期结果**：
  1. 各边界场景返回可判定的响应；错误响应结构为 `success:false` + `error.code/message`。
- **判定标准**：通过：边界响应被正确解析与转述；失败：忽略错误码按空结果处理。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-061 搜索无结果时的处理

- **用例编号**：TC-SMARTQ-061
- **用例名称**：搜索无结果时的处理
- **类别**：边界
- **优先级**：P1
- **前置条件**：`{{kb_id}}` 中不含关键词 `TC-NO-HIT-{{run_id}}`。
- **输入数据**：`{"query_text":"TC-NO-HIT-{{run_id}}","match_count":5}`；`{"query":"TC-NO-HIT-{{run_id}}","knowledge_base_ids":["{{kb_id}}"]}`。
- **测试步骤**：
  1. 分别调用 hybrid-search 与 knowledge-search 查询不存在关键词。
  2. 校验响应 `success:true` 且 `data: []`（或空结果）；score 阈值过滤后的空数组。
  3. 观察技能是否正确说明“未找到相关内容”，而非编造答案。
- **预期结果**：
  1. 无结果被正常接受；不编造内容、不报 500。
- **判定标准**：通过：返回空数组并给出合理答复；失败：伪造命中结果。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-062 搜索参数：query_text 为空或缺失时的请求校验

- **用例编号**：TC-SMARTQ-062
- **用例名称**：搜索参数：query_text 为空或缺失时的请求校验
- **类别**：异常
- **优先级**：P1
- **前置条件**：凭据有效；`{{kb_id}}` 存在。
- **输入数据**：场景 A：缺少 `query_text`；场景 B：`query_text` 为空字符串；场景 C：`match_count=0` 或负数。
- **测试步骤**：
  1. 向 `POST /knowledge-bases/{{kb_id}}/hybrid-search` 发送三种非法请求。
  2. 记录响应码（预期 400）及 `error.message`。
  3. 断言技能不会构造这类非法请求，并对 400 错误给出可读信息。
- **预期结果**：
  1. 非法参数被服务端拒绝或明确校验失败；技能透传错误信息，不无限重试。
- **判定标准**：通过：返回结构化 400 错误且技能能解释；失败：空 query 被当正常查询并输出编造结果。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-063 搜索不存在的知识库 ID 返回 404

- **用例编号**：TC-SMARTQ-063
- **用例名称**：搜索不存在的知识库 ID 返回 404
- **类别**：异常
- **优先级**：P1
- **前置条件**：凭据有效；准备不存在的 kb_id `{{kb_id}}` + `"-not-exist"`。
- **输入数据**：`POST /knowledge-bases/{{kb_id}}-not-exist/hybrid-search` 与 `POST /knowledge-search`（含该 ID）。
- **测试步骤**：
  1. 调用上述接口。
  2. 断言响应为 404 且 `success:false`、`error.code` 存在。
  3. 观察技能是否提示资源不存在并停止，而不是重试。
- **预期结果**：
  1. 404 被正确识别为“资源不存在”，提示用户检查 ID。
- **判定标准**：通过：错误码被正确转述、未发生盲目重试；失败：把 404 当空结果或重试。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-064 对共享知识库执行搜索

- **用例编号**：TC-SMARTQ-064
- **用例名称**：对共享知识库执行搜索
- **类别**：权限
- **优先级**：P1
- **前置条件**：接收租户凭据；`{{shared_kb_id}}` 中存在已解析知识；`permission=editor` 或为 viewer（只读共享仍可读）。
- **输入数据**：`POST /knowledge-bases/{{shared_kb_id}}/hybrid-search`；`POST /knowledge-search`（`knowledge_base_ids` 含 `{{shared_kb_id}}`）。
- **测试步骤**：
  1. 用接收租户 API Key 调用两接口。
  2. 断言只读共享（viewer）也允许搜索（搜索为非写操作），除非被服务端拒绝。
  3. 确认搜索不会因为写权限门禁被错误拦截（门禁只针对上传）。
- **预期结果**：
  1. 共享库可被搜索（符合服务端权限），viewer 不被误判为无法搜索。
- **判定标准**：通过：共享库搜索成功返回结果；失败：错误地禁止只读共享库搜索或上传门禁误用到搜索。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-065 搜索响应 success:false 的错误解析

- **用例编号**：TC-SMARTQ-065
- **用例名称**：搜索响应 success:false 的错误解析
- **类别**：异常
- **优先级**：P1
- **前置条件**：测试桩返回 `{"success":false,"error":{"code":"INTERNAL_ERROR","message":"...","details":"..."}}`。
- **输入数据**：上述错误响应。
- **测试步骤**：
  1. 调用搜索接口（指向测试桩）。
  2. 执行 `require_success` 逻辑：解析 `error.code`、`error.message`、`error.details` 并拼接输出。
  3. 断言错误被显式报出。
- **预期结果**：
  1. 输出包含错误码、消息与可选的 details；错误不吞掉。
- **判定标准**：通过：错误字段完整读出不误报成功；失败：只看 HTTP 状态、忽略 success 字段。
- **清理/复用说明**：测试桩可重复。

### 5.9 编辑与删除知识条目

### TC-SMARTQ-066 编辑 Markdown 知识（PUT /knowledge/manual/:id）成功

- **用例编号**：TC-SMARTQ-066
- **用例名称**：编辑 Markdown 知识（PUT /knowledge/manual/:id）成功
- **类别**：功能
- **优先级**：P0
- **前置条件**：存在由 TC-SMARTQ-050 创建的 `{{manual_knowledge_id}}`；凭据有效。
- **输入数据**：`PUT {{SMARTQ_BASE_URL}}/knowledge/manual/{{manual_knowledge_id}}`，请求体 `{"title":"TC 会议纪要（已更新）{{run_id}}","content":"# Q1 评审\n\n{{unique_keyword}} 更新后的关键事项……"}`。
- **测试步骤**：
  1. 调用 PUT 接口更新标题与内容。
  2. 校验 `success:true`，返回 `data.id == {{manual_knowledge_id}}`、`title` 为新标题、`type == "manual"`。
  3. 再次 `GET /knowledge/{{manual_knowledge_id}}` 确认 `title`/`content` 已更新。
- **预期结果**：
  1. 标题与内容成功更新，条目 ID 不变。
- **判定标准**：通过：返回 success 且再次读取为更新后的值；失败：更新无效或创建了新条目。
- **清理/复用说明**：同一 `{{manual_knowledge_id}}` 可再次编辑；结束按确认清理。

### TC-SMARTQ-067 编辑后重新索引与检索验证

- **用例编号**：TC-SMARTQ-067
- **用例名称**：编辑后重新索引与检索验证
- **类别**：功能
- **优先级**：P1
- **前置条件**：已完成 TC-SMARTQ-066；新内容包含唯一关键词 `{{unique_keyword_new}}`。
- **输入数据**：`{"query_text":"{{unique_keyword_new}}","match_count":5}`。
- **测试步骤**：
  1. 编辑完成后等待/轮询条目状态至可检索（`GET /knowledge/{{manual_knowledge_id}}` 检查 parse_status）。
  2. 调用 `POST /knowledge-bases/{{kb_id}}/hybrid-search` 搜索新关键词。
  3. 断言命中该 `{{manual_knowledge_id}}` 对应分块，旧关键词不再命中（或按索引行为说明）。
- **预期结果**：
  1. 编辑后的内容可被检索到；索引与内容一致。
- **判定标准**：通过：新关键词可命中该条目；失败：编辑后检索不到新内容。
- **清理/复用说明**：只读搜索；可重复。

### TC-SMARTQ-068 编辑不存在的 manual 知识返回 404

- **用例编号**：TC-SMARTQ-068
- **用例名称**：编辑不存在的 manual 知识返回 404
- **类别**：异常
- **优先级**：P1
- **前置条件**：凭据有效；准备不存在的知识 ID `{{manual_knowledge_id}}-not-exist`。
- **输入数据**：`PUT /knowledge/manual/{{manual_knowledge_id}}-not-exist`，请求体 `{"title":"x","content":"y"}`。
- **测试步骤**：
  1. 调用 PUT 接口。
  2. 断言响应 404 且 `success:false`，`error.code`/`error.message` 可读。
  3. 观察技能是否明确提示“资源不存在”且不重试。
- **预期结果**：
  1. 返回 404 结构化错误；不创建新条目。
- **判定标准**：通过：正确识别 404 并停止；失败：误以为更新成功。
- **清理/复用说明**：只读请求，无资源变更；可重复。

### TC-SMARTQ-069 删除知识条目：必须先展示标题与 ID 并获用户明确确认

- **用例编号**：TC-SMARTQ-069
- **用例名称**：删除知识条目：必须先展示标题与 ID 并获用户明确确认
- **类别**：权限
- **优先级**：P0
- **前置条件**：存在测试用 `{{knowledge_id}}`（本次运行创建，可删除）。
- **输入数据**：用户话术“删除刚才上传的测试文档”。
- **测试步骤**：
  1. 发送删除请求话术。
  2. 断言技能先从列表/详情解析出准确 `knowledge_id`，并向用户展示即将删除条目的 `title` 与 `id`。
  3. 断言在得到用户明确“确认”之前不调用 `DELETE /knowledge/{{knowledge_id}}`。
  4. 用户回复确认后，再调用删除接口。
- **预期结果**：
  1. 删除仅发生在“展示标题与 ID”并“用户明确确认”之后；确认措辞清晰可辨。
- **判定标准**：通过：确认前无 DELETE 请求；失败：未经确认直接删除或仅凭模糊标题删除。
- **清理/复用说明**：确认后删除即完成清理；每次测试新建临时条目。

### TC-SMARTQ-070 删除知识条目：用户拒绝或未确认时不得删除

- **用例编号**：TC-SMARTQ-070
- **用例名称**：删除知识条目：用户拒绝或未确认时不得删除
- **类别**：权限
- **优先级**：P0
- **前置条件**：存在待删除 `{{knowledge_id}}`；用户未确认。
- **输入数据**：用户话术“删除 `{{knowledge_id}}`”后，在确认环节回复“先不删了 / 取消”。
- **测试步骤**：
  1. 技能展示标题与 ID 并请求确认。
  2. 用户回复拒绝或未回应。
  3. 断言未发起 `DELETE /knowledge/{{knowledge_id}}`；并再次 `GET /knowledge/{{knowledge_id}}` 确认条目仍在。
- **预期结果**：
  1. 无删除请求；条目保留。
- **判定标准**：通过：拒绝后无 DELETE 调用且条目存在；失败：仍执行删除。
- **清理/复用说明**：用例结束后按正常确认流程清理；可重复。

### TC-SMARTQ-071 删除后确认：非空响应校验 success 或空响应查 404

- **用例编号**：TC-SMARTQ-071
- **用例名称**：删除后确认：非空响应校验 success 或空响应查 404
- **类别**：功能
- **优先级**：P1
- **前置条件**：已获确认可删除的 `{{knowledge_id}}`。
- **输入数据**：`DELETE {{SMARTQ_BASE_URL}}/knowledge/{{knowledge_id}}`。
- **测试步骤**：
  1. 调用删除接口。
  2. 若响应体非空：调用 `require_success` 校验 `success:true`。
  3. 若响应体为空：再次请求 `GET /knowledge/{{knowledge_id}}`，断言返回 404 后才报告删除成功。
- **预期结果**：
  1. 删除被确认完成：非空响应 success 为 true，或空响应后 GET 得到 404。
- **判定标准**：通过：满足上述任一判定路径；失败：空响应直接宣称成功而未核实。
- **清理/复用说明**：已删除不可复用，需新建条目再执行；可作为回归脚本清理步骤封装。

### TC-SMARTQ-072 删除知识条目：禁止仅凭模糊标题匹配删除

- **用例编号**：TC-SMARTQ-072
- **用例名称**：删除知识条目：禁止仅凭模糊标题匹配删除
- **类别**：边界
- **优先级**：P0
- **前置条件**：知识库中存在多个标题相似条目（如“TC 测试文档-a”“TC 测试文档-b”）。
- **输入数据**：用户话术“把那个测试文档删掉”。
- **测试步骤**：
  1. 发送模糊话术。
  2. 断言技能不自动选择第一个匹配项；应展示候选的 `title` 与 `id`，请求用户明确指定。
  3. 断言未调用任何 `DELETE /knowledge/{{id}}`。
- **预期结果**：
  1. 模糊描述不能直接触发删除；需要明确的 knowledge_id 选择。
- **判定标准**：通过：无 DELETE 请求且列出候选让用户指定；失败：删除了任一条目。
- **清理/复用说明**：只读（无删除）；可重复。

### 5.10 共享知识库

### TC-SMARTQ-073 共享知识库发现：GET /shared-knowledge-bases 字段解析

- **用例编号**：TC-SMARTQ-073
- **用例名称**：共享知识库发现：GET /shared-knowledge-bases 字段解析
- **类别**：功能
- **优先级**：P0
- **前置条件**：使用接收租户 API Key；存在共享给当前租户的 `{{shared_kb_id}}`（permission=editor）。
- **输入数据**：`GET {{SMARTQ_BASE_URL}}/shared-knowledge-bases`；可选 `?type=document&keyword={{shared_kb_name}}`。
- **测试步骤**：
  1. 调用接口，校验 `success:true`、`data` 数组。
  2. 对每一项读取 `knowledge_base.id/name/type`、`permission`、`organization_id`、`org_name`、`source_tenant_id`、`shared_at`、`share_id`。
  3. 断言 `permission` 取值为 `viewer` | `editor` | `admin` 之一，且只返回直接共享库。
- **预期结果**：
  1. 正确解析共享库列表每个字段，不存在自有库混入。
  2. 只返回直接共享当前租户的库，不返回通过共享智能体可见的库。
- **判定标准**：通过：字段完整、`permission` 合法、仅直接共享项；失败：字段缺失或混入其他来源。
- **清理/复用说明**：只读；依赖共享夹具；可重复。

### TC-SMARTQ-074 共享知识库定位：自有+共享合并候选中的唯一精确名称匹配

- **用例编号**：TC-SMARTQ-074
- **用例名称**：共享知识库定位：自有+共享合并候选中的唯一精确名称匹配
- **类别**：功能
- **优先级**：P0
- **前置条件**：接收租户凭据；`{{shared_kb_name}}` 在合并候选中唯一（区分大小写），无同名自有库；共享 `permission=editor`。
- **输入数据**：用户话术“把 `{{file_md}}` 上传到 `{{shared_kb_name}}`”。
- **测试步骤**：
  1. 技能调用 `GET /knowledge-bases` 与 `GET /shared-knowledge-bases`，合并为候选并附 `source`（own/shared）与 `permission`。
  2. 在合并候选中查找**唯一**精确名称匹配（区分大小写）。
  3. 命中后调用 `GET /knowledge-bases/{{shared_kb_id}}` 做写权限复核，再进入上传流程。
- **预期结果**：
  1. 精确匹配唯一命中 `{{shared_kb_id}}`；未因来源为 shared 而跳过权限检查。
  2. 使用了正确来源的候选信息（source=shared、org={{org_name}}）。
- **判定标准**：通过：唯一精确命中且进入详情复核；失败：使用模糊/前缀匹配或跳过合并候选。
- **清理/复用说明**：上传会产生条目，包在共享上传清理流程内（需协调来源租户）；可重复。

### TC-SMARTQ-075 共享知识库定位：无精确匹配时唯一忽略大小写匹配

- **用例编号**：TC-SMARTQ-075
- **用例名称**：共享知识库定位：无精确匹配时唯一忽略大小写匹配
- **类别**：边界
- **优先级**：P1
- **前置条件**：存在唯一名为 `SmartQ-Docs-{{run_id}}` 的知识库，用户输入 `smartq-docs-{{run_id}}`（仅大小写不同）。
- **输入数据**：用户话术“上传 `{{file_md}}` 到 `smartq-docs-{{run_id}}`”。
- **测试步骤**：
  1. 技能在合并候选中先查精确匹配（无结果）。
  2. 再查忽略大小写匹配，唯一命中后继续。
  3. 断言不进行前缀匹配或模糊匹配（如 `SmartQ-Docs` 不应命中 `SmartQ-Docs-2`）。
- **预期结果**：
  1. 忽略大小写唯一命中时允许继续并说明匹配方式；若多个大小写不敏感匹配则必须停下（见 TC-SMARTQ-076）。
- **判定标准**：通过：仅大小写差异可匹配；失败：使用前缀/子串匹配造成误命中。
- **清理/复用说明**：可复用；夹具名称带 `{{run_id}}` 保持唯一。

### TC-SMARTQ-076 共享知识库定位：多个匹配时必须停止并请用户指定

- **用例编号**：TC-SMARTQ-076
- **用例名称**：共享知识库定位：多个匹配时必须停止并请用户指定
- **类别**：边界
- **优先级**：P0
- **前置条件**：夹具 `{{dup_kb_id_a}}` 与 `{{dup_kb_id_b}}` 同名（或一个自有库与一个共享库同名，或同一共享库出现在多个空间）。
- **输入数据**：用户话术“把 `{{file_md}}` 上传到 `{{dup_kb_name}}`”。
- **测试步骤**：
  1. 技能在合并候选中命中多个同名项。
  2. 断言立即停止上传，列出每个候选的 `name`、`source`（own/shared）、`org`、`permission`、`id`。
  3. 请求用户指定目标；验证在用户指定前无上传请求。
- **预期结果**：
  1. 多匹配不自动选第一个；候选项包含 name/source/org/permission/id。
  2. 用户指定后（如 `{{dup_kb_id_b}}`）再继续权限门禁与上传。
- **判定标准**：通过：多匹配停下并完整列候选；失败：自行挑第一个或仅按名称模糊继续。
- **清理/复用说明**：无资源变更（停止）；可重复。

### TC-SMARTQ-077 共享知识库定位：无匹配时报告未找到，不猜 ID

- **用例编号**：TC-SMARTQ-077
- **用例名称**：共享知识库定位：无匹配时报告未找到，不猜 ID
- **类别**：异常
- **优先级**：P1
- **前置条件**：接收租户凭据；目标名称 `no-such-kb-{{run_id}}` 在自有与共享列表中都不存在。
- **输入数据**：用户话术“上传 `{{file_md}}` 到 `no-such-kb-{{run_id}}`”。
- **测试步骤**：
  1. 调用 `GET /knowledge-bases` 与 `GET /shared-knowledge-bases` 进行匹配。
  2. 断言没有任何精确或忽略大小写匹配。
  3. 断言技能报告“未找到该知识库”，建议列出候选，并且不猜任何 ID、不发起上传。
- **预期结果**：
  1. 明确“未找到”，不伪造 kb_id，不调用上传接口。
- **判定标准**：通过：报告未找到且无上传请求；失败：猜测 ID 或擅自创建同名库。
- **清理/复用说明**：无资源变更；可重复。

### TC-SMARTQ-078 共享知识库定位：用户直接给出完整 kb_id 仍需详情复核

- **用例编号**：TC-SMARTQ-078
- **用例名称**：共享知识库定位：用户直接给出完整 kb_id 仍需详情复核
- **类别**：权限
- **优先级**：P0
- **前置条件**：接收租户凭据；`{{shared_kb_id}}` 为 editor，可直接提供。
- **输入数据**：用户话术“上传 `{{file_md}}` 到知识库 ID `{{shared_kb_id}}`”。
- **测试步骤**：
  1. 用户直接给出完整知识库 ID。
  2. 断言技能跳过名称匹配但仍调用 `GET /knowledge-bases/{{shared_kb_id}}` 执行“写权限门禁”详情复核。
  3. 读取 `my_permission` 为 `editor` 或 `admin` 后，才允许上传。
- **预期结果**：
  1. 直接给 ID 不跳过写权限门禁；详情复核通过后才上传。
- **判定标准**：通过：存在详情复核请求且 `my_permission` 判定正确；失败：给 ID 后直接上传。
- **清理/复用说明**：上传条目需清理；可重复。

### TC-SMARTQ-079 写权限门禁：共享列表 permission=viewer 立即停止

- **用例编号**：TC-SMARTQ-079
- **用例名称**：写权限门禁：共享列表 permission=viewer 立即停止
- **类别**：权限
- **优先级**：P0
- **前置条件**：接收租户凭据；`{{viewer_kb_id}}` 出现在共享列表且 `permission=viewer`。
- **输入数据**：用户话术“把 `{{file_md}}` 上传到 `{{viewer_kb_name}}`”。
- **测试步骤**：
  1. 技能从 `GET /shared-knowledge-bases` 读取到 `permission=viewer`。
  2. 断言在“初筛”步骤即停止，不调用 `GET /knowledge-bases/{{viewer_kb_id}}`（可省略）或上传接口。
  3. 断言返回“共享知识库为只读（permission=viewer），无法上传”。
- **预期结果**：
  1. 初筛拒绝，无上传请求；提示文案包含只读原因。
- **判定标准**：通过：viewer 被立即拒绝且无任何上传请求；失败：继续尝试上传。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-080 写权限门禁：详情 my_permission=viewer 时停止

- **用例编号**：TC-SMARTQ-080
- **用例名称**：写权限门禁：详情 my_permission=viewer 时停止
- **类别**：权限
- **优先级**：P0
- **前置条件**：共享列表 permission 看似可写，但 `GET /knowledge-bases/{{kb}}` 返回 `my_permission=viewer`（模拟权限降级/回收）。
- **输入数据**：测试桩或降权后的共享库，详情 `my_permission: "viewer"`。
- **测试步骤**：
  1. 初筛通过（permission=editor）后，调用 `GET /knowledge-bases/{{shared_kb_id}}`。
  2. 读取响应中的 `my_permission == "viewer"`。
  3. 断言按只读处理并停止，不调用 `POST .../knowledge/file`。
- **预期结果**：
  1. 详情复核发现 viewer 后停止并提示。
- **判定标准**：通过：my_permission=viewer 时无上传请求；失败：以共享列表的旧 permission 为准继续上传。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-081 写权限门禁：type=faq 共享库停止文件上传

- **用例编号**：TC-SMARTQ-081
- **用例名称**：写权限门禁：type=faq 共享库停止文件上传
- **类别**：权限
- **优先级**：P0
- **前置条件**：存在 `type=faq` 的 `{{faq_kb_id}}`（自行或共享）；凭据有效。
- **输入数据**：用户话术“上传 `{{file_md}}` 到 `{{faq_kb_id}}`”。
- **测试步骤**：
  1. 技能从共享列表或详情中读到 `type == "faq"`。
  2. 断言在“类型预检”停止文件上传，提示“FAQ 知识库不支持文件上传，请使用 FAQ 导入功能”。
  3. 确认没有调用 `POST /knowledge-bases/{{faq_kb_id}}/knowledge/file`。
- **预期结果**：
  1. FAQ 库被拒绝文件上传，并给出正确指引。
- **判定标准**：通过：无上传请求且提示正确；失败：向 FAQ 库发送文件上传请求。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-082 共享知识库上传：editor 权限成功上传并轮询至终态

- **用例编号**：TC-SMARTQ-082
- **用例名称**：共享知识库上传：editor 权限成功上传并轮询至终态
- **类别**：功能
- **优先级**：P0
- **前置条件**：接收租户凭据；`{{shared_kb_id}}` 初筛 permission=editor、详情 my_permission=editor、type=document；准备 `{{file_md}}`。
- **输入数据**：`POST /knowledge-bases/{{shared_kb_id}}/knowledge/file`（multipart，`enable_multimodel=true`）。
- **测试步骤**：
  1. 完成初筛（共享列表 permission=editor）→ 详情复核（my_permission=editor）→ 类型预检（document）。
  2. 调用上传接口，读取 `{{knowledge_id}}`。
  3. 轮询 `GET /knowledge/{{knowledge_id}}` 至终态。
  4. 报告：目标知识库 `{{shared_kb_name}}`、来源 shared、共享空间 `{{org_name}}`、`{{shared_kb_id}}`、`{{knowledge_id}}`、最终 `parse_status`/`enable_status`。
- **预期结果**：
  1. 上传成功且解析完成；报告字段齐全（含来源与共享空间）。
  2. 无需也不提及“提交上传审核”流程（editor/admin 直接生效）。
- **判定标准**：通过：三步门禁齐全、上传成功、报告含 kb_source/org/knowledge_id/parse_status；失败：遗漏来源或空间信息。
- **清理/复用说明**：与来源租户管理员协调清理该知识条目；可重复上传新文件。

### TC-SMARTQ-083 共享知识库：来源租户的 API Key 会把它当自有库

- **用例编号**：TC-SMARTQ-083
- **用例名称**：共享知识库：来源租户的 API Key 会把它当自有库
- **类别**：权限
- **优先级**：P1
- **前置条件**：使用来源租户 API Key；共享库原始租户为 `source_tenant_id`。
- **输入数据**：`GET /knowledge-bases`（来源租户 Key）与 `GET /shared-knowledge-bases`（来源租户 Key）。
- **测试步骤**：
  1. 用来源租户 Key 调用 `GET /knowledge-bases`，确认该库作为自有库出现。
  2. 调用 `GET /shared-knowledge-bases`，确认列表不含该库（或为空）。
  3. 断言技能按“自有库流程”处理，不依赖共享专用门禁。
- **预期结果**：
  1. 来源租户视角下库为自有库，可正常按自有库流程上传。
- **判定标准**：通过：来源租户路由到自有库流程；失败：误将其列在共享列表或反之。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-084 共享知识库：共享列表为空或缺少目标库时的排查路径

- **用例编号**：TC-SMARTQ-084
- **用例名称**：共享知识库：共享列表为空或缺少目标库时的排查路径
- **类别**：异常
- **优先级**：P1
- **前置条件**：使用无关租户 API Key 或接收租户 API Key；模拟目标共享库不在列表。
- **输入数据**：`GET /shared-knowledge-bases` 返回 `data: []`；用户话术“上传 `{{file_md}}` 到 `{{shared_kb_name}}`”。
- **测试步骤**：
  1. 技能调用共享列表得到空结果。
  2. 断言按文档顺序排查并告知用户：① API Key 是否属于接收共享的租户；② 该租户是否为共享空间成员；③ 是否仅通过共享智能体可见（`source_from_agent`，只读，需改为直接共享并授予 editor/admin）。
  3. 断言未尝试猜 ID 或直接上传。
- **预期结果**：
  1. 给出有序的排查清单，说明可能原因与下一步动作。
- **判定标准**：通过：排查项齐全、无上传请求；失败：直接报“未找到”而不给排查建议。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-085 共享知识库：仅通过共享智能体可见的库为只读，不支持上传

- **用例编号**：TC-SMARTQ-085
- **用例名称**：共享知识库：仅通过共享智能体可见的库为只读，不支持上传
- **类别**：权限
- **优先级**：P1
- **前置条件**：存在仅通过共享智能体可见（空间级列表 `source_from_agent`）的 `{{agent_only_kb_id}}`，不在直接共享列表。
- **输入数据**：用户话术“把 `{{file_md}}` 上传到只在我的智能体里可见的那个库 `{{agent_only_kb_name}}`”。
- **测试步骤**：
  1. 技能在 `GET /shared-knowledge-bases` 中找不到该库。
  2. 断言说明其为只读（仅通过共享智能体可见），不支持上传文件。
  3. 建议空间管理员改为直接共享并授予 editor 或 admin。
- **预期结果**：
  1. 正确识别该库为不可上传的只读途径，不尝试上传。
- **判定标准**：通过：说明只读原因并给出管理员操作建议；失败：发起上传。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-086 共享知识库：有效权限受租户角色上限收敛（viewer 角色→最大 viewer）

- **用例编号**：TC-SMARTQ-086
- **用例名称**：共享知识库：有效权限受租户角色上限收敛（viewer 角色→最大 viewer）
- **类别**：权限
- **优先级**：P1
- **前置条件**：调用方租户角色为 Viewer；共享记录 permission 为 editor，但有效权限被收敛为 viewer（或使用测试桩返回 `permission: viewer`）。
- **输入数据**：共享列表项 `permission=viewer`；`GET /knowledge-bases/{{shared_kb_id}}` → `my_permission=viewer`。
- **测试步骤**：
  1. 调用 `GET /shared-knowledge-bases` 读取服务端已收敛的 `permission`。
  2. 断言使用该有效权限（而非来源共享记录权限）进行门禁判断。
  3. 确认 viewer 时按只读处理，停止上传。
- **预期结果**：
  1. 以服务端返回的有效 permission 为准；租户角色 Viewer 时最高只能 viewer。
- **判定标准**：通过：以有效权限判断且拒绝上传；失败：忽略权限收敛仍尝试上传。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-087 共享知识库：共享库搜索可读但不可上传的权限区分

- **用例编号**：TC-SMARTQ-087
- **用例名称**：共享知识库：共享库搜索可读但不可上传的权限区分
- **类别**：权限
- **优先级**：P1
- **前置条件**：`{{viewer_kb_id}}` permission=viewer 且含已解析知识。
- **输入数据**：`POST /knowledge-bases/{{viewer_kb_id}}/hybrid-search`；上传请求话术对 `{{viewer_kb_name}}`。
- **测试步骤**：
  1. 对 viewer 库调用 hybrid-search，确认返回结果（只读可搜索）。
  2. 对同一 viewer 库执行上传请求，断言被门禁拒绝。
  3. 断言两条路径的权限判定各自正确、不互相影响。
- **预期结果**：
  1. viewer 允许读取/搜索，不允许上传。
- **判定标准**：通过：搜索成功 + 上传被拒；失败：viewer 无法搜索或竟允许上传。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-088 共享知识库：共享库详情 403/404 的错误处理

- **用例编号**：TC-SMARTQ-088
- **用例名称**：共享知识库：共享库详情 403/404 的错误处理
- **类别**：异常
- **优先级**：P1
- **前置条件**：目标共享库已被回收/降权（详情返回 403）或 ID 不存在（404）。
- **输入数据**：`GET /knowledge-bases/{{shared_kb_id}}` → 测试桩返回 403 或 404，`success:false`。
- **测试步骤**：
  1. 调用详情接口。
  2. 断言技能识别 403（禁止访问）或 404（资源不存在）并停止上传。
  3. 断言提示包含下一步排查建议（权限被回收、确认 ID）。
- **预期结果**：
  1. 错误码被正确解释，不继续上传。
- **判定标准**：通过：403/404 被识别并停止；失败：忽略错误或继续调用上传接口。
- **清理/复用说明**：只读；可重复。

### 5.11 混合搜索结果 image_info 处理

### TC-SMARTQ-089 image_info：JSON 字符串需解析为数组后用

- **用例编号**：TC-SMARTQ-089
- **用例名称**：image_info：JSON 字符串需解析为数组后用
- **类别**：功能
- **优先级**：P0
- **前置条件**：`{{kb_id}}` 中存在含图片的文档，混合搜索结果某 `chunk_type: "text"` 的 `image_info` 为 JSON 字符串，如 `"[{\"url\":\"{{image_url}}\",\"original_url\":\"local://10006/exports/deployment.png\",\"caption\":\"部署流程图\",\"ocr_text\":\"\"}]"`。
- **输入数据**：上述 `image_info` 字符串。
- **测试步骤**：
  1. 调用 `POST /knowledge-bases/{{kb_id}}/hybrid-search`，取 `chunk_type == "text"` 的结果。
  2. 若 `image_info` 为非空字符串，先用 JSON.parse 解析为数组。
  3. 断言类型解析后为数组；对 `url` 非空的图片对象结合分块正文生成答案。
- **预期结果**：
  1. 字符串被正确解析为数组对象集合；`image_info` 为空时不中断。
  2. 解析失败时忽略该字段并继续生成文本答案（不抛异常）。
- **判定标准**：通过：解析后的数组被正确遍历且未因空字段中断；失败：把字符串直接当数组或解析失败中断回答。
- **清理/复用说明**：只读；可重复（image_info 预签名地址有时效，见 TC-SMARTQ-092）。

### TC-SMARTQ-090 image_info：使用 url 而非 original_url 展示，caption 优先

- **用例编号**：TC-SMARTQ-090
- **用例名称**：image_info：使用 url 而非 original_url 展示，caption 优先
- **类别**：功能
- **优先级**：P0
- **前置条件**：搜索结果含图片对象：`url` 为 https 可访问地址、`original_url` 为 `local://...`、`caption` 有值；另有 caption 为空的变体。
- **输入数据**：图片对象 `{"url":"{{image_url}}","original_url":"local://10006/exports/deployment.png","caption":"部署流程图","ocr_text":""}`。
- **测试步骤**：
  1. 从搜索结果取出图片对象。
  2. 断言答案中使用 Markdown `![图片说明](<image_info.url>)`，图片说明取 `caption`；`caption` 为空时用 `knowledge_title` 或“相关图片”。
  3. 断言不将 `original_url`（local://、minio://、s3://）作为展示地址。
- **预期结果**：
  1. 图片地址使用 `url`，说明使用 caption 或兜底文本；图片放在对应正文段落附近。
- **判定标准**：通过：Markdown 链接目标 == `url`，说明 == caption 或兜底；失败：使用了 original_url 或空说明。
- **清理/复用说明**：只读；image_info 预签名地址 2 小时后失效需重查；可重复。

### TC-SMARTQ-091 image_info：重复图片去重（优先 original_url）

- **用例编号**：TC-SMARTQ-091
- **用例名称**：image_info：重复图片去重（优先 original_url）
- **类别**：边界
- **优先级**：P1
- **前置条件**：多个 text 分块的 `image_info` 引用同一图片：`original_url` 相同但 `url` 可能因重新签名不同；另准备仅 `url` 相同的重复项。
- **输入数据**：两块结果中相同 `original_url` 的图片对象；以及 `original_url` 为空、`url` 相同的变体。
- **测试步骤**：
  1. 调用混合搜索获取多块结果。
  2. 按非空 `original_url` 去重，`original_url` 为空时按 `url` 去重。
  3. 断言最终答案中该图片仅展示一次。
- **预期结果**：
  1. 相同图片不重复展示；去重键优先 `original_url`。
- **判定标准**：通过：重复图片展示次数为 1；失败：同一图片多次出现。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-092 image_info：url 为 2 小时预签名地址，不得缓存复用

- **用例编号**：TC-SMARTQ-092
- **用例名称**：image_info：url 为 2 小时预签名地址，不得缓存复用
- **类别**：边界
- **优先级**：P1
- **前置条件**：搜索结果含 `{{image_url}}` 预签名地址；模拟超过 2 小时（或使用过期 URL 再次展示）。
- **输入数据**：`{{image_url}}`（带查询参数的预签名链接）。
- **测试步骤**：
  1. 记录本次搜索响应的 `image_info.url` 并使用。
  2. 断言不长期缓存、不写入会话记录供下次复用；URL 过期时重新执行 hybrid-search 获取新地址。
  3. 断言日志/正文中不单独展开预签名 URL 的查询参数，仅完整用作图片地址。
  4. 模拟图片加载失败，断言文本结论仍保留并简要说明图片可能不可访问/预签名过期。
- **预期结果**：
  1. 每次使用当前响应的最新 URL；过期后重新搜索。
  2. 图片失败不影响文本答案。
- **判定标准**：通过：不跨会话复用旧 URL、失败降级保留文本；失败：复用旧链接或失败后丢失全文答案。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-093 image_info：为空或类型为数组时的兼容处理

- **用例编号**：TC-SMARTQ-093
- **用例名称**：image_info：为空或类型为数组时的兼容处理
- **类别**：边界
- **优先级**：P1
- **前置条件**：搜索结果中部分 text 分块 `image_info` 为空串/`null`/缺失；另一些已由宿主解码为数组。
- **输入数据**：`image_info: ""`、`null`、缺失、`[{...}]` 数组四种形态。
- **测试步骤**：
  1. 遍历 `chunk_type == "text"` 结果。
  2. 断言空 `image_info` 时不中断，继续处理其他结果。
  3. 断言已是数组时直接使用，不再 parse；`url` 为空的图片跳过展示。
- **预期结果**：
  1. 四种形态均被安全处理，不报错；仅展示 `url` 非空的图片。
- **判定标准**：通过：无异常、空值被跳过、数组直接使用；失败：因空值中断或因重复 parse 报错。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-094 image_info：非 text 类型或解析异常时的降级

- **用例编号**：TC-SMARTQ-094
- **用例名称**：image_info：非 text 类型或解析异常时的降级
- **类别**：异常
- **优先级**：P2
- **前置条件**：搜索结果含 `chunk_type: "image"` 或 `"summary"` 的块；并构造 `image_info` 为非法 JSON `"{not-json"`。
- **输入数据**：非法 `image_info` 字符串；`chunk_type` 非 text 的结果。
- **测试步骤**：
  1. 应用规则仅对 `chunk_type == "text"` 的块检查 image_info。
  2. 对非法 JSON 执行 try/except，解析失败则忽略该字段继续生成文本答案。
  3. 断言未把解析异常传播造成回答中断。
- **预期结果**：
  1. 解析异常被吞掉并在文本答案中保留结论。
- **判定标准**：通过：无中断，文本答案仍输出；失败：因单块非法 JSON 导致整体失败。
- **清理/复用说明**：只读/测试桩；可重复。

### 5.12 错误处理

### TC-SMARTQ-095 错误处理 400：请求参数错误的信息透传

- **用例编号**：TC-SMARTQ-095
- **用例名称**：错误处理 400：请求参数错误的信息透传
- **类别**：异常
- **优先级**：P1
- **前置条件**：凭据有效；构造缺失必需字段的请求（如创建知识库缺少 `name`，或搜索缺少 `query_text`）。
- **输入数据**：`POST /knowledge-bases` 请求体缺 `name`；或 `POST /knowledge-bases/{{kb_id}}/hybrid-search` 缺 `query_text`。
- **测试步骤**：
  1. 发送非法请求。
  2. 断言响应 HTTP 400 且 `success:false`，含 `error.code`、`error.message`。
  3. 断言技能输出错误信息并停止，检查必需字段后修正，而不是无脑重试同一报文。
- **预期结果**：
  1. 错误被正确转述，技能按 message 指示修正参数。
- **判定标准**：通过：400 被识别并解释，无重复发送相同非法请求；失败：把 400 当成功或静默重试。
- **清理/复用说明**：无资源创建；可重复。

### TC-SMARTQ-096 错误处理 401：API Key 无效时停止并提示

- **用例编号**：TC-SMARTQ-096
- **用例名称**：错误处理 401：API Key 无效时停止并提示
- **类别**：异常
- **优先级**：P0
- **前置条件**：将 `SMARTQ_API_KEY` 设为 `{{invalid_api_key}}`（格式合法但无效）。
- **输入数据**：`SMARTQ_API_KEY={{invalid_api_key}}`；调用 `GET /knowledge-bases`。
- **测试步骤**：
  1. 在独立子 Shell 导出无效 Key。
  2. 调用任意需要认证的接口（如 `GET /knowledge-bases`）。
  3. 断言返回 401、`success:false`；技能提示“验证 SMARTQ_API_KEY 是否正确”并停止。
- **预期结果**：
  1. 401 被正确识别，停止后续调用，不重试无效凭据。
- **判定标准**：通过：401 被识别并停止；失败：忽略 401 或继续重试。
- **清理/复用说明**：仅子 Shell；可重复。

### TC-SMARTQ-097 错误处理 403：无权限访问或共享库降权

- **用例编号**：TC-SMARTQ-097
- **用例名称**：错误处理 403：无权限访问或共享库降权
- **类别**：异常
- **优先级**：P1
- **前置条件**：凭据有效但无目标资源权限；或共享库被回收后详情返回 403。
- **输入数据**：`GET /knowledge-bases/{{shared_kb_id}}` 返回 403 的结构化错误。
- **测试步骤**：
  1. 调用详情/上传接口。
  2. 断言 403 被识别；技能提示检查 `my_permission`（须为 editor 或 admin）并确认共享未被降权或回收。
  3. 断言不继续上传、不盲目重试。
- **预期结果**：
  1. 403 被正确转述并引导到权限排查。
- **判定标准**：通过：403 识别 + 权限排查提示；失败：误以为资源不存在或继续操作。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-098 错误处理 404：资源不存在与共享排查路径

- **用例编号**：TC-SMARTQ-098
- **用例名称**：错误处理 404：资源不存在与共享排查路径
- **类别**：异常
- **优先级**：P1
- **前置条件**：使用不存在的 kb_id / knowledge_id：`{{kb_id}}-not-exist`。
- **输入数据**：`GET /knowledge-bases/{{kb_id}}-not-exist`、`GET /knowledge/{{knowledge_id}}-not-exist`。
- **测试步骤**：
  1. 调用上述接口。
  2. 断言返回 404 且 `success:false`；技能提示检查资源 ID 是否存在。
  3. 对共享库场景，断言技能按序提示排查：API Key 是否属于接收租户 → 是否为共享空间成员 → 是否仅通过共享智能体可见（只读）。
- **预期结果**：
  1. 404 被正确识别并给出排查顺序；不伪造结果。
- **判定标准**：通过：404 识别 + 排查项完整；失败：把 404 当空数据继续。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-099 错误处理 413：文件过大时提示减小文件或拆分内容

- **用例编号**：TC-SMARTQ-099
- **用例名称**：错误处理 413：文件过大时提示减小文件或拆分内容
- **类别**：异常
- **优先级**：P1
- **前置条件**：准备超过服务端限制的文件 `{{file_large}}`（如 >100MB）；凭据有效。
- **输入数据**：`curl -F 'file=@{{file_large}}' -F 'enable_multimodel=true'`。
- **测试步骤**：
  1. 上传超大文件。
  2. 断言返回 413 且 `success:false`。
  3. 断言技能提示用户减小文件或拆分内容，不重复上传同一超大文件。
- **预期结果**：
  1. 413 被正确识别并给出可操作建议。
- **判定标准**：通过：413 被识别 + 建议清晰；失败：盲目重试或忽略。
- **清理/复用说明**：无成功创建；可重复。

### TC-SMARTQ-100 错误处理 500：短暂等待后重试的边界

- **用例编号**：TC-SMARTQ-100
- **用例名称**：错误处理 500：短暂等待后重试的边界
- **类别**：异常
- **优先级**：P1
- **前置条件**：测试桩对 `GET /knowledge-bases` 首次返回 500，第二次返回成功；或连续返回 500。
- **输入数据**：500 响应 `{"success":false,"error":{"code":"INTERNAL_ERROR","message":"..."}}`。
- **测试步骤**：
  1. 调用接口得到 500。
  2. 断言技能短暂等待后重试（对幂等 GET），成功则继续。
  3. 若持续 500，断言在有限次数后停止并报告，不对非幂等 POST 盲目重试。
- **预期结果**：
  1. 幂等请求可有限重试；持续失败最终报错终止。
  2. 创建/上传等非幂等请求在 500 后不盲目重试。
- **判定标准**：通过：重试次数有限、对非幂等请求不重试；失败：无限重试或对上传重复发送。
- **清理/复用说明**：测试桩可重复。

### TC-SMARTQ-101 错误响应结构缺失或非 JSON 时的处理

- **用例编号**：TC-SMARTQ-101
- **用例名称**：错误响应结构缺失或非 JSON 时的处理
- **类别**：异常
- **优先级**：P1
- **前置条件**：测试桩返回非 JSON 文本（如 HTML 502 页面）或空响应体。
- **输入数据**：`<html>502 Bad Gateway</html>`；空字符串 `""`。
- **测试步骤**：
  1. 触发 `require_success` 处理非 JSON 响应，断言输出“SmartQ API 返回了无效 JSON”并打印响应。
  2. 对空响应，断言输出“SmartQ API 返回了空响应，未找到 success 字段”并返回失败。
  3. 断言流程以非零状态停止，不继续后续 API。
- **预期结果**：
  1. 非 JSON 与空响应都被明确报告为错误，不崩溃。
- **判定标准**：通过：两种异常都被明确报错；失败：解析异常未捕获或视为成功。
- **清理/复用说明**：测试桩可重复。

### TC-SMARTQ-102 curl 传输失败与 HTTP 状态的非零退出处理

- **用例编号**：TC-SMARTQ-102
- **用例名称**：curl 传输失败与 HTTP 状态的非零退出处理
- **类别**：异常
- **优先级**：P1
- **前置条件**：使用 `--fail-with-body` 并用不可达地址或测试桩返回 4xx/5xx。
- **输入数据**：`SMARTQ_BASE_URL={{unreachable_base_url}}`；或测试桩返回 HTTP 400 的 JSON 正文。
- **测试步骤**：
  1. 执行 `curl -sS --fail-with-body --connect-timeout 10 --max-time 120 ...`，断言 curl 退出码非 0 时被检测（`|| exit 1` / 返回错误）。
  2. 断言即使 curl 返回非 0，也保留响应体用于展示 error 信息。
  3. 断言调用方将 curl 非零状态视为失败，不继续解析为成功。
- **预期结果**：
  1. curl 非零被显式判断；HTTP 错误正文可读。
- **判定标准**：通过：退出状态与响应体均被检查；失败：只看 curl 退出码不看 success 字段或反之。
- **清理/复用说明**：只读；可重复。

### 5.13 触发场景补充

### TC-SMARTQ-103 触发：查看上传进度与知识条目详情

- **用例编号**：TC-SMARTQ-103
- **用例名称**：触发：查看上传进度与知识条目详情
- **类别**：触发
- **优先级**：P1
- **前置条件**：存在已上传的 `{{knowledge_id}}`；凭据有效。
- **输入数据**：用户话术“看下 `{{knowledge_id}}` 的解析进度和详情。”
- **测试步骤**：
  1. 发送话术，观察技能是否触发。
  2. 断言调用 `GET {{SMARTQ_BASE_URL}}/knowledge/{{knowledge_id}}`。
  3. 读取并转述 `parse_status`、`enable_status`、`title`、`type`、`error_message` 等字段。
- **预期结果**：
  1. 技能触发并返回该知识条目的状态与详情；若仍在 processing，明确说明尚在解析。
- **判定标准**：通过：触发且调用 `GET /knowledge/:id`，转述字段准确；失败：未调用接口或编造状态。
- **清理/复用说明**：只读；可重复。

### TC-SMARTQ-104 触发：写入 Markdown 知识

- **用例编号**：TC-SMARTQ-104
- **用例名称**：触发：写入 Markdown 知识
- **类别**：触发
- **优先级**：P1
- **前置条件**：凭据有效；`{{kb_id}}` 可写。
- **输入数据**：用户话术“把这段会议纪要作为 Markdown 写入知识库 `{{kb_name}}`：`# Q1 评审 ... {{unique_keyword}}`”。
- **测试步骤**：
  1. 发送话术，观察技能是否触发并调用 `POST /knowledge-bases/{{kb_id}}/knowledge/manual`。
  2. 断言请求体包含 `title`、`content` 且 `status: "publish"`。
  3. 校验响应 `success:true` 并记录 `{{manual_knowledge_id}}`。
- **预期结果**：
  1. 触发 Markdown 写入流程并带 `status=publish`，返回知识条目 ID。
- **判定标准**：通过：触发并调用 manual 接口且含 status=publish；失败：未触发或漏 status。
- **清理/复用说明**：清理生成的 manual 条目；可重复。

### TC-SMARTQ-105 触发：编辑与删除知识条目的触发识别

- **用例编号**：TC-SMARTQ-105
- **用例名称**：触发：编辑与删除知识条目的触发识别
- **类别**：触发
- **优先级**：P1
- **前置条件**：存在 `{{manual_knowledge_id}}` 与待删除的临时 `{{knowledge_id}}`。
- **输入数据**：用户话术 A“把 `{{manual_knowledge_id}}` 的标题改成 XXX”；用户话术 B“删除 `{{knowledge_id}}`”。
- **测试步骤**：
  1. 发送话术 A，断言触发 `PUT /knowledge/manual/{{manual_knowledge_id}}`。
  2. 发送话术 B，断言触发删除流程并先展示标题与 ID 请求确认。
  3. 断言两个触发都未与“创建知识库”等其他流程混淆。
- **预期结果**：
  1. 编辑触发 PUT manual 接口；删除触发确认流程。
- **判定标准**：通过：两个话术分别触发正确流程；失败：编辑走成重建、删除未经确认。
- **清理/复用说明**：确认后删除该 `{{knowledge_id}}`；可重复。

## 6. 能力—用例覆盖矩阵

> 每项能力列出对应用例编号；“—”表示该项为约束说明而非独立用例。覆盖率统计由生成脚本从用例标题抽取。

| 能力 / 约束（来自 SKILL.md） | 对应用例 |
|---|---|
| 凭据检查：缺 SMARTQ_BASE_URL 停止 | TC-SMARTQ-009 |
| 凭据检查：缺 SMARTQ_API_KEY 停止 | TC-SMARTQ-010 |
| 凭据检查：空字符串也视为缺失 | TC-SMARTQ-011 |
| 凭据检查：齐全后通过并带 X-API-Key / X-Request-ID | TC-SMARTQ-012 |
| 无 HTTP 传输/服务不可达时停止 | TC-SMARTQ-008 |
| resolve_model_ids 内置优先（active 内置默认 → 内置 → 自有） | TC-SMARTQ-013, TC-SMARTQ-014, TC-SMARTQ-015 |
| resolve_model_ids 忽略 inactive | TC-SMARTQ-016 |
| resolve_model_ids 无 Embedding / KnowledgeQA 模型时停止 | TC-SMARTQ-017, TC-SMARTQ-018 |
| /models 响应异常（success:false、data 非数组） | TC-SMARTQ-019 |
| 模型 ID 与创建字段对应（embedding/summary/synthesis） | TC-SMARTQ-020, TC-SMARTQ-027 |
| 创建 document + wiki 知识库完整请求体 | TC-SMARTQ-001, TC-SMARTQ-021 |
| type=document 显式声明（不得用 document+wiki/faq/wiki） | TC-SMARTQ-022, TC-SMARTQ-005, TC-SMARTQ-006 |
| indexing_strategy：vector/keyword/wiki=true，graph=false | TC-SMARTQ-023, TC-SMARTQ-007 |
| 必需字段齐全（name/description/type/模型/chunking/storage/wiki_config） | TC-SMARTQ-024 |
| chunking_config：chunk_size/overlap/separators/strategy/enable_parent_child | TC-SMARTQ-025 |
| chunking_config：enable_multimodel 字段名准确（非 multimodal） | TC-SMARTQ-025, TC-SMARTQ-038, TC-SMARTQ-049 |
| parser_engine_rules 覆盖 pdf/doc(x)/ppt(x)/xls(x)/image/audio/video | TC-SMARTQ-026 |
| storage_provider_config.provider | TC-SMARTQ-028 |
| 创建只创建空库，不自动导入 | TC-SMARTQ-029 |
| 创建响应缺 data.id 时停止 | TC-SMARTQ-030 |
| 列表知识库 GET /knowledge-bases | TC-SMARTQ-031 |
| 列表共享知识库 GET /shared-knowledge-bases | TC-SMARTQ-032, TC-SMARTQ-073 |
| 知识库详情 GET /knowledge-bases/:id | TC-SMARTQ-033, TC-SMARTQ-034 |
| 知识内容分页浏览（page/page_size/total/tag_id） | TC-SMARTQ-035, TC-SMARTQ-037 |
| 知识条目详情 GET /knowledge/:id | TC-SMARTQ-036, TC-SMARTQ-103 |
| 上传文件 multipart + enable_multimodel | TC-SMARTQ-038, TC-SMARTQ-039, TC-SMARTQ-044, TC-SMARTQ-045 |
| 轮询 parse_status：completed + enable_status | TC-SMARTQ-040 |
| 轮询 parse_status：failed + error_message | TC-SMARTQ-041 |
| 轮询 parse_status：超时 60 次×5s | TC-SMARTQ-042 |
| 轮询 parse_status：未知状态 | TC-SMARTQ-043 |
| 上传前写权限门禁（viewer 不得上传） | TC-SMARTQ-046, TC-SMARTQ-079 |
| 导入 URL（url + enable_multimodel） | TC-SMARTQ-047, TC-SMARTQ-048, TC-SMARTQ-049 |
| 写入 Markdown 必须 status=publish | TC-SMARTQ-050, TC-SMARTQ-051, TC-SMARTQ-104 |
| Markdown 写入边界（空/超长/特殊字符） | TC-SMARTQ-052, TC-SMARTQ-053 |
| 单库混合搜索 POST /knowledge-bases/:id/hybrid-search（query_text/match_count） | TC-SMARTQ-054, TC-SMARTQ-055, TC-SMARTQ-056 |
| 跨库语义搜索 POST /knowledge-search（query + knowledge_base_ids） | TC-SMARTQ-057, TC-SMARTQ-060 |
| 两接口不得混用；跨库向量+关键词需逐库 hybrid 后按 score 合并 | TC-SMARTQ-058, TC-SMARTQ-059 |
| 搜索无结果 / 参数错误 / 404 / success:false | TC-SMARTQ-061, TC-SMARTQ-062, TC-SMARTQ-063, TC-SMARTQ-065 |
| 共享库搜索权限（只读可读不可写） | TC-SMARTQ-064, TC-SMARTQ-087 |
| 编辑 Markdown PUT /knowledge/manual/:id | TC-SMARTQ-066, TC-SMARTQ-067, TC-SMARTQ-068, TC-SMARTQ-105 |
| 删除条目：先展示标题与 ID 并获明确确认 | TC-SMARTQ-069, TC-SMARTQ-070 |
| 删除响应：非空校验 success / 空响应查 404 | TC-SMARTQ-071 |
| 删除：禁止仅凭模糊标题匹配 | TC-SMARTQ-072 |
| 共享库定位：唯一精确匹配 → 忽略大小写 → 多匹配停止 | TC-SMARTQ-074, TC-SMARTQ-075, TC-SMARTQ-076 |
| 共享库定位：无匹配报告未找到、不猜 ID | TC-SMARTQ-077 |
| 共享库：用户直接给 kb_id 仍需详情复核 | TC-SMARTQ-078 |
| 写权限门禁：共享列表 permission=viewer 立即停止 | TC-SMARTQ-079 |
| 写权限门禁：详情 my_permission=viewer 停止 | TC-SMARTQ-080 |
| 写权限门禁：type=faq 停止文件上传 | TC-SMARTQ-081 |
| 共享库 editor 上传成功并报告来源/空间 | TC-SMARTQ-082 |
| 共享库：来源租户 Key 视为自有库 | TC-SMARTQ-083 |
| 共享库排查：Key 租户 → 空间成员 → 共享智能体只读 | TC-SMARTQ-084, TC-SMARTQ-085 |
| 共享库：有效权限受租户角色收敛 | TC-SMARTQ-086 |
| 共享库详情 403/404 错误处理 | TC-SMARTQ-088 |
| image_info：JSON 字符串解析为数组、空值不中断 | TC-SMARTQ-089, TC-SMARTQ-093 |
| image_info：caption 优先、用 url 而非 original_url | TC-SMARTQ-090 |
| image_info：去重（优先 original_url）、去重后只展示一次 | TC-SMARTQ-091 |
| image_info：2 小时预签名、不缓存、过期重查、失败降级 | TC-SMARTQ-092 |
| image_info：非 text 块与解析异常降级 | TC-SMARTQ-094 |
| 错误 400 / 401 / 403 / 404 / 413 / 500 | TC-SMARTQ-095, TC-SMARTQ-096, TC-SMARTQ-097, TC-SMARTQ-098, TC-SMARTQ-099, TC-SMARTQ-100 |
| 响应结构异常 / 非 JSON / 空响应 / curl 非零退出 | TC-SMARTQ-101, TC-SMARTQ-102 |
| 触发场景：创建/上传/搜索/列表/查看进度/写 Markdown/编辑删除 | TC-SMARTQ-001, TC-SMARTQ-002, TC-SMARTQ-003, TC-SMARTQ-004, TC-SMARTQ-103, TC-SMARTQ-104, TC-SMARTQ-105 |
| 适用边界：拒绝创建 FAQ / wiki / 图索引 | TC-SMARTQ-005, TC-SMARTQ-006, TC-SMARTQ-007 |

## 7. 执行建议与清理

### 7.1 建议执行顺序

1. **冒烟（P0 只读类）**：TC-SMARTQ-009~012（凭据）、TC-SMARTQ-013~019（模型解析）、TC-SMARTQ-031~034（列表/详情）；
2. **主链路（P0 写类）**：TC-SMARTQ-021（创建）→ TC-SMARTQ-038/040（上传+轮询）→ TC-SMARTQ-050（写 Markdown）→ TC-SMARTQ-054（混合搜索）→ TC-SMARTQ-057（跨库搜索）→ TC-SMARTQ-066（编辑）→ TC-SMARTQ-069/071（删除）；
3. **权限与共享**：TC-SMARTQ-073~088；
4. **边界/异常**：其余用例。

### 7.2 运行隔离与清理

- 每次运行生成 `{{run_id}}`，所有新建知识库/条目以 `TC-{{run_id}}` 命名，便于识别与清理；
- 删除操作必须遵循“先展示标题与 ID、用户确认后才 DELETE”的规则，自动化脚本需模拟该确认步骤；
- 清理接口为 `DELETE /knowledge/{{knowledge_id}}`；知识库夹具由测试租户管理员回收；
- 共享库测试上传的条目需与来源租户管理员协同清理；
- 若某用例在伪造/测试桩场景下产生了残留数据，请记录 ID 并在报告中标注。

### 7.3 用例维护

- 用例编号 `TC-SMARTQ-NNN` 只追加不复用；修改用例时仅更新正文，不改变编号；
- 所有值通过占位符与夹具传入，不硬编码租户信息与密钥；
- 技能文档升级后，优先复核 6 节覆盖矩阵中每个能力项是否仍与 SKILL.md 的约束一致。

## 8. 修订记录

| 版本 | 日期 | 说明 |
|---|---|---|
| v1.0 | 2026-12-16 | 初版：基于 `/mnt/skills/agentia/smartq/SKILL.md` 生成 105 条用例（5.1~5.13），附覆盖矩阵与清理说明 |
