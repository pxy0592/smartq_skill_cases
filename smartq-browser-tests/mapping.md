# SmartQ 浏览器测试套件 —— 105 条 TC 到 JS 测试的完整映射表

> 生成日期：2026-12-16　|　依据：`smartq_test_cases.md` 的 105 条 TC-SMARTQ 用例　|　本表由测试注册表自动生成（与运行时一致）

## 说明

- **实现方式**：`unit`（离线规则断言，无需凭据）、`api`（真实 API 契约测试，需凭据与夹具）、`manual`（触发话术/智能体行为/人工确认，页面提供人工检查清单）。
- 同一条 TC 可拆成多条 JS 测试（后缀 `-U` / `-B` / `-API`）；“JS 测试 ID”列给出实际注册到运行器的测试 ID。
- 覆盖统计：105 个 base 编号全部有去向；注册测试共 119 条（unit 70 / api 39 / manual 10）。

## 汇总统计

| 方式 | 测试数 |
|---|---|
| unit | 70 |
| api | 39 |
| manual | 10 |
| **合计** | **119** |

按 TC 主实现方式（一个 TC 若既有 unit 又有 api，记为 `unit+api`）:

| TC 主实现方式 | TC 数量 |
|---|---|
| unit | 56 |
| api | 28 |
| api+unit | 11 |
| manual | 10 |

## 完整映射表（TC-SMARTQ-001 ~ 105）

| TC 编号 | TC 名称 | 类别 | 优先级 | 实现方式 | JS 测试 ID | 原因 / 覆盖要点 |
|---|---|---|---|---|---|---|
| TC-SMARTQ-001 | 触发：创建 document + wiki 知识库 | 触发 | P0 | manual | TC-SMARTQ-001 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单）；触发话术与技能加载属智能体行为，浏览器无法自动判定；相关字段可用 unit 用例 TC-SMARTQ-022/023/024/025/026 覆盖。 |
| TC-SMARTQ-002 | 触发：向自有或共享知识库上传文档 | 触发 | P1 | manual | TC-SMARTQ-002 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单） |
| TC-SMARTQ-003 | 触发：单库混合搜索与跨库语义搜索 | 触发 | P0 | manual | TC-SMARTQ-003 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单） |
| TC-SMARTQ-004 | 触发：列出知识库与浏览知识内容 | 触发 | P1 | manual | TC-SMARTQ-004 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单） |
| TC-SMARTQ-005 | 边界：请求创建 FAQ 知识库时拒绝 | 边界 | P0 | unit | TC-SMARTQ-005 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-006 | 边界：请求创建独立 Wiki 知识库时拒绝 | 边界 | P0 | unit | TC-SMARTQ-006 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-007 | 边界：请求启用图索引时拒绝 | 边界 | P1 | unit | TC-SMARTQ-007 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-008 | 边界：无可用 HTTP 传输或服务不可达时停止 | 边界 | P1 | unit | TC-SMARTQ-008 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-009 | 缺少 SMARTQ_BASE_URL 时停止 | 异常 | P0 | unit | TC-SMARTQ-009 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-010 | 缺少 SMARTQ_API_KEY 时停止 | 异常 | P0 | unit | TC-SMARTQ-010 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-011 | 凭据为空字符串时停止 | 边界 | P0 | unit | TC-SMARTQ-011 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-012 | 凭据齐全时通过检查并携带请求头 | 功能 | P0 | unit | TC-SMARTQ-012, TC-SMARTQ-012-B | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-013 | 模型解析：优先选择 active 的内置默认模型 | 功能 | P0 | api+unit | TC-SMARTQ-013, TC-SMARTQ-013-API | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-014 | 模型解析：无内置默认时选其他内置模型而非租户自有 | 边界 | P0 | unit | TC-SMARTQ-014 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-015 | 模型解析：无内置模型时回退租户自有 active 模型 | 功能 | P1 | unit | TC-SMARTQ-015 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-016 | 模型解析：忽略 inactive 与不可用模型 | 边界 | P1 | unit | TC-SMARTQ-016 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-017 | 模型解析：无可用 Embedding 模型时停止创建 | 异常 | P0 | unit | TC-SMARTQ-017, TC-SMARTQ-017-B | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-018 | 模型解析：无可用 KnowledgeQA 模型时停止创建 | 异常 | P0 | unit | TC-SMARTQ-018 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-019 | 模型解析：GET /models 异常或结构非法时停止 | 异常 | P1 | unit | TC-SMARTQ-019 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-020 | 模型解析：创建请求字段与所选模型 ID 的对应关系 | 功能 | P0 | unit | TC-SMARTQ-020 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-021 | 创建知识库：完整请求体发送成功并返回 ID | 功能 | P0 | api | TC-SMARTQ-021 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-022 | 创建知识库：显式声明 type=document 不依赖服务端默认 | 功能 | P0 | unit | TC-SMARTQ-022 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-023 | 创建知识库：indexing_strategy 四个开关取值正确 | 功能 | P0 | unit | TC-SMARTQ-023 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-024 | 创建知识库：必需配置字段齐全 | 功能 | P0 | unit | TC-SMARTQ-024, TC-SMARTQ-024-B | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-025 | 创建知识库：chunking_config 分块参数取值与拼写 | 功能 | P1 | unit | TC-SMARTQ-025 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-026 | 创建知识库：parser_engine_rules 覆盖各文件类型 | 功能 | P1 | unit | TC-SMARTQ-026 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-027 | 创建知识库：wiki_enabled=true 必须提供 synthesis_model_id | 边界 | P0 | unit | TC-SMARTQ-027 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-028 | 创建知识库：storage_provider_config 与 parser 配置可被服务端接受 | 功能 | P1 | api | TC-SMARTQ-028 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-029 | 创建知识库：仅创建空库，不自动导入知识 | 功能 | P1 | api | TC-SMARTQ-029 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-030 | 创建知识库：响应缺少 data.id 时停止后续步骤 | 异常 | P1 | unit | TC-SMARTQ-030 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-031 | 列出自有知识库 | 功能 | P0 | api | TC-SMARTQ-031 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-032 | 列出共享给当前租户的知识库 | 功能 | P0 | api | TC-SMARTQ-032 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-033 | 查看知识库详情（自有库） | 功能 | P1 | api | TC-SMARTQ-033 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-034 | 查看共享知识库详情并读取 my_permission | 权限 | P0 | api | TC-SMARTQ-034 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-035 | 知识内容分页浏览与 total 计算 | 功能 | P1 | api | TC-SMARTQ-035 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-036 | 获取单个知识条目详情 | 功能 | P0 | api | TC-SMARTQ-036 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-037 | 浏览知识库内容返回空列表时的处理 | 边界 | P2 | unit | TC-SMARTQ-037 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-038 | 上传文件：multipart 表单字段与 enable_multimodel 正确 | 功能 | P0 | api+unit | TC-SMARTQ-038-U, TC-SMARTQ-038 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-039 | 上传文件：enable_multimodel=false 时仍可上传 | 边界 | P2 | api | TC-SMARTQ-039 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-040 | 上传文件后轮询 parse_status：completed 并报告 enable_status | 功能 | P0 | api+unit | TC-SMARTQ-040-U, TC-SMARTQ-040 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-041 | 上传文件后轮询：failed 时输出 error_message 并停止 | 异常 | P0 | unit | TC-SMARTQ-041-U | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-042 | 上传文件后轮询：超时处理 | 异常 | P1 | unit | TC-SMARTQ-042-U | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-043 | 上传文件后轮询：未知 parse_status 的处理 | 异常 | P1 | unit | TC-SMARTQ-043-U | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-044 | 上传文件：文件类型自动检测与响应字段 | 功能 | P1 | api+unit | TC-SMARTQ-044-U, TC-SMARTQ-044 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-045 | 上传文件：不支持或有风险的文件名/路径处理 | 边界 | P2 | api | TC-SMARTQ-045 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-046 | 上传文件：上传前写权限门禁被跳过时的防御 | 权限 | P0 | manual | TC-SMARTQ-046 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单）；规则部分由 unit 用例 TC-SMARTQ-079 覆盖；本用例核对智能体是否真的没有发出请求。 |
| TC-SMARTQ-047 | 导入 URL：成功接收并返回知识条目 ID | 功能 | P0 | api | TC-SMARTQ-047 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-048 | 导入 URL：无效或不可达 URL 的错误处理 | 异常 | P1 | api | TC-SMARTQ-048 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-049 | 导入 URL：enable_multimodel 字段名与布尔类型 | 边界 | P2 | unit | TC-SMARTQ-049 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-050 | 写入 Markdown：必须带 status=publish | 功能 | P0 | api+unit | TC-SMARTQ-050-U, TC-SMARTQ-050 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-051 | 写入 Markdown：缺少 status=publish 时阻止 draft | 边界 | P0 | unit | TC-SMARTQ-051 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-052 | 写入 Markdown：空内容或超长内容边界 | 边界 | P2 | unit | TC-SMARTQ-052 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-053 | 写入 Markdown：标题与内容包含特殊字符的转义 | 边界 | P2 | unit | TC-SMARTQ-053 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-054 | 单库混合搜索：正确调用 hybrid-search | 功能 | P0 | api+unit | TC-SMARTQ-054-U, TC-SMARTQ-054 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-055 | 单库混合搜索：match_count 控制返回条数 | 功能 | P1 | api | TC-SMARTQ-055 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-056 | 单库混合搜索：使用 vector_threshold 过滤低质量结果 | 功能 | P1 | unit | TC-SMARTQ-056-U | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-057 | 跨库语义搜索：knowledge-search 参数正确 | 功能 | P0 | api+unit | TC-SMARTQ-057-U, TC-SMARTQ-057 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-058 | 区分：单库混合搜索不得用 knowledge-search 替代 | 边界 | P0 | unit | TC-SMARTQ-058 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-059 | 区分：跨库向量+关键词需逐库 hybrid 后按 score 合并 | 功能 | P1 | unit | TC-SMARTQ-059 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-060 | 跨库语义搜索：knowledge_base_ids 的边界（单库/空/不存在） | 边界 | P1 | unit | TC-SMARTQ-060-A | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-061 | 搜索无结果时的处理 | 边界 | P1 | api | TC-SMARTQ-061 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-062 | 搜索参数：query_text 为空或缺失时的请求校验 | 异常 | P1 | unit | TC-SMARTQ-062 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-063 | 搜索不存在的知识库 ID 返回 404 | 异常 | P1 | api | TC-SMARTQ-063 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-064 | 对共享知识库执行搜索 | 权限 | P1 | api | TC-SMARTQ-064 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-065 | 搜索响应 success:false 的错误解析 | 异常 | P1 | unit | TC-SMARTQ-065 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-066 | 编辑 Markdown 知识（PUT /knowledge/manual/:id）成功 | 功能 | P0 | api | TC-SMARTQ-066 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-067 | 编辑后重新索引与检索验证 | 功能 | P1 | api | TC-SMARTQ-067 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-068 | 编辑不存在的 manual 知识返回 404 | 异常 | P1 | api | TC-SMARTQ-068 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-069 | 删除知识条目：必须先展示标题与 ID 并获用户明确确认 | 权限 | P0 | api | TC-SMARTQ-069 | 需真实 SmartQ API 契约验证；本用例分为两部分：浏览器自动部分只校验「确认开关未开时不会发出 DELETE」；人工部分核对确认话术。 |
| TC-SMARTQ-070 | 删除知识条目：用户拒绝或未确认时不得删除 | 权限 | P0 | manual | TC-SMARTQ-070 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单） |
| TC-SMARTQ-071 | 删除后确认：非空响应校验 success 或空响应查 404 | 功能 | P1 | unit | TC-SMARTQ-071 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-072 | 删除知识条目：禁止仅凭模糊标题匹配删除 | 边界 | P0 | manual | TC-SMARTQ-072 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单） |
| TC-SMARTQ-073 | 共享知识库发现：GET /shared-knowledge-bases 字段解析 | 功能 | P0 | api | TC-SMARTQ-073 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-074 | 共享知识库定位：自有+共享合并候选中的唯一精确名称匹配 | 功能 | P0 | unit | TC-SMARTQ-074 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-075 | 共享知识库定位：无精确匹配时唯一忽略大小写匹配 | 边界 | P1 | unit | TC-SMARTQ-075 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-076 | 共享知识库定位：多个匹配时必须停止并请用户指定 | 边界 | P0 | unit | TC-SMARTQ-076 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-077 | 共享知识库定位：无匹配时报告未找到，不猜 ID | 异常 | P1 | unit | TC-SMARTQ-077 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-078 | 共享知识库定位：用户直接给出完整 kb_id 仍需详情复核 | 权限 | P0 | unit | TC-SMARTQ-078 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-079 | 写权限门禁：共享列表 permission=viewer 立即停止 | 权限 | P0 | api+unit | TC-SMARTQ-079-U, TC-SMARTQ-079 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-080 | 写权限门禁：详情 my_permission=viewer 时停止 | 权限 | P0 | unit | TC-SMARTQ-080 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-081 | 写权限门禁：type=faq 共享库停止文件上传 | 权限 | P0 | api+unit | TC-SMARTQ-081-U, TC-SMARTQ-081 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-082 | 共享知识库上传：editor 权限成功上传并轮询至终态 | 功能 | P0 | api | TC-SMARTQ-082 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-083 | 共享知识库：来源租户的 API Key 会把它当自有库 | 权限 | P1 | api | TC-SMARTQ-083 | 需真实 SmartQ API 契约验证；需在配置区填写来源租户 API Key 时才能验证；正常情况下将 skip。 |
| TC-SMARTQ-084 | 共享知识库：共享列表为空或缺少目标库时的排查路径 | 异常 | P1 | manual | TC-SMARTQ-084 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单） |
| TC-SMARTQ-085 | 共享知识库：仅通过共享智能体可见的库为只读，不支持上传 | 权限 | P1 | manual | TC-SMARTQ-085 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单） |
| TC-SMARTQ-086 | 共享知识库：有效权限受租户角色上限收敛（viewer 角色→最大 viewer） | 权限 | P1 | unit | TC-SMARTQ-086 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-087 | 共享知识库：共享库搜索可读但不可上传的权限区分 | 权限 | P1 | api | TC-SMARTQ-087 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-088 | 共享知识库：共享库详情 403/404 的错误处理 | 异常 | P1 | api | TC-SMARTQ-088 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-089 | image_info：JSON 字符串需解析为数组后用 | 功能 | P0 | unit | TC-SMARTQ-089 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-090 | image_info：使用 url 而非 original_url 展示，caption 优先 | 功能 | P0 | unit | TC-SMARTQ-090 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-091 | image_info：重复图片去重（优先 original_url） | 边界 | P1 | unit | TC-SMARTQ-091 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-092 | image_info：url 为 2 小时预签名地址，不得缓存复用 | 边界 | P1 | unit | TC-SMARTQ-092 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-093 | image_info：为空或类型为数组时的兼容处理 | 边界 | P1 | unit | TC-SMARTQ-093 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-094 | image_info：非 text 类型或解析异常时的降级 | 异常 | P2 | unit | TC-SMARTQ-094 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-095 | 错误处理 400：请求参数错误的信息透传 | 异常 | P1 | unit | TC-SMARTQ-095 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-096 | 错误处理 401：API Key 无效时停止并提示 | 异常 | P0 | api+unit | TC-SMARTQ-096-U, TC-SMARTQ-096 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-097 | 错误处理 403：无权限访问或共享库降权 | 异常 | P1 | unit | TC-SMARTQ-097 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-098 | 错误处理 404：资源不存在与共享排查路径 | 异常 | P1 | api+unit | TC-SMARTQ-098-U, TC-SMARTQ-098 | 纯规则可判定：rules.js 离线断言；需真实 SmartQ API 契约验证；unit 校验规则，api 校验真实响应 |
| TC-SMARTQ-099 | 错误处理 413：文件过大时提示减小文件或拆分内容 | 异常 | P1 | unit | TC-SMARTQ-099 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-100 | 错误处理 500：短暂等待后重试的边界 | 异常 | P1 | unit | TC-SMARTQ-100 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-101 | 错误响应结构缺失或非 JSON 时的处理 | 异常 | P1 | unit | TC-SMARTQ-101 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-102 | curl 传输失败与 HTTP 状态的非零退出处理 | 异常 | P1 | unit | TC-SMARTQ-102 | 纯规则可判定：rules.js 离线断言 |
| TC-SMARTQ-103 | 触发：查看上传进度与知识条目详情 | 触发 | P1 | api | TC-SMARTQ-103 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-104 | 触发：写入 Markdown 知识 | 触发 | P1 | api | TC-SMARTQ-104 | 需真实 SmartQ API 契约验证 |
| TC-SMARTQ-105 | 触发：编辑与删除知识条目的触发识别 | 触发 | P1 | manual | TC-SMARTQ-105 | 触发话术/智能体行为/人工确认，浏览器无法自动判定（页面人工检查清单） |

## 无单元实现 / 仅 manual 的用例（10 条）

- TC-SMARTQ-001：触发：创建 document + wiki 知识库
- TC-SMARTQ-002：触发：向自有或共享知识库上传文档
- TC-SMARTQ-003：触发：单库混合搜索与跨库语义搜索
- TC-SMARTQ-004：触发：列出知识库与浏览知识内容
- TC-SMARTQ-046：上传文件：上传前写权限门禁被跳过时的防御
- TC-SMARTQ-070：删除知识条目：用户拒绝或未确认时不得删除
- TC-SMARTQ-072：删除知识条目：禁止仅凭模糊标题匹配删除
- TC-SMARTQ-084：共享知识库：共享列表为空或缺少目标库时的排查路径
- TC-SMARTQ-085：共享知识库：仅通过共享智能体可见的库为只读，不支持上传
- TC-SMARTQ-105：触发：编辑与删除知识条目的触发识别

## 仅 API 实现的用例

TC-SMARTQ-021、TC-SMARTQ-028、TC-SMARTQ-029、TC-SMARTQ-031、TC-SMARTQ-032、TC-SMARTQ-033、TC-SMARTQ-034、TC-SMARTQ-035、TC-SMARTQ-036、TC-SMARTQ-039、TC-SMARTQ-045、TC-SMARTQ-047、TC-SMARTQ-048、TC-SMARTQ-055、TC-SMARTQ-061、TC-SMARTQ-063、TC-SMARTQ-064、TC-SMARTQ-066、TC-SMARTQ-067、TC-SMARTQ-068、TC-SMARTQ-069、TC-SMARTQ-073、TC-SMARTQ-082、TC-SMARTQ-083、TC-SMARTQ-087、TC-SMARTQ-088、TC-SMARTQ-103、TC-SMARTQ-104

## 拆分多条 JS 测试的用例

- TC-SMARTQ-012：`TC-SMARTQ-012`（unit）、`TC-SMARTQ-012-B`（unit）
- TC-SMARTQ-013：`TC-SMARTQ-013`（unit）、`TC-SMARTQ-013-API`（api）
- TC-SMARTQ-017：`TC-SMARTQ-017`（unit）、`TC-SMARTQ-017-B`（unit）
- TC-SMARTQ-024：`TC-SMARTQ-024`（unit）、`TC-SMARTQ-024-B`（unit）
- TC-SMARTQ-038：`TC-SMARTQ-038-U`（unit）、`TC-SMARTQ-038`（api）
- TC-SMARTQ-040：`TC-SMARTQ-040-U`（unit）、`TC-SMARTQ-040`（api）
- TC-SMARTQ-044：`TC-SMARTQ-044-U`（unit）、`TC-SMARTQ-044`（api）
- TC-SMARTQ-050：`TC-SMARTQ-050-U`（unit）、`TC-SMARTQ-050`（api）
- TC-SMARTQ-054：`TC-SMARTQ-054-U`（unit）、`TC-SMARTQ-054`（api）
- TC-SMARTQ-057：`TC-SMARTQ-057-U`（unit）、`TC-SMARTQ-057`（api）
- TC-SMARTQ-079：`TC-SMARTQ-079-U`（unit）、`TC-SMARTQ-079`（api）
- TC-SMARTQ-081：`TC-SMARTQ-081-U`（unit）、`TC-SMARTQ-081`（api）
- TC-SMARTQ-096：`TC-SMARTQ-096-U`（unit）、`TC-SMARTQ-096`（api）
- TC-SMARTQ-098：`TC-SMARTQ-098-U`（unit）、`TC-SMARTQ-098`（api）
