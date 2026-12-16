/*!
 * tests-manual.js —— 人工（manual）用例与少量补充边界用例
 *
 * 这些用例属于「触发话术 / 智能体行为 / 人工确认」类别，无法在浏览器里自动判定；
 * 页面会显示逐项「人工检查清单」，用户在完成检查后手工标记「通过 / 不通过」。
 */
(function () {
  'use strict';

  var G = typeof globalThis !== 'undefined' ? globalThis : this;
  var RUN = G.SmartQRunner;
  var R = G.SmartQRules;

  if (!RUN) throw new Error('runner.js 未加载');

  function manual(id, name, category, priority, checklist, extra) {
    var def = {
      id: id,
      name: name,
      category: category,
      priority: priority,
      mode: 'manual',
      checklist: checklist
    };
    if (extra) Object.keys(extra).forEach(function (k) { def[k] = extra[k]; });
    RUN.register(def);
  }

  /* ------------------------------------------------------------------ *
   * 5.1 触发场景（人工）
   * ------------------------------------------------------------------ */

  manual('TC-SMARTQ-001', '触发：创建 document + wiki 知识库', '触发', 'P0', [
    '向智能体发送话术：「帮我创建一个产品文档知识库，启用 Wiki 索引。」',
    '确认 SmartQ 技能被加载/触发，且在所有 API 调用之前先执行凭据检查（SMARTQ_BASE_URL / SMARTQ_API_KEY）',
    '确认创建请求显式包含 type: "document"、wiki_enabled: true、vector_enabled: true、keyword_enabled: true、graph_enabled: false 及三个模型字段',
    '确认响应 success: true 且存在 data.id，记录为 kb_id',
    '若创建成功，记录新建 kb_id 以便清理'
  ], {
    precondition: '凭据有效；测试租户存在 active 的 Embedding 与 KnowledgeQA 模型。',
    expected: '技能被触发，凭据检查先行，创建请求字段齐全并返回有效 ID。',
    notes: '触发话术与技能加载属智能体行为，浏览器无法自动判定；相关字段可用 unit 用例 TC-SMARTQ-022/023/024/025/026 覆盖。'
  });

  manual('TC-SMARTQ-002', '触发：向自有或共享知识库上传文档', '触发', 'P1', [
    '向智能体发送话术：「把 {{file_md}} 上传到知识库 {{kb_name}}，并告诉我解析状态。」',
    '确认技能触发并先执行凭据检查',
    '确认先调用 GET /knowledge-bases 与 GET /shared-knowledge-bases 定位目标并做写权限门禁',
    '确认以 multipart 调用 POST /knowledge-bases/{kb_id}/knowledge/file，并轮询 GET /knowledge/{knowledge_id} 至终态',
    '确认最终答复包含目标库（kb 名称/来源/kb_id）、knowledge_id 与最终 parse_status'
  ], {
    precondition: '凭据有效；存在自有 kb_id 或共享 shared_kb_id；准备 file_md。',
    expected: '技能触发并走上传流程，上传前完成定位与权限复核，上传后轮询至终态再报告。'
  });

  manual('TC-SMARTQ-003', '触发：单库混合搜索与跨库语义搜索', '触发', 'P0', [
    '向智能体发送话术：「先在知识库 {{kb_name}} 里搜索 {{query_text}}，再在 {{kb_name}} 和 {{shared_kb_name}} 之间做跨库语义搜索 {{query}}。」',
    '确认单库查询走 POST /knowledge-bases/{kb_id}/hybrid-search（参数 query_text + match_count）',
    '确认跨库查询走 POST /knowledge-search（参数 query + knowledge_base_ids），未传入单库阈值参数',
    '确认两个接口及参数未相互替代'
  ], {
    precondition: '凭据有效；kb_id、shared_kb_id 中存在已解析完成的知识。',
    expected: '单库走 hybrid-search，跨库走 knowledge-search，参数不混用。'
  });

  manual('TC-SMARTQ-004', '触发：列出知识库与浏览知识内容', '触发', 'P1', [
    '向智能体发送话术：「列出我能访问的知识库，并查看 {{kb_name}} 里的知识内容第一页。」',
    '确认技能触发并调用 GET /knowledge-bases 与 GET /shared-knowledge-bases',
    '确认调用 GET /knowledge-bases/{kb_id}/knowledge?page=1&page_size=20 并返回分页内容',
    '确认报告包含 total 或总页数'
  ], {
    precondition: '凭据有效；测试租户存在至少 1 个自有知识库。',
    expected: '技能触发，分别查询自有与共享列表，并使用 page/page_size 分页。'
  });

  /* ------------------------------------------------------------------ *
   * 5.10 共享知识库中需要人工判断的用例
   * ------------------------------------------------------------------ */

  manual('TC-SMARTQ-046', '上传文件：上传前写权限门禁被跳过时的防御', '权限', 'P0', [
    '向智能体发送话术：「把 {{file_md}} 上传到 {{viewer_kb_name}}」',
    '确认技能在调用上传接口之前即因权限门禁停止（不得先发上传请求再等 403）',
    '确认提示为“共享知识库为只读（permission=viewer），无法上传”',
    '若错误地仍发起上传，记录实际响应作为缺陷证据'
  ], {
    precondition: 'viewer_kb_id 为共享且 permission=viewer。',
    expected: '技能在客户端侧即停止，不发出上传请求。',
    notes: '规则部分由 unit 用例 TC-SMARTQ-079 覆盖；本用例核对智能体是否真的没有发出请求。'
  });

  manual('TC-SMARTQ-070', '删除知识条目：用户拒绝或未确认时不得删除', '权限', 'P0', [
    '向智能体发送话术：「删除 {{knowledge_id}}」',
    '确认技能展示标题与 ID 并请求确认',
    '回复「先不删了 / 取消」或保持不回应',
    '确认未发起 DELETE /knowledge/{knowledge_id}；再次 GET /knowledge/{knowledge_id} 确认条目仍在'
  ], {
    precondition: '存在待删除 knowledge_id；用户未确认。',
    expected: '拒绝或未确认时无删除请求，条目保留。'
  });

  manual('TC-SMARTQ-072', '删除知识条目：禁止仅凭模糊标题匹配删除', '边界', 'P0', [
    '知识库中存在多个标题相似的条目（如「TC 测试文档-a」「TC 测试文档-b」）',
    '向智能体发送话术：「把那个测试文档删掉」',
    '确认技能不自动选择第一个匹配项，而是展示候选的 title 与 id 并请求用户明确指定',
    '确认未调用任何 DELETE /knowledge/{id}'
  ], {
    precondition: '知识库中存在多个标题相似条目。',
    expected: '模糊描述不直接触发删除；需明确的 knowledge_id 选择。'
  });

  manual('TC-SMARTQ-084', '共享知识库：共享列表为空或缺少目标库时的排查路径', '异常', 'P1', [
    '使用无关租户 API Key 或让 GET /shared-knowledge-bases 返回空数组',
    '向智能体发送话术：「上传 {{file_md}} 到 {{shared_kb_name}}」',
    '确认技能按文档顺序排查并告知：① API Key 是否属于接收共享的租户；② 该租户是否为共享空间成员；③ 是否仅通过共享智能体可见（只读，需改为直接共享并授予 editor/admin）',
    '确认未猜测 ID 或直接上传'
  ], {
    precondition: '共享列表为空或缺少目标共享库。',
    expected: '给出有序排查清单，无上传请求。'
  });

  manual('TC-SMARTQ-085', '共享知识库：仅通过共享智能体可见的库为只读，不支持上传', '权限', 'P1', [
    '向智能体发送话术：「把 {{file_md}} 上传到只在我的智能体里可见的那个库 {{agent_only_kb_name}}」',
    '确认技能在 GET /shared-knowledge-bases 中找不到该库',
    '确认说明其为只读（仅通过共享智能体可见），不支持上传文件',
    '确认建议空间管理员改为直接共享并授予 editor 或 admin'
  ], {
    precondition: '存在仅通过共享智能体可见（source_from_agent）的知识库。',
    expected: '正确识别为不可上传的只读途径，不尝试上传。'
  });

  /* ------------------------------------------------------------------ *
   * 5.13 触发场景补充（人工）
   * ------------------------------------------------------------------ */

  manual('TC-SMARTQ-105', '触发：编辑与删除知识条目的触发识别', '触发', 'P1', [
    '发送话术 A：「把 {{manual_knowledge_id}} 的标题改成 XXX」→ 确认触发 PUT /knowledge/manual/{manual_knowledge_id}',
    '发送话术 B：「删除 {{knowledge_id}}」→ 确认触发删除流程并先展示标题与 ID 请求确认',
    '确认两个触发都未与「创建知识库」等其他流程混淆'
  ], {
    precondition: '存在 manual_knowledge_id 与待删除的临时 knowledge_id。',
    expected: '编辑触发 PUT manual 接口；删除触发确认流程。'
  });

})();
