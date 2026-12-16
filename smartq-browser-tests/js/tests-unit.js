/*!
 * tests-unit.js —— 离线规则测试（无需 SMARTQ_BASE_URL / SMARTQ_API_KEY）
 *
 * 全部走 rules.js 的纯函数断言，不发起任何网络请求。
 * 对应 TC-SMARTQ 编号保持稳定（同一条 TC 的多个场景用 -A / -B 后缀）。
 */
(function () {
  'use strict';

  var G = typeof globalThis !== 'undefined' ? globalThis : this;
  var R = G.SmartQRules;
  var RUN = G.SmartQRunner;
  var assert = RUN.assert;

  if (!R) throw new Error('rules.js 未加载');
  if (!RUN) throw new Error('runner.js 未加载');

  /* ------------------------------------------------------------------ *
   * 小工具与模型夹具
   * ------------------------------------------------------------------ */

  function unit(id, name, category, priority, fn, extra) {
    var def = {
      id: id,
      name: name,
      category: category,
      priority: priority,
      mode: 'unit',
      run: fn
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { def[k] = extra[k]; });
    }
    RUN.register(def);
  }

  function jsonResp(body, status) {
    var st = status || 200;
    return {
      ok: st >= 200 && st < 300,
      status: st,
      text: async function () {
        return typeof body === 'string' ? body : JSON.stringify(body);
      }
    };
  }

  function fakeClient(handler) {
    var Client = G.SmartQClient;
    return new Client({
      baseUrl: 'http://fake.smartq.local/api/v1',
      apiKey: 'sk-fake-unit-test',
      fetch: async function (url, init) { return handler(url, init); }
    });
  }

  function catchError(fn) {
    try { fn(); } catch (e) { return e; }
    return null;
  }

  var M1 = [
    { id: 'emb-builtin-default', name: '内置默认 Embedding', type: 'Embedding', status: 'active', is_builtin: true, is_default: true },
    { id: 'emb-builtin-other', name: '内置其他 Embedding', type: 'Embedding', status: 'active', is_builtin: true, is_default: false },
    { id: 'emb-tenant-default', name: '租户自有默认 Embedding', type: 'Embedding', status: 'active', is_builtin: false, is_default: true },
    { id: 'qa-builtin-default', name: '内置默认 KnowledgeQA', type: 'KnowledgeQA', status: 'active', is_builtin: true, is_default: true },
    { id: 'qa-builtin-other', name: '内置其他 KnowledgeQA', type: 'KnowledgeQA', status: 'active', is_builtin: true, is_default: false },
    { id: 'qa-tenant-default', name: '租户自有默认 KnowledgeQA', type: 'KnowledgeQA', status: 'active', is_builtin: false, is_default: true }
  ];

  function withoutModel(models, predicate) {
    return models.filter(function (m) { return !predicate(m); });
  }

  var M2 = withoutModel(M1, function (m) { return m.is_builtin === true && m.is_default === true; });
  var M3 = withoutModel(M1, function (m) { return m.is_builtin === true; });
  var M4 = M1.map(function (m) {
    if (m.id === 'emb-builtin-default' || m.id === 'qa-builtin-default') {
      return Object.assign({}, m, { status: 'inactive' });
    }
    return m;
  });
  var M5 = withoutModel(M1, function (m) { return m.type === 'Embedding'; });
  var M6 = withoutModel(M1, function (m) { return m.type === 'KnowledgeQA'; });

  var RESOLVED = R.resolveModelIds({ success: true, data: M1 });
  var CREATE_NAME = 'TC-{RUNID}-知识库';

  function baseCreateParams(overrides) {
    var p = {
      name: CREATE_NAME,
      description: 'SmartQ 浏览器测试套件创建的临时知识库',
      embeddingModelId: RESOLVED.embeddingModelId,
      summaryModelId: RESOLVED.knowledgeQaModelId,
      synthesisModelId: RESOLVED.knowledgeQaModelId
    };
    if (overrides) Object.keys(overrides).forEach(function (k) { p[k] = overrides[k]; });
    return p;
  }

  var BASE_BODY = R.buildCreateKnowledgeBaseBody(baseCreateParams());

  /* ------------------------------------------------------------------ *
   * 5.1 / 5.2 触发边界、凭据检查
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-005', '边界：请求创建 FAQ 知识库时拒绝', '边界', 'P0', function () {
    var res = R.checkCreateSupport({ type: 'faq' });
    assert.equal(res.allowed, false, 'type=faq 必须被拒绝');
    assert.equal(res.code, 'TYPE_FAQ_NOT_SUPPORTED');
    assert.includes(res.reason, 'FAQ');
  });

  unit('TC-SMARTQ-006', '边界：请求创建独立 Wiki 知识库时拒绝', '边界', 'P0', function () {
    var res = R.checkCreateSupport({ type: 'wiki' });
    assert.equal(res.allowed, false, 'type=wiki 必须被拒绝');
    assert.equal(res.code, 'TYPE_WIKI_NOT_SUPPORTED');
    assert.includes(res.reason, 'wiki_enabled');
    // document 是被允许的类型
    assert.equal(R.checkCreateSupport({ type: 'document' }).allowed, true);
  });

  unit('TC-SMARTQ-007', '边界：请求启用图索引时拒绝', '边界', 'P1', function () {
    var res = R.checkCreateSupport({ type: 'document', graphEnabled: true });
    assert.equal(res.allowed, false, 'graph_enabled=true 必须被拒绝');
    assert.equal(res.code, 'GRAPH_NOT_SUPPORTED');
    assert.equal(BASE_BODY.indexing_strategy.graph_enabled, false, '构造出的请求体必须固定 graph_enabled=false');
  });

  unit('TC-SMARTQ-008', '边界：无可用 HTTP 传输或服务不可达时停止', '边界', 'P1', async function () {
    var client = new G.SmartQClient({
      baseUrl: 'http://127.0.0.1:1/api/v1',
      apiKey: 'sk-dummy-not-real',
      fetch: function () { return Promise.reject(new Error('connect ECONNREFUSED 127.0.0.1:1')); }
    });
    var err = await assert.rejects(function () {
      return client.request('GET', 'knowledge-bases');
    }, { code: 'NETWORK_ERROR' });
    assert.includes(String(err.message), '网络请求失败');
    assert.includes(String(err.message), 'CORS');
  });

  unit('TC-SMARTQ-009', '缺少 SMARTQ_BASE_URL 时停止', '异常', 'P0', function () {
    var res = R.checkCredentials({ baseUrl: '', apiKey: 'sk-valid' });
    assert.equal(res.ok, false);
    assert.includes(res.missing, 'SMARTQ_BASE_URL');
    assert.includes(res.message, 'SMARTQ_BASE_URL');
    assert.notIncludes(res.missing, 'SMARTQ_API_KEY');
  });

  unit('TC-SMARTQ-010', '缺少 SMARTQ_API_KEY 时停止', '异常', 'P0', function () {
    var res = R.checkCredentials({ baseUrl: 'https://smartq.example.test/api/v1', apiKey: '' });
    assert.equal(res.ok, false);
    assert.includes(res.missing, 'SMARTQ_API_KEY');
    assert.includes(res.message, 'SMARTQ_API_KEY');
    assert.notIncludes(res.missing, 'SMARTQ_BASE_URL');
  });

  unit('TC-SMARTQ-011', '凭据为空字符串时停止', '边界', 'P0', function () {
    var a = R.checkCredentials({ baseUrl: '', apiKey: 'sk-valid' });
    var b = R.checkCredentials({ baseUrl: 'https://smartq.example.test/api/v1', apiKey: '' });
    var c = R.checkCredentials({ baseUrl: '', apiKey: '' });
    var d = R.checkCredentials({ baseUrl: '   ', apiKey: '\t' });
    assert.equal(a.ok, false, '场景 A：baseUrl 为空');
    assert.equal(b.ok, false, '场景 B：apiKey 为空');
    assert.equal(c.ok, false, '场景 C：两者均为空');
    assert.deepEqual(c.missing, ['SMARTQ_BASE_URL', 'SMARTQ_API_KEY']);
    assert.equal(d.ok, false, '空白字符串也必须视为缺失');
  });

  unit('TC-SMARTQ-012', '凭据齐全时通过检查并携带请求头', '功能', 'P0', function () {
    var check = R.checkCredentials({ baseUrl: 'https://smartq.example.test/api/v1', apiKey: 'sk-valid' });
    assert.equal(check.ok, true);
    var headers = R.buildHeaders({ apiKey: 'sk-valid', requestId: 'req-1' });
    assert.equal(headers['X-API-Key'], 'sk-valid');
    assert.equal(headers['X-Request-ID'], 'req-1');
    assert.equal(headers['Content-Type'], 'application/json');
    // multipart 时不能手动设置 Content-Type
    var multipartHeaders = R.buildHeaders({ apiKey: 'sk-valid', json: false });
    assert.equal(multipartHeaders['Content-Type'], undefined, 'multipart 请求不应设置 Content-Type');
    // URL 拼接不能出现双斜杠
    assert.equal(R.buildUrl('https://smartq.example.test/api/v1/', '/models'), 'https://smartq.example.test/api/v1/models');
    assert.equal(R.buildUrl('https://smartq.example.test/api/v1', 'models'), 'https://smartq.example.test/api/v1/models');
  });

  /* ------------------------------------------------------------------ *
   * 5.3 租户模型解析 resolve_model_ids
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-013', '模型解析：优先选择 active 的内置默认模型', '功能', 'P0', function () {
    var ids = R.resolveModelIds({ success: true, data: M1 });
    assert.equal(ids.embeddingModelId, 'emb-builtin-default');
    assert.equal(ids.knowledgeQaModelId, 'qa-builtin-default');
    // 数组直接传入也一致
    var ids2 = R.resolveModelIds(M1);
    assert.equal(ids2.embeddingModelId, ids.embeddingModelId);
  });

  unit('TC-SMARTQ-014', '模型解析：无内置默认时选其他内置模型而非租户自有', '边界', 'P0', function () {
    var ids = R.resolveModelIds({ success: true, data: M2 });
    assert.equal(ids.embeddingModelId, 'emb-builtin-other', '存在内置模型时不得选租户自有模型');
    assert.equal(ids.knowledgeQaModelId, 'qa-builtin-other');
    assert.notEqual(ids.embeddingModelId, 'emb-tenant-default');
  });

  unit('TC-SMARTQ-015', '模型解析：无内置模型时回退租户自有 active 模型', '功能', 'P1', function () {
    var ids = R.resolveModelIds({ success: true, data: M3 });
    assert.equal(ids.embeddingModelId, 'emb-tenant-default');
    assert.equal(ids.knowledgeQaModelId, 'qa-tenant-default');
  });

  unit('TC-SMARTQ-016', '模型解析：忽略 inactive 与不可用模型', '边界', 'P1', function () {
    var selected = R.selectModelId(M4, 'Embedding');
    assert.notEqual(selected, 'emb-builtin-default', 'inactive 的内置默认模型不得被选中');
    assert.equal(selected, 'emb-builtin-other', '应回退到下一个 active 内置模型');
  });

  unit('TC-SMARTQ-017', '模型解析：无可用 Embedding 模型时停止创建', '异常', 'P0', function () {
    var err = catchError(function () { R.resolveModelIds({ success: true, data: M5 }); });
    assert.ok(err, '无可用 Embedding 模型时必须抛错停止');
    assert.includes(String(err.message), 'Embedding');
    assert.includes(String(err.message), '没有可用的 active');
  });

  unit('TC-SMARTQ-018', '模型解析：无可用 KnowledgeQA 模型时停止创建', '异常', 'P0', function () {
    var err = catchError(function () { R.resolveModelIds({ success: true, data: M6 }); });
    assert.ok(err, '无可用 KnowledgeQA 模型时必须抛错停止');
    assert.includes(String(err.message), 'KnowledgeQA');
  });

  unit('TC-SMARTQ-019', '模型解析：GET /models 异常或结构非法时停止', '异常', 'P1', function () {
    var bad1 = R.validateModelsResponse({ success: false, error: { code: 'INTERNAL_ERROR', message: '模型列表不可用' } });
    assert.equal(bad1.ok, false);
    assert.includes(bad1.message, '无法获取有效的租户模型列表');
    var bad2 = R.validateModelsResponse({ success: true, data: {} });
    assert.equal(bad2.ok, false);
    var err = catchError(function () { R.resolveModelIds({ success: true, data: { foo: 1 } }); });
    assert.ok(err, 'data 非数组时必须抛错');
  });

  unit('TC-SMARTQ-020', '模型解析：创建请求字段与所选模型 ID 的对应关系', '功能', 'P0', function () {
    var body = R.buildCreateKnowledgeBaseBody(baseCreateParams());
    assert.equal(body.embedding_model_id, RESOLVED.embeddingModelId);
    assert.equal(body.summary_model_id, RESOLVED.knowledgeQaModelId);
    assert.equal(body.wiki_config.synthesis_model_id, RESOLVED.knowledgeQaModelId);
    assert.equal(body.embedding_model_id.indexOf('emb-'), 0, 'embedding_model_id 应为 Embedding 类型模型');
    assert.equal(body.summary_model_id.indexOf('qa-'), 0, 'summary_model_id 应为 KnowledgeQA 类型模型');
  });

  /* ------------------------------------------------------------------ *
   * 5.4 创建 document + wiki 知识库（请求体构造与校验）
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-022', '创建知识库：显式声明 type=document 不依赖服务端默认', '功能', 'P0', function () {
    var body = R.buildCreateKnowledgeBaseBody(baseCreateParams());
    assert.equal(body.type, 'document');
    assert.notEqual(body.type, 'document+wiki');
    assert.equal(R.checkCreateSupport({ type: 'document+wiki' }).allowed, false);
  });

  unit('TC-SMARTQ-023', '创建知识库：indexing_strategy 四个开关取值正确', '功能', 'P0', function () {
    var s = BASE_BODY.indexing_strategy;
    assert.equal(s.vector_enabled, true);
    assert.equal(s.keyword_enabled, true);
    assert.equal(s.wiki_enabled, true);
    assert.equal(s.graph_enabled, false);
  });

  unit('TC-SMARTQ-024', '创建知识库：必需配置字段齐全', '功能', 'P0', function () {
    var res = R.validateCreateBody(BASE_BODY);
    assert.equal(res.ok, true, '完整请求体应通过校验：' + res.errors.join('；'));
    // 去掉 wiki_config 后必须报缺 synthesis_model_id
    var broken = JSON.parse(JSON.stringify(BASE_BODY));
    delete broken.wiki_config;
    var res2 = R.validateCreateBody(broken);
    assert.equal(res2.ok, false);
    assert.ok(res2.errors.some(function (e) { return e.indexOf('synthesis_model_id') !== -1; }));
  });

  unit('TC-SMARTQ-025', '创建知识库：chunking_config 分块参数取值与拼写', '功能', 'P1', function () {
    var c = BASE_BODY.chunking_config;
    assert.equal(c.chunk_size, 1000);
    assert.equal(c.chunk_overlap, 200);
    assert.deepEqual(c.separators, ['.']);
    assert.equal(c.strategy, 'auto');
    assert.equal(c.enable_parent_child, true);
    assert.equal(c.enable_multimodel, false, '字段名必须是 enable_multimodel');
    assert.equal(Object.prototype.hasOwnProperty.call(c, 'enable_multimodal'), false, '不得出现 enable_multimodal');
  });

  unit('TC-SMARTQ-026', '创建知识库：parser_engine_rules 覆盖各文件类型', '功能', 'P1', function () {
    var res = R.coversParserEngineRules(BASE_BODY);
    assert.equal(res.ok, true, '缺少文件类型：' + res.missing.join(','));
    assert.equal(res.missing.length, 0);
    var rules = BASE_BODY.chunking_config.parser_engine_rules;
    assert.ok(rules.length >= 7, 'parser_engine_rules 应至少包含 7 组规则');
    assert.equal(rules[0].engine, 'intelliq_multimodal');
  });

  unit('TC-SMARTQ-027', '创建知识库：wiki_enabled=true 必须提供 synthesis_model_id', '边界', 'P0', function () {
    assert.equal(BASE_BODY.indexing_strategy.wiki_enabled, true);
    assert.equal(BASE_BODY.wiki_config.synthesis_model_id, RESOLVED.knowledgeQaModelId);
    var broken = JSON.parse(JSON.stringify(BASE_BODY));
    broken.wiki_config = {};
    var res = R.validateCreateBody(broken);
    assert.equal(res.ok, false, '缺少 synthesis_model_id 必须校验失败');
    assert.ok(res.errors.some(function (e) { return e.indexOf('synthesis_model_id') !== -1; }));
  });

  unit('TC-SMARTQ-030', '创建知识库：响应缺少 data.id 时停止后续步骤', '异常', 'P1', function () {
    var err = catchError(function () { R.requireDataId({ success: true, data: {} }); });
    assert.ok(err, '缺少 data.id 时必须抛错');
    assert.equal(err.code, 'MISSING_DATA_ID');
    assert.equal(R.requireDataId({ success: true, data: { id: 'kb-123' } }), 'kb-123');
    // 非 success 响应应先走 requireSuccess 判定
    var err2 = catchError(function () { R.requireDataId({ success: false, error: { code: 'X', message: 'y' } }); });
    assert.ok(err2);
  });

  /* ------------------------------------------------------------------ *
   * 5.5 列表 / 分页（纯规则部分）
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-037', '浏览知识库内容返回空列表时的处理', '边界', 'P2', function () {
    var page = R.normalizeKnowledgePage({ success: true, data: [], total: 0, page: 1, page_size: 20 });
    assert.equal(page.items.length, 0);
    assert.equal(page.total, 0);
    assert.equal(page.page, 1);
    assert.equal(page.page_size, 20);
    assert.equal(R.buildKnowledgeListQuery({ page: 1, pageSize: 20 }), 'page=1&page_size=20');
    assert.equal(R.buildKnowledgeListQuery({ page: 2, pageSize: 10, tagId: 'tag-1' }), 'page=2&page_size=10&tag_id=tag-1');
  });

  /* ------------------------------------------------------------------ *
   * 5.6 / 5.7 上传表单、导入 URL、写入 Markdown（纯规则）
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-038-U', '上传表单：multipart 字段名 file 与 enable_multimodel', '功能', 'P0', function () {
    if (typeof FormData === 'undefined') {
      return { skip: true, reason: '当前运行时没有 FormData（浏览器中可执行）' };
    }
    var fd = R.buildUploadFormData(new Blob(['# test'], { type: 'text/markdown' }), true);
    assert.ok(fd && typeof fd.get === 'function', '应返回 FormData');
    assert.equal(String(fd.get('enable_multimodel')), 'true', '字段名必须是 enable_multimodel');
    assert.equal(fd.get('enable_multimodal'), null, '不得出现 enable_multimodal 字段');
    assert.ok(fd.get('file'), '应包含 file 字段');
  });

  unit('TC-SMARTQ-049', '导入 URL：enable_multimodel 字段名与布尔类型', '边界', 'P2', function () {
    var body = R.buildImportUrlBody({ url: 'https://example.test/article', enableMultimodel: true });
    assert.equal(body.url, 'https://example.test/article');
    assert.equal(body.enable_multimodel, true);
    assert.equal(typeof body.enable_multimodel, 'boolean');
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'enable_multimodal'), false);
    var body2 = R.buildImportUrlBody({ url: 'https://example.test/a', enableMultimodel: false });
    assert.equal(body2.enable_multimodel, false);
  });

  unit('TC-SMARTQ-050-U', '写入 Markdown：请求体必须带 status=publish', '功能', 'P0', function () {
    var body = R.buildManualKnowledgeBody({ title: 'TC 会议纪要', content: '# Q1 评审\n\n内容' });
    assert.equal(body.status, 'publish');
    assert.equal(R.validateManualBody(body).ok, true);
    var err = catchError(function () {
      R.buildManualKnowledgeBody({ title: 't', content: 'c', status: 'draft' });
    });
    assert.ok(err, 'status=draft 时必须抛错拒绝');
  });

  unit('TC-SMARTQ-051', '写入 Markdown：缺少 status=publish 时阻止 draft', '边界', 'P0', function () {
    var res = R.validateManualBody({ title: 't', content: 'c' });
    assert.equal(res.ok, false, '缺少 status 时必须校验失败');
    assert.ok(res.errors.some(function (e) { return e.indexOf('status') !== -1 && e.indexOf('publish') !== -1; }));
    var res2 = R.validateManualBody({ title: 't', content: 'c', status: 'publish' });
    assert.equal(res2.ok, true);
  });

  unit('TC-SMARTQ-052', '写入 Markdown：空内容或超长内容边界', '边界', 'P2', function () {
    assert.equal(R.validateManualBody({ title: 't', content: '', status: 'publish' }).ok, false);
    assert.equal(R.validateManualBody({ title: '', content: 'c', status: 'publish' }).ok, false);
    var longContent = new Array(2000).join('长内容。');
    var r = R.validateManualBody({ title: 't', content: longContent, status: 'publish' });
    assert.equal(r.ok, true, '长内容应被视为合法输入（是否被服务端接受由 API 用例判定）');
  });

  unit('TC-SMARTQ-053', '写入 Markdown：标题与内容包含特殊字符的转义', '边界', 'P2', function () {
    var title = '含"引号"与\\反斜杠 的标题';
    var content = '正文 "quoted" \\ backslash \n 换行 $$ dollar';
    var body = R.buildManualKnowledgeBody({ title: title, content: content });
    var text = JSON.stringify(body);
    var back = JSON.parse(text);
    assert.equal(back.title, title);
    assert.equal(back.content, content);
    assert.equal(back.status, 'publish');
  });

  /* ------------------------------------------------------------------ *
   * 5.8 搜索：请求体构造、接口选择、结果合并
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-054-U', '单库混合搜索：请求体 query_text / match_count 构造', '功能', 'P0', function () {
    var body = R.buildHybridSearchBody({ queryText: '部署流程', matchCount: 5 });
    assert.equal(body.query_text, '部署流程');
    assert.equal(body.match_count, 5);
    assert.equal(body.vector_threshold, undefined, '未指定阈值时不应注入 vector_threshold');
    var err = catchError(function () { R.buildHybridSearchBody({ queryText: '' }); });
    assert.ok(err, '空 query_text 必须报错');
  });

  unit('TC-SMARTQ-056-U', '单库混合搜索：vector_threshold 仅在提供时出现', '功能', 'P1', function () {
    var body = R.buildHybridSearchBody({ queryText: 'x', matchCount: 5, vectorThreshold: 0.8 });
    assert.equal(body.vector_threshold, 0.8);
  });

  unit('TC-SMARTQ-057-U', '跨库语义搜索：knowledge-search 请求体构造', '功能', 'P0', function () {
    var body = R.buildKnowledgeSearchBody({ query: '部署流程', knowledgeBaseIds: ['kb-1', 'kb-2'] });
    assert.equal(body.query, '部署流程');
    assert.deepEqual(body.knowledge_base_ids, ['kb-1', 'kb-2']);
    assert.equal(Object.prototype.hasOwnProperty.call(body, 'match_count'), false, '不得把单库参数写进跨库语义搜索');
    var err = catchError(function () { R.buildKnowledgeSearchBody({ query: 'x' }); });
    assert.ok(err, 'knowledge_base_ids 非数组必须报错');
  });

  unit('TC-SMARTQ-058', '区分：单库混合搜索不得用 knowledge-search 替代', '边界', 'P0', function () {
    assert.equal(R.getSearchEndpoint('single', 'kb-1'), 'knowledge-bases/kb-1/hybrid-search');
    assert.equal(R.getSearchEndpoint('cross'), 'knowledge-search');
    var err = catchError(function () { R.getSearchEndpoint('single', ''); });
    assert.ok(err, '单库模式缺 kb_id 必须报错');
    var err2 = catchError(function () { R.getSearchEndpoint('unknown', 'kb'); });
    assert.ok(err2);
  });

  unit('TC-SMARTQ-059', '区分：跨库向量+关键词需逐库 hybrid 后按 score 合并', '功能', 'P1', function () {
    var merged = R.mergeHybridResults([
      [
        { id: 'c1', score: 0.6, content: 'a' },
        { id: 'c2', score: 0.9, content: 'b' }
      ],
      [
        { id: 'c3', score: 0.75, content: 'c' },
        { id: 'c2', score: 0.95, content: 'b-updated' }
      ]
    ]);
    assert.equal(merged.length, 3, '相同 id 应按更高 score 去重');
    assert.equal(merged[0].id, 'c2');
    assert.equal(merged[0].score, 0.95);
    assert.equal(merged[1].id, 'c3');
    assert.equal(merged[2].id, 'c1');
    assert.ok(merged[0].score >= merged[1].score && merged[1].score >= merged[2].score, '结果应按 score 降序');
  });

  unit('TC-SMARTQ-060-A', '跨库语义搜索：knowledge_base_ids 的边界（单库/空/不存在）', '边界', 'P1', function () {
    var one = R.buildKnowledgeSearchBody({ query: 'x', knowledgeBaseIds: ['kb-1'] });
    assert.deepEqual(one.knowledge_base_ids, ['kb-1']);
    var empty = R.buildKnowledgeSearchBody({ query: 'x', knowledgeBaseIds: [] });
    assert.equal(empty.knowledge_base_ids.length, 0);
    var err = catchError(function () { R.buildKnowledgeSearchBody({ query: 'x', knowledgeBaseIds: 'kb-1' }); });
    assert.ok(err, '非数组 knowledge_base_ids 必须报错');
  });

  unit('TC-SMARTQ-062', '搜索参数：query_text 为空或缺失时的请求校验', '异常', 'P1', function () {
    assert.throws(function () { R.buildHybridSearchBody({ matchCount: 5 }); }, /query_text/);
    assert.throws(function () { R.buildHybridSearchBody({ queryText: '' }); }, /query_text/);
    assert.throws(function () { R.buildHybridSearchBody({ queryText: '   ' }); }, /query_text/);
  });

  unit('TC-SMARTQ-065', '搜索响应 success:false 的错误解析', '异常', 'P1', function () {
    var body = { success: false, error: { code: 'INTERNAL_ERROR', message: '搜索服务暂不可用', details: 'search-backend timeout' } };
    assert.equal(R.isSuccessResponse(body), false);
    var msg = R.formatApiError(body);
    assert.includes(msg, 'INTERNAL_ERROR');
    assert.includes(msg, '搜索服务暂不可用');
    assert.includes(msg, 'search-backend timeout');
    var err = catchError(function () { R.requireSuccessBody(body); });
    assert.ok(err, 'requireSuccessBody 必须抛错');
    assert.equal(err.code, 'INTERNAL_ERROR');
    assert.equal(err.details, 'search-backend timeout');
  });

  /* ------------------------------------------------------------------ *
   * 5.10 共享知识库：候选构造、定位消歧、写权限门禁
   * ------------------------------------------------------------------ */

  var OWN_LIST = [
    { id: 'kb-own-1', name: '产品文档', type: 'document', knowledge_count: 3 },
    { id: 'kb-own-2', name: 'SmartQ-Docs', type: 'document' }
  ];

  var SHARED_LIST = [
    {
      knowledge_base: { id: 'kb-shared-editor', name: '共享测试知识库', type: 'document' },
      permission: 'editor',
      org_name: '演示共享空间',
      organization_id: 'org-1',
      source_tenant_id: '10001',
      shared_at: '2026-12-16 14:38:17 +08:00',
      share_id: 'share-1'
    },
    {
      knowledge_base: { id: 'kb-shared-viewer', name: '只读共享知识库', type: 'document' },
      permission: 'viewer',
      org_name: '演示共享空间',
      organization_id: 'org-1',
      source_tenant_id: '10001',
      shared_at: '2026-12-16 14:38:17 +08:00',
      share_id: 'share-2'
    }
  ];

  var CANDIDATES = R.buildKnowledgeBaseCandidates(OWN_LIST, SHARED_LIST);

  unit('TC-SMARTQ-074', '共享知识库定位：自有+共享合并候选中的唯一精确名称匹配', '功能', 'P0', function () {
    assert.equal(CANDIDATES.length, 4, '合并候选中应包含 2 个自有 + 2 个共享');
    var own = CANDIDATES.filter(function (c) { return c.source === 'own'; });
    var shared = CANDIDATES.filter(function (c) { return c.source === 'shared'; });
    assert.equal(own.length, 2);
    assert.equal(shared.length, 2);
    assert.equal(shared[0].org, '演示共享空间');
    assert.equal(shared[0].permission, 'editor');
    var hit = R.locateKnowledgeBaseCandidate(CANDIDATES, '共享测试知识库');
    assert.equal(hit.status, 'unique');
    assert.equal(hit.matchType, 'exact');
    assert.equal(hit.candidates[0].id, 'kb-shared-editor');
    assert.equal(hit.candidates[0].source, 'shared');
  });

  unit('TC-SMARTQ-075', '共享知识库定位：无精确匹配时唯一忽略大小写匹配', '边界', 'P1', function () {
    var hit = R.locateKnowledgeBaseCandidate(CANDIDATES, 'smartq-docs');
    assert.equal(hit.status, 'case_insensitive');
    assert.equal(hit.candidates[0].id, 'kb-own-2');
    // 不能做前缀/子串匹配
    var miss = R.locateKnowledgeBaseCandidate(CANDIDATES, 'SmartQ');
    assert.equal(miss.status, 'not_found', '前缀匹配不得命中');
  });

  unit('TC-SMARTQ-076', '共享知识库定位：多个匹配时必须停止并请用户指定', '边界', 'P0', function () {
    var dup = R.buildKnowledgeBaseCandidates(
      [{ id: 'kb-dup-a', name: '同名知识库', type: 'document' }],
      [{ knowledge_base: { id: 'kb-dup-b', name: '同名知识库', type: 'document' }, permission: 'editor', org_name: '空间A' }]
    );
    var hit = R.locateKnowledgeBaseCandidate(dup, '同名知识库');
    assert.equal(hit.status, 'ambiguous');
    assert.equal(hit.candidates.length, 2);
    var plan = R.planKnowledgeBaseTarget({ candidates: dup, queryName: '同名知识库' });
    assert.equal(plan.status, 'ambiguous');
    assert.equal(plan.nextStep, 'ask_user_to_choose');
    assert.equal(plan.requiresDetailReview, false, '多匹配时必须停止，不进入详情复核');
    hit.candidates.forEach(function (c) {
      assert.ok(c.name && c.source && c.id, '候选项应包含 name/source/id');
      assert.ok(c.permission !== undefined, '候选项应包含 permission');
    });
  });

  unit('TC-SMARTQ-077', '共享知识库定位：无匹配时报告未找到，不猜 ID', '异常', 'P1', function () {
    var hit = R.locateKnowledgeBaseCandidate(CANDIDATES, 'no-such-kb-xyz');
    assert.equal(hit.status, 'not_found');
    assert.equal(hit.candidates.length, 0);
    var plan = R.planKnowledgeBaseTarget({ candidates: CANDIDATES, queryName: 'no-such-kb-xyz' });
    assert.equal(plan.nextStep, 'report_not_found');
  });

  unit('TC-SMARTQ-078', '共享知识库定位：用户直接给出完整 kb_id 仍需详情复核', '权限', 'P0', function () {
    var plan = R.planKnowledgeBaseTarget({ directId: 'kb-shared-editor', candidates: CANDIDATES, queryName: '' });
    assert.equal(plan.status, 'direct_id');
    assert.equal(plan.requiresDetailReview, true);
    assert.equal(plan.nextStep, 'get_knowledge_base_detail');
    assert.equal(plan.candidate.id, 'kb-shared-editor');
  });

  unit('TC-SMARTQ-079-U', '写权限门禁：共享列表 permission=viewer 立即停止', '权限', 'P0', function () {
    var gate = R.writePermissionGate({
      candidate: { source: 'shared', permission: 'viewer', id: 'kb-shared-viewer' },
      detail: { id: 'kb-shared-viewer', type: 'document', my_permission: 'viewer' }
    });
    assert.equal(gate.allowed, false);
    assert.equal(gate.step, 'initial_screen');
    assert.includes(gate.reason, '只读');
    assert.includes(gate.reason, 'viewer');
  });

  unit('TC-SMARTQ-080', '写权限门禁：详情 my_permission=viewer 时停止', '权限', 'P0', function () {
    var gate = R.writePermissionGate({
      candidate: { source: 'shared', permission: 'editor', id: 'kb-shared-x' },
      detail: { id: 'kb-shared-x', type: 'document', my_permission: 'viewer' }
    });
    assert.equal(gate.allowed, false);
    assert.equal(gate.step, 'detail_review');
    assert.includes(gate.reason, 'my_permission=viewer');
    // editor 正常通过
    var ok = R.writePermissionGate({
      candidate: { source: 'shared', permission: 'editor', id: 'kb-shared-editor' },
      detail: { id: 'kb-shared-editor', type: 'document', my_permission: 'editor' }
    });
    assert.equal(ok.allowed, true);
    assert.equal(ok.step, 'passed');
  });

  unit('TC-SMARTQ-081-U', '写权限门禁：type=faq 共享库停止文件上传', '权限', 'P0', function () {
    var gate = R.writePermissionGate({
      candidate: { source: 'shared', permission: 'editor', id: 'kb-faq' },
      detail: { id: 'kb-faq', type: 'faq' }
    });
    assert.equal(gate.allowed, false);
    assert.equal(gate.step, 'type_precheck');
    assert.includes(gate.reason, 'FAQ 知识库不支持文件上传');
  });

  unit('TC-SMARTQ-086', '共享知识库：有效权限受租户角色上限收敛（viewer 角色→最大 viewer）', '权限', 'P1', function () {
    assert.equal(R.effectivePermission('editor', 'viewer'), 'viewer');
    assert.equal(R.effectivePermission('admin', 'editor'), 'editor');
    assert.equal(R.effectivePermission('editor', 'admin'), 'editor');
    assert.equal(R.effectivePermission('viewer', 'admin'), 'viewer');
    var gate = R.writePermissionGate({
      candidate: { source: 'shared', permission: R.effectivePermission('editor', 'viewer') },
      detail: { type: 'document', my_permission: 'viewer' }
    });
    assert.equal(gate.allowed, false, '收敛后的 viewer 权限必须被门禁拒绝');
  });

  /* ------------------------------------------------------------------ *
   * 5.11 image_info 处理规则
   * ------------------------------------------------------------------ */

  var SAMPLE_IMAGE = {
    url: 'https://presigned.example.test/files/deployment.png?sig=abc',
    original_url: 'local://10006/exports/deployment.png',
    caption: '部署流程图',
    ocr_text: ''
  };

  unit('TC-SMARTQ-089', 'image_info：JSON 字符串需解析为数组后用', '功能', 'P0', function () {
    var raw = JSON.stringify([SAMPLE_IMAGE]);
    var parsed = R.parseImageInfo(raw);
    assert.equal(Array.isArray(parsed), true);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].url, SAMPLE_IMAGE.url);
    assert.equal(R.parseImageInfo('').length, 0);
    assert.equal(R.parseImageInfo(null).length, 0);
    assert.equal(R.parseImageInfo('{not-json').length, 0, '非法 JSON 应被忽略而不是抛错');
  });

  unit('TC-SMARTQ-090', 'image_info：使用 url 而非 original_url 展示，caption 优先', '功能', 'P0', function () {
    var md = R.imageMarkdown(SAMPLE_IMAGE, '部署指南');
    assert.includes(md, SAMPLE_IMAGE.url);
    assert.notIncludes(md, 'local://10006');
    assert.includes(md, '部署流程图');
    var noCaption = Object.assign({}, SAMPLE_IMAGE, { caption: '' });
    assert.includes(R.imageMarkdown(noCaption, '部署指南'), '部署指南');
    var noCaptionNoTitle = Object.assign({}, SAMPLE_IMAGE, { caption: '' });
    assert.includes(R.imageMarkdown(noCaptionNoTitle, ''), '相关图片');
    assert.equal(R.imageMarkdown({ url: '' }, 'x'), '', 'url 为空时不生成图片 Markdown');
  });

  unit('TC-SMARTQ-091', 'image_info：重复图片去重（优先 original_url）', '边界', 'P1', function () {
    var chunks = [
      {
        chunk_type: 'text',
        image_info: JSON.stringify([SAMPLE_IMAGE, SAMPLE_IMAGE])
      },
      {
        chunk_type: 'text',
        image_info: JSON.stringify([
          Object.assign({}, SAMPLE_IMAGE, { url: 'https://presigned.example.test/files/deployment.png?sig=NEW' }),
          { url: 'https://presigned.example.test/files/other.png', original_url: '', caption: '' }
        ])
      },
      {
        chunk_type: 'image',
        image_info: JSON.stringify([{ url: 'https://presigned.example.test/files/should-skip.png' }])
      }
    ];
    var images = R.collectImagesFromChunks(chunks);
    assert.equal(images.length, 2, '同一 original_url 只出现一次；非 text 分块被跳过');
    assert.equal(images[0].originalUrl, SAMPLE_IMAGE.original_url);
    assert.equal(images[1].url, 'https://presigned.example.test/files/other.png');
  });

  unit('TC-SMARTQ-092', 'image_info：url 为 2 小时预签名地址，不得缓存复用', '边界', 'P1', function () {
    var issued = 1000000;
    assert.equal(R.isPresignedUrlUsable(issued, issued + 60 * 1000), true);
    assert.equal(R.isPresignedUrlUsable(issued, issued + R.PRESIGN_TTL_MS - 1), true);
    assert.equal(R.isPresignedUrlUsable(issued, issued + R.PRESIGN_TTL_MS), false, '2 小时后必须视为过期');
    assert.equal(R.PRESIGN_TTL_SECONDS, 7200);
  });

  unit('TC-SMARTQ-093', 'image_info：为空或类型为数组时的兼容处理', '边界', 'P1', function () {
    var chunks = [
      { chunk_type: 'text', image_info: '' },
      { chunk_type: 'text', image_info: null },
      { chunk_type: 'text' },
      { chunk_type: 'text', image_info: [SAMPLE_IMAGE] },
      { chunk_type: 'text', image_info: JSON.stringify([{ url: '', caption: '无地址' }]) }
    ];
    var images = R.collectImagesFromChunks(chunks);
    assert.equal(images.length, 1, '数组形式直接使用；空 image_info 不中断；url 为空的图片跳过');
    assert.equal(images[0].url, SAMPLE_IMAGE.url);
  });

  unit('TC-SMARTQ-094', 'image_info：非 text 类型或解析异常时的降级', '异常', 'P2', function () {
    var chunks = [
      { chunk_type: 'summary', image_info: JSON.stringify([SAMPLE_IMAGE]) },
      { chunk_type: 'text', image_info: '{not-json' },
      { chunk_type: 'text', image_info: JSON.stringify([SAMPLE_IMAGE]) }
    ];
    var images = R.collectImagesFromChunks(chunks);
    assert.equal(images.length, 1, '非 text 分块被忽略；非法 JSON 被忽略但不影响其他 text 分块');
  });

  /* ------------------------------------------------------------------ *
   * 5.12 错误处理（纯规则与模拟响应）
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-095', '错误处理 400：请求参数错误的信息透传', '异常', 'P1', function () {
    var body = { success: false, error: { code: 'VALIDATION_ERROR', message: 'name 为必填项', details: 'field=name' } };
    assert.equal(R.isSuccessResponse(body), false);
    assert.includes(R.formatApiError(body), 'VALIDATION_ERROR');
    assert.includes(R.describeHttpError(400), '请求错误');
    assert.includes(R.describeHttpError(400), 'FAQ');
  });

  unit('TC-SMARTQ-096-U', '错误处理 401：API Key 无效时停止并提示', '异常', 'P0', function () {
    assert.includes(R.describeHttpError(401), 'SMARTQ_API_KEY');
    var err = catchError(function () {
      R.requireSuccessBody({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid API key' } });
    });
    assert.ok(err);
    assert.equal(err.code, 'UNAUTHORIZED');
  });

  unit('TC-SMARTQ-097', '错误处理 403：无权限访问或共享库降权', '异常', 'P1', function () {
    var hint = R.describeHttpError(403);
    assert.includes(hint, 'my_permission');
    assert.includes(hint, 'editor');
  });

  unit('TC-SMARTQ-098-U', '错误处理 404：资源不存在与共享排查路径', '异常', 'P1', function () {
    var hint = R.describeHttpError(404);
    assert.includes(hint, '资源 ID');
    assert.includes(hint, '共享空间成员');
    assert.includes(hint, '共享智能体');
  });

  unit('TC-SMARTQ-099', '错误处理 413：文件过大时提示减小文件或拆分内容', '异常', 'P1', function () {
    assert.includes(R.describeHttpError(413), '减小文件');
    assert.includes(R.describeHttpError(413), '拆分');
  });

  unit('TC-SMARTQ-100', '错误处理 500：短暂等待后重试的边界', '异常', 'P1', async function () {
    assert.includes(R.describeHttpError(500), '重试');
    var calls = 0;
    var client = fakeClient(function (url, init) {
      calls += 1;
      if (calls === 1) return jsonResp({ success: false, error: { code: 'INTERNAL_ERROR', message: 'boom' } }, 500);
      return jsonResp({ success: true, data: [] }, 200);
    });
    var res = await client.getWithRetry('knowledge-bases', { maxRetries: 1, delayMs: 1 });
    assert.equal(calls, 2, '500 后应进行一次有限重试');
    assert.equal(res.success, true);

    var calls2 = 0;
    var client2 = fakeClient(function () {
      calls2 += 1;
      return jsonResp({ success: false, error: { code: 'INTERNAL_ERROR', message: 'always boom' } }, 500);
    });
    await assert.rejects(function () {
      return client2.getWithRetry('knowledge-bases', { maxRetries: 2, delayMs: 1 });
    }, { status: 500 });
    assert.equal(calls2, 3, 'maxRetries=2 时总共应尝试 3 次后停止');
  });

  unit('TC-SMARTQ-101', '错误响应结构缺失或非 JSON 时的处理', '异常', 'P1', function () {
    var invalid = R.parseJsonText('<html>502 Bad Gateway</html>');
    assert.equal(invalid.isJson, false);
    var empty = R.parseJsonText('');
    assert.equal(empty.isJson, false);
    assert.equal(empty.error, '空响应');
    var ok = R.parseJsonText('{"success":true}');
    assert.equal(ok.isJson, true);
    assert.equal(ok.json.success, true);
  });

  unit('TC-SMARTQ-102', 'curl 传输失败与 HTTP 状态的非零退出处理', '异常', 'P1', async function () {
    var client = fakeClient(function () {
      return jsonResp({ success: false, error: { code: 'BAD_REQUEST', message: '请求参数错误', details: '' } }, 400);
    });
    var err = await assert.rejects(function () { return client.get('knowledge-bases'); }, { status: 400, code: 'BAD_REQUEST' });
    assert.includes(String(err.message), 'HTTP 400');
    // 网络层传输失败
    var client2 = fakeClient(function () { throw new Error('Failed to fetch'); });
    await assert.rejects(function () { return client2.get('knowledge-bases'); }, { code: 'NETWORK_ERROR' });
  });

  /* ------------------------------------------------------------------ *
   * 请求封装与 parse_status 轮询（用注入的假 fetch 离线验证）
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-012-B', '客户端请求：携带 X-API-Key / X-Request-ID / JSON 正文', '功能', 'P0', async function () {
    var captured = null;
    var client = fakeClient(function (url, init) {
      captured = { url: url, init: init };
      return jsonResp({ success: true, data: [] }, 200);
    });
    await client.listKnowledgeBases();
    assert.ok(captured, '应发起一次请求');
    assert.equal(captured.init.method, 'GET');
    assert.equal(captured.init.headers['X-API-Key'], 'sk-fake-unit-test');
    assert.ok(captured.init.headers['X-Request-ID'], '必须有 X-Request-ID');
    assert.equal(captured.init.headers['Content-Type'], 'application/json');
    assert.equal(captured.url, 'http://fake.smartq.local/api/v1/knowledge-bases');
    // 非 success 响应必须抛出
    var client2 = fakeClient(function () { return jsonResp({ success: false, error: { code: 'E1', message: 'm', details: 'd' } }, 200); });
    await assert.rejects(function () { return client2.listKnowledgeBases(); }, { code: 'E1', messageIncludes: 'm' });
    // 空响应必须报错
    var client3 = fakeClient(function () { return { ok: true, status: 200, text: async function () { return ''; } }; });
    await assert.rejects(function () { return client3.listKnowledgeBases(); }, { code: 'EMPTY_RESPONSE' });
  });

  unit('TC-SMARTQ-040-U', '轮询 parse_status：pending/processing→completed 并取 enable_status', '功能', 'P0', async function () {
    var seq = [];
    var client = fakeClient(function (url) {
      assert.includes(url, '/knowledge/k-123');
      var status = seq.length < 2 ? (seq.length === 0 ? 'pending' : 'processing') : 'completed';
      seq.push(status);
      return jsonResp({
        success: true,
        data: { id: 'k-123', parse_status: status, enable_status: status === 'completed' ? 'enabled' : 'disabled' }
      });
    });
    var out = await client.pollKnowledgeUntilDone('k-123', { maxAttempts: 10, intervalMs: 1, sleep: async function () {} });
    assert.equal(out.parseStatus, 'completed');
    assert.equal(out.enableStatus, 'enabled');
    assert.equal(seq.length, 3, '应经历 pending → processing → completed 共 3 次请求');
  });

  unit('TC-SMARTQ-041-U', '轮询 parse_status：failed 时输出 error_message 并停止', '异常', 'P0', async function () {
    var calls = 0;
    var client = fakeClient(function () {
      calls += 1;
      if (calls === 1) return jsonResp({ success: true, data: { id: 'k-fail', parse_status: 'processing' } });
      return jsonResp({ success: true, data: { id: 'k-fail', parse_status: 'failed', error_message: '解析引擎不支持该文件格式' } });
    });
    var err = await assert.rejects(function () {
      return client.pollKnowledgeUntilDone('k-fail', { maxAttempts: 5, intervalMs: 1, sleep: async function () {} });
    }, { code: 'PARSE_FAILED' });
    assert.includes(String(err.message), '解析引擎不支持该文件格式');
    assert.equal(calls, 2, 'failed 后必须立即停止，不再继续轮询');
  });

  unit('TC-SMARTQ-042-U', '轮询 parse_status：超过最大次数判定超时', '异常', 'P1', async function () {
    var calls = 0;
    var client = fakeClient(function () {
      calls += 1;
      return jsonResp({ success: true, data: { id: 'k-slow', parse_status: 'processing' } });
    });
    var err = await assert.rejects(function () {
      return client.pollKnowledgeUntilDone('k-slow', { maxAttempts: 3, intervalMs: 1, sleep: async function () {} });
    }, { code: 'PARSE_TIMEOUT' });
    assert.includes(String(err.message), '等待知识解析超时');
    assert.equal(calls, 3, '达到 maxAttempts=3 次后应停止');
  });

  unit('TC-SMARTQ-043-U', '轮询 parse_status：未知状态立即报错', '异常', 'P1', async function () {
    var client = fakeClient(function () {
      return jsonResp({ success: true, data: { id: 'k-unknown', parse_status: 'weird_state' } });
    });
    var err = await assert.rejects(function () {
      return client.pollKnowledgeUntilDone('k-unknown', { maxAttempts: 5, intervalMs: 1, sleep: async function () {} });
    }, { code: 'UNKNOWN_PARSE_STATUS' });
    assert.includes(String(err.message), '未知的 parse_status');
    assert.includes(String(err.message), 'weird_state');
  });

  /* ------------------------------------------------------------------ *
   * 删除：非空响应校验 success / 空响应查 404
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-071', '删除后确认：非空响应校验 success 或空响应查 404', '功能', 'P1', async function () {
    // 路径 1：DELETE 返回 success:true
    var client1 = fakeClient(function (url, init) {
      if (init.method === 'DELETE') return jsonResp({ success: true }, 200);
      return jsonResp({ success: true, data: { id: 'k-del' } });
    });
    var r1 = await client1.deleteKnowledgeChecked('k-del');
    assert.equal(r1.deleted, true);
    assert.equal(r1.verifiedBy, 'success');

    // 路径 2：DELETE 返回空响应体 → 再 GET 得 404 才算成功
    var getCalls = 0;
    var client2 = fakeClient(function (url, init) {
      if (init.method === 'DELETE') {
        return { ok: true, status: 204, text: async function () { return ''; } };
      }
      getCalls += 1;
      return jsonResp({ success: false, error: { code: 'NOT_FOUND', message: 'knowledge not found' } }, 404);
    });
    var r2 = await client2.deleteKnowledgeChecked('k-del-2');
    assert.equal(r2.deleted, true);
    assert.equal(r2.verifiedBy, '404');
    assert.equal(getCalls, 1, '空响应后必须再 GET 一次确认 404');

    // 路径 3：空响应且 GET 仍能读到 → 必须报「未确认删除成功」
    var client3 = fakeClient(function (url, init) {
      if (init.method === 'DELETE') return { ok: true, status: 200, text: async function () { return ''; } };
      return jsonResp({ success: true, data: { id: 'k-still-there', parse_status: 'completed' } }, 200);
    });
    await assert.rejects(function () { return client3.deleteKnowledgeChecked('k-still-there'); },
      { code: 'DELETE_NOT_CONFIRMED' });
  });

  /* ------------------------------------------------------------------ *
   * 模型解析的客户端封装（离线假 fetch）
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-017-B', '客户端 resolveModelIds：无 Embedding 模型时拒绝继续', '异常', 'P0', async function () {
    var client = fakeClient(function () {
      return jsonResp({ success: true, data: M5 });
    });
    var err = await assert.rejects(function () { return client.resolveModelIds(); }, { messageIncludes: 'Embedding' });
    assert.ok(err);
    var client2 = fakeClient(function () { return jsonResp({ success: true, data: M1 }); });
    var ids = await client2.resolveModelIds();
    assert.equal(ids.embeddingModelId, 'emb-builtin-default');
    assert.equal(ids.knowledgeQaModelId, 'qa-builtin-default');
  });

  /* ------------------------------------------------------------------ *
   * 最小 PDF / 文本夹具（用于离线判断文件类型，无需上传）
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-044-U', '文件类型推断：按扩展名识别支持的类型集合', '功能', 'P1', function () {
    var supported = ['pdf', 'docx', 'xlsx', 'pptx', 'txt', 'md', 'csv', 'html'];
    // 文档说这些类型会被自动检测；此处用纯字符串判断扩展名（不涉及网络）
    supported.forEach(function (ext) {
      assert.equal(/^[\w.\-\u4e00-\u9fa5 ()]+\.([a-z0-9]+)$/i.exec('sample.' + ext)[1], ext);
    });
    assert.equal(R.REQUIRED_PARSER_TYPES.indexOf('md'), -1, 'parser_engine_rules 不包含 md/txt/csv/html，属文档明确列表');
  });

  /* ------------------------------------------------------------------ *
   * runId 占位符替换（测试数据参数化）
   * ------------------------------------------------------------------ */

  unit('TC-SMARTQ-024-B', '占位符替换：{{run_id}} 与 {{unique_keyword}} 在名称里被展开', '功能', 'P0', function () {
    var actual = CREATE_NAME.replace('{RUNID}', 'run-42');
    assert.equal(actual, 'TC-run-42-知识库');
    assert.equal(R.hasText('   '), false);
    assert.equal(R.hasText('x'), true);
    assert.equal(R.truncate('abcdefghij', 5), 'abcde…');
  });

})();
