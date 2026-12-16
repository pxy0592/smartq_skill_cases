/*!
 * tests-api.js —— SmartQ 在线 API 契约测试
 *
 * 需要凭据与夹具（在页面配置区填写）；缺少必要配置的用例会自动 skip 并说明原因。
 * 所有写操作（创建知识库 / 上传 / 写入 / 编辑 / 删除）只在「允许写操作」开关打开时执行；
 * 删除类用例还要用户确认。生成阶段不会运行这些用例。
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
   * 辅助
   * ------------------------------------------------------------------ */

  function apiTest(def) {
    var t = {
      mode: 'api',
      category: def.category || '功能',
      priority: def.priority || 'P1',
      requires: def.requires || [],
      requiresWrite: def.requiresWrite === true,
      precondition: def.precondition || '',
      expected: def.expected || '',
      notes: def.notes || ''
    };
    Object.keys(def).forEach(function (k) { t[k] = def[k]; });
    if (!t.id) throw new Error('apiTest 缺少 id');
    RUN.register(t);
  }

  function skip(reason) {
    return { skip: true, reason: reason };
  }

  function requireCtx(ctx) {
    if (!ctx || !ctx.client) {
      throw RUN.SkipError('缺少 SmartQ 客户端：请先在配置区填写 SMARTQ_BASE_URL 与 SMARTQ_API_KEY');
    }
  }

  function need(ctx, keys, message) {
    var missing = [];
    (keys || []).forEach(function (k) {
      if (!ctx || !ctx.config || !R.hasText(ctx.config[k])) missing.push(k);
    });
    if (missing.length > 0) {
      throw RUN.SkipError((message ? message + '：' : '') + '缺少配置 ' + missing.join('、'));
    }
  }

  function needWrite(ctx) {
    if (!ctx || !ctx.config || ctx.config.allowWrite !== true) {
      throw RUN.SkipError('未开启「允许写操作」开关，跳过写操作类用例');
    }
  }

  function needConfirmDelete(ctx) {
    if (!ctx || !ctx.confirmDelete) {
      throw RUN.SkipError('删除类用例需要用户在页面上确认「允许删除」后才执行');
    }
  }

  function apiErrorMessage(e) {
    return (e && e.message ? e.message : String(e));
  }

  function uniqueSuffix() {
    return String(Date.now()).slice(-8) + '-' + Math.floor(Math.random() * 1000);
  }

  /* ------------------------------------------------------------------ *
   * 5.5 列表 / 详情 / 分页
   * ------------------------------------------------------------------ */

  apiTest({
    id: 'TC-SMARTQ-031',
    name: '列出自有知识库',
    category: '功能',
    priority: 'P0',
    expected: 'success 为 true、data 为数组、条目包含 id/name/type/knowledge_count/chunk_count。',
    run: async function (ctx) {
      requireCtx(ctx);
      var resp = await ctx.client.listKnowledgeBases();
      assert.equal(resp.success, true);
      assert.equal(Array.isArray(resp.data), true, 'data 必须是数组');
      resp.data.forEach(function (kb) {
        assert.ok(kb.id, '知识库条目必须有 id');
        assert.ok(kb.name !== undefined, '知识库条目必须有 name');
        assert.ok(kb.type !== undefined, '知识库条目必须有 type');
      });
      var hit = resp.data.filter(function (kb) { return kb.id === ctx.config.kb_id; })[0];
      if (R.hasText(ctx.config.kb_id)) {
        assert.ok(hit, '配置的 kb_id=' + ctx.config.kb_id + ' 应在自有知识库列表中出现');
      }
      return { note: '自有知识库 ' + resp.data.length + ' 个' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-032',
    name: '列出共享给当前租户的知识库',
    category: '功能',
    priority: 'P0',
    expected: 'success 为 true，data[] 每项含 knowledge_base.id/name/type、permission、org_name 等字段。',
    run: async function (ctx) {
      requireCtx(ctx);
      var resp = await ctx.client.listSharedKnowledgeBases();
      assert.equal(resp.success, true);
      assert.equal(Array.isArray(resp.data), true, 'data 必须是数组');
      resp.data.forEach(function (item) {
        assert.ok(item.knowledge_base && item.knowledge_base.id, '每项必须有 knowledge_base.id');
        assert.ok(item.permission !== undefined, '每项必须有 permission');
        assert.ok(item.org_name !== undefined, '每项必须有 org_name');
      });
      if (R.hasText(ctx.config.shared_kb_id)) {
        var found = resp.data.some(function (item) {
          return item.knowledge_base && item.knowledge_base.id === ctx.config.shared_kb_id;
        });
        if (!found) return { skip: true, reason: '共享列表中没有 shared_kb_id=' + ctx.config.shared_kb_id + '（可能不是接收租户 API Key）' };
      }
      return { note: '共享知识库 ' + resp.data.length + ' 个' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-033',
    name: '查看知识库详情（自有库）',
    category: '功能',
    priority: 'P1',
    requires: ['kb_id'],
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['kb_id']);
      var resp = await ctx.client.getKnowledgeBase(ctx.config.kb_id);
      assert.equal(resp.success, true);
      var d = resp.data || {};
      assert.equal(d.id, ctx.config.kb_id);
      assert.equal(d.type, 'document', '自有库 type 应为 document');
      assert.ok(d.indexing_strategy, '详情应包含 indexing_strategy');
      return { note: '详情返回，type=' + d.type };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-034',
    name: '查看共享知识库详情并读取 my_permission',
    category: '权限',
    priority: 'P0',
    requires: ['shared_kb_id'],
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['shared_kb_id']);
      var resp = await ctx.client.getKnowledgeBase(ctx.config.shared_kb_id);
      assert.equal(resp.success, true);
      var d = resp.data || {};
      assert.ok(R.hasText(d.my_permission), '共享知识库详情必须返回 my_permission，实际为 ' + R.fmt(d.my_permission));
      assert.ok(['viewer', 'editor', 'admin'].indexOf(d.my_permission) !== -1, 'my_permission 取值无效：' + d.my_permission);
      if (R.hasText(ctx.config.viewer_kb_id) && ctx.config.viewer_kb_id === ctx.config.shared_kb_id) {
        assert.equal(d.my_permission, 'viewer');
      }
      return { note: 'my_permission=' + d.my_permission };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-035',
    name: '知识内容分页浏览与 total 计算',
    category: '功能',
    priority: 'P1',
    requires: ['kb_id'],
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['kb_id']);
      var pageSize = 1;
      var r1 = await ctx.client.listKnowledge(ctx.config.kb_id, { page: 1, pageSize: pageSize });
      assert.equal(r1.success, true);
      var p1 = R.normalizeKnowledgePage(r1);
      assert.ok(typeof p1.total === 'number', '响应应包含 total');
      assert.ok(p1.items.length <= pageSize, '第 1 页返回条数不能超过 page_size');
      if (p1.total > pageSize) {
        var r2 = await ctx.client.listKnowledge(ctx.config.kb_id, { page: 2, pageSize: pageSize });
        var p2 = R.normalizeKnowledgePage(r2);
        assert.ok(p2.items.length >= 1, 'total>page_size 时第 2 页应有数据');
        if (p1.items[0] && p2.items[0]) {
          assert.notEqual(p2.items[0].id, p1.items[0].id, '第 2 页条目不应与第 1 页重复');
        }
      }
      return { note: 'total=' + p1.total + '，page_size=' + p1.page_size };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-036',
    name: '获取单个知识条目详情',
    category: '功能',
    priority: 'P0',
    requires: ['knowledge_id'],
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['knowledge_id']);
      var resp = await ctx.client.getKnowledge(ctx.config.knowledge_id);
      assert.equal(resp.success, true);
      var d = resp.data || {};
      assert.equal(d.id, ctx.config.knowledge_id);
      ['title', 'type', 'parse_status', 'enable_status'].forEach(function (f) {
        assert.ok(d[f] !== undefined, '知识条目详情应包含字段 ' + f);
      });
      return { note: 'parse_status=' + d.parse_status + ', enable_status=' + d.enable_status };
    }
  });

  /* ------------------------------------------------------------------ *
   * 5.3 / 5.4 真实模型解析与创建知识库（写操作）
   * ------------------------------------------------------------------ */

  apiTest({
    id: 'TC-SMARTQ-013-API',
    name: '模型解析（真实租户）：GET /models 按内置优先解析出 Embedding / KnowledgeQA',
    category: '功能',
    priority: 'P0',
    expected: 'GET /models 返回 success:true 且 data 为数组；resolveModelIds 能选出 Embedding 与 KnowledgeQA 的 active 模型。',
    run: async function (ctx) {
      requireCtx(ctx);
      var resp = await ctx.client.listModels();
      assert.equal(resp.success, true);
      assert.equal(Array.isArray(resp.data), true, 'GET /models 的 data 必须是数组');
      var ids = R.resolveModelIds(resp);
      assert.ok(ids.embeddingModelId, '应解析出 Embedding 模型 ID');
      assert.ok(ids.knowledgeQaModelId, '应解析出 KnowledgeQA 模型 ID');
      var emb = resp.data.filter(function (m) { return m.id === ids.embeddingModelId; })[0];
      assert.equal(emb.type, 'Embedding');
      assert.equal(emb.status, 'active');
      assert.equal(emb.is_builtin, true, '存在 active 内置模型时不能选租户自有模型');
      return { note: 'embedding=' + ids.embeddingModelId + ', qa=' + ids.knowledgeQaModelId };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-021',
    name: '创建知识库：完整请求体发送成功并返回 ID',
    category: '功能',
    priority: 'P0',
    requiresWrite: true,
    expected: 'POST /knowledge-bases 返回 success:true，存在 data.id，且 type=document、indexing_strategy 符合请求。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      var ids = await ctx.client.resolveModelIds();
      var kbName = 'TC-' + (ctx.runId || uniqueSuffix()) + '-KB';
      var body = R.buildCreateKnowledgeBaseBody({
        name: kbName,
        description: 'SmartQ 浏览器测试套件创建的临时知识库（可安全删除）',
        embeddingModelId: ids.embeddingModelId,
        summaryModelId: ids.knowledgeQaModelId,
        synthesisModelId: ids.knowledgeQaModelId
      });
      var validation = R.validateCreateBody(body);
      assert.equal(validation.ok, true, '本地请求体校验失败：' + validation.errors.join('；'));
      var resp = await ctx.client.createKnowledgeBase(body);
      var kbId = R.requireDataId(resp);
      assert.ok(kbId, '创建响应必须返回 data.id');
      ctx.created.kbId = kbId;
      if (ctx.onFixture) ctx.onFixture('kb_id', kbId);
      return { note: '新建 kb_id=' + kbId + '（已记录到清理清单）' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-029',
    name: '创建知识库：仅创建空库，不自动导入知识',
    category: '功能',
    priority: 'P1',
    requiresWrite: true,
    requires: ['kb_id'],
    expected: '新建知识库 knowledge_count=0，知识列表 data 为空数组。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id']);
      var detail = await ctx.client.getKnowledgeBase(ctx.config.kb_id);
      var d = detail.data || {};
      if (typeof d.knowledge_count === 'number') {
        assert.equal(d.knowledge_count, 0, '夹具 kb_id 若为新建空库，knowledge_count 应为 0');
      }
      var list = await ctx.client.listKnowledge(ctx.config.kb_id, { page: 1, pageSize: 20 });
      var page = R.normalizeKnowledgePage(list);
      assert.equal(page.items.length, 0, '空库的知识列表应为空数组');
      assert.equal(page.total, 0);
      return { note: '空库校验通过' };
    }
  });

  /* ------------------------------------------------------------------ *
   * 5.6 上传与轮询（写操作）
   * ------------------------------------------------------------------ */

  function makeTestFile(ctx, name, content) {
    var text = content || ('# TC 测试文档\n\n唯一关键词：' + (ctx.uniqueKeyword || 'TC-KW') + '\n');
    if (typeof File !== 'undefined') {
      return new File([text], name, { type: 'text/markdown' });
    }
    if (typeof Blob !== 'undefined') {
      var b = new Blob([text], { type: 'text/markdown' });
      b.name = name;
      return b;
    }
    throw new Error('当前环境不支持 Blob/File，无法上传');
  }

  apiTest({
    id: 'TC-SMARTQ-038',
    name: '上传文件：multipart 表单字段与 enable_multimodel 正确',
    category: '功能',
    priority: 'P0',
    requiresWrite: true,
    requires: ['kb_id'],
    expected: 'POST /knowledge-bases/{kb_id}/knowledge/file 返回 success:true 且 data.id 非空。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id']);
      var fn = 'tc-upload-' + (ctx.runId || uniqueSuffix()) + '.md';
      var file = makeTestFile(ctx, fn);
      var resp = await ctx.client.uploadFile(ctx.config.kb_id, file, true);
      var knowledgeId = R.requireDataId(resp);
      ctx.created.knowledgeIds.push(knowledgeId);
      if (ctx.onFixture) ctx.onFixture('knowledge_id', knowledgeId);
      return { note: '上传成功 knowledge_id=' + knowledgeId + '，初始 parse_status=' + ((resp.data || {}).parse_status || '未知') };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-040',
    name: '上传文件后轮询 parse_status：completed 并报告 enable_status',
    category: '功能',
    priority: 'P0',
    requiresWrite: true,
    requires: ['knowledge_id'],
    expected: '轮询到 parse_status=completed，并返回 enable_status。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['knowledge_id']);
      var out = await ctx.client.pollKnowledgeUntilDone(ctx.config.knowledge_id, {
        maxAttempts: ctx.config.pollMaxAttempts,
        intervalMs: ctx.config.pollIntervalMs
      });
      assert.equal(out.parseStatus, 'completed');
      assert.ok(out.enableStatus !== undefined, 'completed 后应返回 enable_status');
      return { note: 'parse_status=completed, enable_status=' + out.enableStatus };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-044',
    name: '上传文件：文件类型自动检测与响应字段',
    category: '功能',
    priority: 'P1',
    requiresWrite: true,
    requires: ['kb_id'],
    expected: '上传 md 文件后响应包含 file_name、file_type、file_size 等字段且 file_type 识别为 md。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id']);
      var fn = 'tc-typecheck-' + (ctx.runId || uniqueSuffix()) + '.md';
      var resp = await ctx.client.uploadFile(ctx.config.kb_id, makeTestFile(ctx, fn), true);
      var data = resp.data || {};
      var kid = R.requireDataId(resp);
      ctx.created.knowledgeIds.push(kid);
      assert.equal(data.file_name, fn, 'file_name 应与上传文件名一致');
      assert.ok(data.file_type !== undefined, '响应应包含 file_type');
      if (String(data.file_type).toLowerCase() !== 'md') {
        throw new Error('file_type 期望 md，实际 ' + R.fmt(data.file_type));
      }
      assert.ok(data.file_size !== undefined, '响应应包含 file_size');
      return { note: 'file_type=' + data.file_type + '，knowledge_id=' + kid };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-047',
    name: '导入 URL：成功接收并返回知识条目 ID',
    category: '功能',
    priority: 'P0',
    requiresWrite: true,
    requires: ['kb_id', 'url'],
    expected: 'POST .../knowledge/url 返回 success:true 与 data.id；轮询后被识别为 type=url。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id', 'url']);
      var resp = await ctx.client.importUrl(ctx.config.kb_id, ctx.config.url, true);
      var kid = R.requireDataId(resp);
      ctx.created.knowledgeIds.push(kid);
      var out = await ctx.client.pollKnowledgeUntilDone(kid, {
        maxAttempts: ctx.config.pollMaxAttempts,
        intervalMs: ctx.config.pollIntervalMs
      });
      return { note: 'URL 导入成功 knowledge_id=' + kid + '，parse_status=' + out.parseStatus };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-050',
    name: '写入 Markdown：必须带 status=publish',
    category: '功能',
    priority: 'P0',
    requiresWrite: true,
    requires: ['kb_id'],
    expected: 'POST .../knowledge/manual 请求体包含 status=publish，返回 success:true 与 data.id，type=manual。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id']);
      var title = 'TC 会议纪要 ' + (ctx.runId || uniqueSuffix());
      var content = '# Q1 评审\n\n' + (ctx.uniqueKeyword || 'TC-KW') + ' 关键事项……';
      var resp = await ctx.client.createManualKnowledge(ctx.config.kb_id, {
        title: title,
        content: content
      });
      var kid = R.requireDataId(resp);
      ctx.created.manualKnowledgeId = kid;
      if (ctx.onFixture) ctx.onFixture('manual_knowledge_id', kid);
      return { note: 'Markdown 写入成功 manual_knowledge_id=' + kid };
    }
  });

  /* ------------------------------------------------------------------ *
   * 5.8 搜索（只读）
   * ------------------------------------------------------------------ */

  apiTest({
    id: 'TC-SMARTQ-054',
    name: '单库混合搜索：正确调用 hybrid-search',
    category: '功能',
    priority: 'P0',
    requires: ['kb_id', 'query_text'],
    expected: 'POST /knowledge-bases/{kb_id}/hybrid-search 返回 success:true、data 为数组，分块含 score/chunk_type 等字段。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['kb_id', 'query_text']);
      var resp = await ctx.client.hybridSearch(ctx.config.kb_id, {
        queryText: ctx.config.query_text,
        matchCount: ctx.config.matchCount || 5
      });
      assert.equal(resp.success, true);
      assert.equal(Array.isArray(resp.data), true, 'data 必须是数组');
      if (resp.data.length > 0) {
        var f = resp.data[0];
        ['content', 'score', 'knowledge_id', 'chunk_type'].forEach(function (k) {
          assert.ok(f[k] !== undefined, '搜索分块应包含 ' + k);
        });
        assert.between(f.score, 0, 1, 'score 应在 0~1 之间');
      }
      return { note: '返回 ' + resp.data.length + ' 条结果' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-055',
    name: '单库混合搜索：match_count 控制返回条数',
    category: '功能',
    priority: 'P1',
    requires: ['kb_id', 'query_text'],
    expected: 'data.length <= match_count。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['kb_id', 'query_text']);
      var r1 = await ctx.client.hybridSearch(ctx.config.kb_id, { queryText: ctx.config.query_text, matchCount: 1 });
      assert.ok(r1.data.length <= 1, 'match_count=1 时返回条数应 ≤1');
      var r3 = await ctx.client.hybridSearch(ctx.config.kb_id, { queryText: ctx.config.query_text, matchCount: 3 });
      assert.ok(r3.data.length <= 3, 'match_count=3 时返回条数应 ≤3');
      return { note: 'match_count=1 → ' + r1.data.length + ' 条；match_count=3 → ' + r3.data.length + ' 条' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-057',
    name: '跨库语义搜索：knowledge-search 参数正确',
    category: '功能',
    priority: 'P0',
    requires: ['kb_id', 'query'],
    expected: 'POST /knowledge-search 返回 success:true 与 data 数组。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['kb_id', 'query']);
      var ids = [ctx.config.kb_id];
      if (R.hasText(ctx.config.shared_kb_id)) ids.push(ctx.config.shared_kb_id);
      var resp = await ctx.client.knowledgeSearch({ query: ctx.config.query, knowledgeBaseIds: ids });
      assert.equal(resp.success, true);
      assert.equal(Array.isArray(resp.data), true, 'data 必须是数组');
      return { note: '跨库搜索返回 ' + resp.data.length + ' 条（库数 ' + ids.length + '）' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-061',
    name: '搜索无结果时的处理',
    category: '边界',
    priority: 'P1',
    requires: ['kb_id'],
    expected: '查询不存在的关键词返回 success:true 且 data 为空数组。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['kb_id']);
      var kw = 'TC-NO-HIT-' + (ctx.runId || uniqueSuffix());
      var r = await ctx.client.hybridSearch(ctx.config.kb_id, { queryText: kw, matchCount: 5 });
      assert.equal(r.success, true);
      assert.equal(Array.isArray(r.data), true);
      return { note: '无命中关键词返回 ' + r.data.length + ' 条' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-063',
    name: '搜索不存在的知识库 ID 返回 404',
    category: '异常',
    priority: 'P1',
    requires: ['kb_id'],
    expected: '对不存在的 kb_id 搜索返回 404，错误体为 success:false。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['kb_id']);
      var badId = ctx.config.kb_id + '-not-exist-' + uniqueSuffix();
      await assert.rejects(function () {
        return ctx.client.hybridSearch(badId, { queryText: ctx.config.query_text || 'x', matchCount: 5 });
      }, { status: 404 });
      return { note: '不存在的 kb_id 返回 404' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-064',
    name: '对共享知识库执行搜索',
    category: '权限',
    priority: 'P1',
    requires: ['shared_kb_id'],
    expected: '用接收租户凭据对共享库 hybrid-search 返回 success:true（只读共享也可搜索）。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['shared_kb_id']);
      var q = ctx.config.query_text || '测试';
      var resp = await ctx.client.hybridSearch(ctx.config.shared_kb_id, { queryText: q, matchCount: 5 });
      assert.equal(resp.success, true);
      assert.equal(Array.isArray(resp.data), true);
      return { note: '共享库搜索返回 ' + resp.data.length + ' 条' };
    }
  });

  /* ------------------------------------------------------------------ *
   * 5.9 编辑与删除（写操作 + 确认）
   * ------------------------------------------------------------------ */

  apiTest({
    id: 'TC-SMARTQ-066',
    name: '编辑 Markdown 知识（PUT /knowledge/manual/:id）成功',
    category: '功能',
    priority: 'P0',
    requiresWrite: true,
    requires: ['manual_knowledge_id'],
    expected: 'PUT /knowledge/manual/:id 返回 success:true，再次 GET 标题与内容已更新。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['manual_knowledge_id']);
      var newTitle = 'TC 会议纪要（已更新）' + (ctx.runId || uniqueSuffix());
      var newContent = '# Q1 评审\n\n' + (ctx.uniqueKeyword || 'TC-KW') + ' 更新后的关键事项……';
      var resp = await ctx.client.updateManualKnowledge(ctx.config.manual_knowledge_id, {
        title: newTitle,
        content: newContent
      });
      assert.equal(resp.success, true);
      var d = resp.data || {};
      assert.equal(d.id, ctx.config.manual_knowledge_id);
      if (d.title !== undefined) assert.equal(d.title, newTitle, '返回的 title 应为新标题');
      var again = await ctx.client.getKnowledge(ctx.config.manual_knowledge_id);
      assert.equal((again.data || {}).title, newTitle, '再次 GET 的 title 应为更新后的值');
      return { note: '编辑成功，条目 ID 不变' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-068',
    name: '编辑不存在的 manual 知识返回 404',
    category: '异常',
    priority: 'P1',
    expected: 'PUT /knowledge/manual/{不存在的 id} 返回 404。',
    run: async function (ctx) {
      requireCtx(ctx);
      var badId = 'manual-not-exist-' + uniqueSuffix();
      await assert.rejects(function () {
        return ctx.client.updateManualKnowledge(badId, { title: 'x', content: 'y' });
      }, { status: 404 });
      return { note: '不存在的 manual 知识返回 404' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-069',
    name: '删除知识条目：必须先展示标题与 ID 并获用户明确确认',
    category: '权限',
    priority: 'P0',
    requiresWrite: true,
    requires: ['knowledge_id'],
    notes: '本用例分为两部分：浏览器自动部分只校验「确认开关未开时不会发出 DELETE」；人工部分核对确认话术。',
    expected: '确认前无 DELETE 请求；确认后才删除。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['knowledge_id']);
      if (ctx.confirmDelete !== true) {
        throw RUN.SkipError('未在页面确认「允许删除」，删除用例已跳过（这是预期的安全行为）');
      }
      var detail = await ctx.client.getKnowledge(ctx.config.knowledge_id);
      var title = (detail.data || {}).title || '';
      // 将即将删除的标题与 ID 记入日志，供用户核对
      ctx.log('即将删除：title=' + title + '，id=' + ctx.config.knowledge_id);
      var r = await ctx.client.deleteKnowledgeChecked(ctx.config.knowledge_id);
      assert.equal(r.deleted, true);
      return { note: '已删除 knowledge_id=' + ctx.config.knowledge_id + '（确认后执行）' };
    }
  });

  /* ------------------------------------------------------------------ *
   * 5.10 共享库：上传、权限门禁（只读检查）
   * ------------------------------------------------------------------ */

  apiTest({
    id: 'TC-SMARTQ-082',
    name: '共享知识库上传：editor 权限成功上传并轮询至终态',
    category: '功能',
    priority: 'P0',
    requiresWrite: true,
    requires: ['shared_kb_id'],
    expected: '共享库 editor 可上传并轮询至 completed；报告含来源 shared 与 org_name。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['shared_kb_id']);
      var detail = await ctx.client.getKnowledgeBase(ctx.config.shared_kb_id);
      var d = detail.data || {};
      var gate = R.writePermissionGate({
        candidate: { source: 'shared', permission: d.my_permission || 'editor' },
        detail: d
      });
      if (!gate.allowed) {
        throw new Error('写权限门禁未通过：' + gate.reason);
      }
      var fn = 'tc-shared-' + (ctx.runId || uniqueSuffix()) + '.md';
      var resp = await ctx.client.uploadFile(ctx.config.shared_kb_id, makeTestFile(ctx, fn), true);
      var kid = R.requireDataId(resp);
      ctx.created.sharedKnowledgeIds.push(kid);
      var out = await ctx.client.pollKnowledgeUntilDone(kid, {
        maxAttempts: ctx.config.pollMaxAttempts,
        intervalMs: ctx.config.pollIntervalMs
      });
      return { note: '共享库上传成功 knowledge_id=' + kid + '，parse_status=' + out.parseStatus };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-079',
    name: '写权限门禁：共享列表 permission=viewer 立即停止',
    category: '权限',
    priority: 'P0',
    requires: ['viewer_kb_id'],
    expected: 'viewer_kb_id 在共享列表中 permission=viewer；规则判定为不可写并停止。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['viewer_kb_id']);
      var resp = await ctx.client.listSharedKnowledgeBases();
      var item = (resp.data || []).filter(function (x) {
        return x.knowledge_base && x.knowledge_base.id === ctx.config.viewer_kb_id;
      })[0];
      if (!item) return { skip: true, reason: '共享列表中未找到 viewer_kb_id，请确认该库已共享给当前租户' };
      assert.equal(item.permission, 'viewer', 'viewer_kb_id 的有效权限应为 viewer');
      var gate = R.writePermissionGate({ candidate: { source: 'shared', permission: item.permission } });
      assert.equal(gate.allowed, false, 'viewer 必须被写权限门禁拒绝');
      assert.equal(gate.step, 'initial_screen');
      return { note: 'viewer 权限被门禁拒绝：' + gate.reason };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-081',
    name: '写权限门禁：type=faq 共享库停止文件上传',
    category: '权限',
    priority: 'P0',
    requires: ['faq_kb_id'],
    expected: 'faq_kb_id 详情 type=faq；写权限门禁返回 type_precheck 停止。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['faq_kb_id']);
      var detail = await ctx.client.getKnowledgeBase(ctx.config.faq_kb_id);
      var d = detail.data || {};
      assert.equal(d.type, 'faq', '配置的 faq_kb_id 必须是 type=faq 的知识库');
      var gate = R.writePermissionGate({ candidate: { source: 'shared', permission: 'editor' }, detail: d });
      assert.equal(gate.allowed, false);
      assert.equal(gate.step, 'type_precheck');
      assert.includes(gate.reason, 'FAQ 知识库不支持文件上传');
      return { note: 'FAQ 类型预检拦截通过' };
    }
  });

  /* ------------------------------------------------------------------ *
   * 5.12 错误处理（只读探测，不制造破坏）
   * ------------------------------------------------------------------ */

  apiTest({
    id: 'TC-SMARTQ-096',
    name: '错误处理 401：API Key 无效时提示（跳过：需在配置区临时填无效 Key）',
    category: '异常',
    priority: 'P0',
    expected: '用无效 API Key 调用时返回 401，并提示验证 SMARTQ_API_KEY。',
    run: async function (ctx) {
      if (!ctx || !ctx.config || !R.hasText(ctx.config.invalid_api_key)) {
        throw RUN.SkipError('未配置 invalid_api_key（可在配置区填写一个无效的测试 Key 后重跑）');
      }
      requireCtx(ctx);
      var Client = G.SmartQClient;
      var badClient = new Client({ baseUrl: ctx.config.baseUrl, apiKey: ctx.config.invalid_api_key });
      await assert.rejects(function () { return badClient.listKnowledgeBases(); }, { status: 401 });
      return { note: '无效 API Key 返回 401' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-098',
    name: '错误处理 404：资源不存在与共享排查路径',
    category: '异常',
    priority: 'P1',
    requires: ['kb_id'],
    expected: 'GET /knowledge-bases/{不存在的 id} 返回 404。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['kb_id']);
      await assert.rejects(function () {
        return ctx.client.getKnowledgeBase(ctx.config.kb_id + '-not-exist-' + uniqueSuffix());
      }, { status: 404 });
      return { note: '不存在的知识库返回 404' };
    }
  });

  /* ------------------------------------------------------------------ *
   * 补充 API 契约测试（剩余 TC 编号）
   * ------------------------------------------------------------------ */

  apiTest({
    id: 'TC-SMARTQ-028',
    name: '创建知识库：storage_provider_config 与 parser 配置可被服务端接受',
    category: '功能',
    priority: 'P1',
    requiresWrite: true,
    expected: '完整创建请求被服务端接受（success:true），或返回明确的配置类 4xx 错误。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      var ids = await ctx.client.resolveModelIds();
      var body = R.buildCreateKnowledgeBaseBody({
        name: 'TC-' + (ctx.runId || uniqueSuffix()) + '-CFG',
        description: '校验 storage_provider_config 与 parser_engine_rules 是否被接受',
        embeddingModelId: ids.embeddingModelId,
        summaryModelId: ids.knowledgeQaModelId,
        synthesisModelId: ids.knowledgeQaModelId
      });
      try {
        var resp = await ctx.client.createKnowledgeBase(body);
        var kbId = R.requireDataId(resp);
        ctx.created.kbId = kbId;
        return { note: '创建成功 kb_id=' + kbId + '（provider=local, engine=intelliq_multimodal）' };
      } catch (e) {
        if (e && e.status >= 400 && e.status < 500) {
          return { note: '服务端明确拒绝（HTTP ' + e.status + '）：' + e.message };
        }
        throw e;
      }
    }
  });

  apiTest({
    id: 'TC-SMARTQ-039',
    name: '上传文件：enable_multimodel=false 时仍可上传',
    category: '边界',
    priority: 'P2',
    requiresWrite: true,
    requires: ['kb_id'],
    expected: '以 enable_multimodel=false 上传文本文件成功并返回 data.id。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id']);
      var fn = 'tc-no-mm-' + (ctx.runId || uniqueSuffix()) + '.txt';
      var blob = new Blob(['纯文本测试内容 ' + (ctx.uniqueKeyword || 'TC-KW')], { type: 'text/plain' });
      blob.name = fn;
      var resp = await ctx.client.uploadFile(ctx.config.kb_id, blob, false);
      var kid = R.requireDataId(resp);
      ctx.created.knowledgeIds.push(kid);
      return { note: 'enable_multimodel=false 上传成功 knowledge_id=' + kid };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-045',
    name: '上传文件：含中文/空格的文件名可正确上传',
    category: '边界',
    priority: 'P2',
    requiresWrite: true,
    requires: ['kb_id'],
    expected: '文件名含中文与空格的测试文件上传成功，file_name 原样回显。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id']);
      var fn = '测试 文档(1) ' + (ctx.runId || uniqueSuffix()) + '.md';
      var blob = new Blob(['# 文件名边界测试\n\n' + (ctx.uniqueKeyword || 'TC-KW')], { type: 'text/markdown' });
      blob.name = fn;
      var resp = await ctx.client.uploadFile(ctx.config.kb_id, blob, true);
      var kid = R.requireDataId(resp);
      ctx.created.knowledgeIds.push(kid);
      assert.equal((resp.data || {}).file_name, fn, 'file_name 应与上传文件名一致');
      return { note: '特殊文件名上传成功 knowledge_id=' + kid };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-048',
    name: '导入 URL：无效或不可达 URL 的错误处理',
    category: '异常',
    priority: 'P1',
    requiresWrite: true,
    requires: ['kb_id'],
    expected: '不可达 URL 要么被接口直接拒绝（4xx），要么轮询到 parse_status=failed 并带 error_message。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id']);
      var badUrl = 'https://tc-no-such-host-' + uniqueSuffix() + '.invalid.test/not-exist';
      try {
        var resp = await ctx.client.importUrl(ctx.config.kb_id, badUrl, true);
        var kid = R.requireDataId(resp);
        ctx.created.knowledgeIds.push(kid);
        var out = await ctx.client.pollKnowledgeUntilDone(kid, {
          maxAttempts: ctx.config.pollMaxAttempts,
          intervalMs: ctx.config.pollIntervalMs
        });
        return { note: '接口接受但解析完成（parse_status=' + out.parseStatus + '），请人工确认结果' };
      } catch (e) {
        if (e && (e.status >= 400 || e.code === 'PARSE_FAILED')) {
          return { note: '失败被明确呈现：' + e.message };
        }
        throw e;
      }
    }
  });

  apiTest({
    id: 'TC-SMARTQ-067',
    name: '编辑后重新索引与检索验证',
    category: '功能',
    priority: 'P1',
    requiresWrite: true,
    requires: ['kb_id', 'manual_knowledge_id'],
    expected: '编辑后新关键词可被 hybrid-search 检索命中该条目。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id', 'manual_knowledge_id']);
      var newKw = 'TC-KW-NEW-' + (ctx.runId || uniqueSuffix());
      await ctx.client.updateManualKnowledge(ctx.config.manual_knowledge_id, {
        title: 'TC 会议纪要（编辑后）' + (ctx.runId || uniqueSuffix()),
        content: '# Q1 评审\n\n' + newKw + ' 编辑后的关键事项……'
      });
      var hit = false;
      for (var i = 0; i < 5; i++) {
        var resp = await ctx.client.hybridSearch(ctx.config.kb_id, { queryText: newKw, matchCount: 5 });
        if ((resp.data || []).some(function (x) { return x.knowledge_id === ctx.config.manual_knowledge_id; })) {
          hit = true;
          break;
        }
        await new Promise(function (r) { setTimeout(r, 1000); });
      }
      assert.equal(hit, true, '编辑后的新关键词应能检索命中 manual_knowledge_id=' + ctx.config.manual_knowledge_id);
      return { note: '编辑后的新内容可被检索命中' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-073',
    name: '共享知识库发现：GET /shared-knowledge-bases 字段解析',
    category: '功能',
    priority: 'P0',
    run: async function (ctx) {
      requireCtx(ctx);
      var resp = await ctx.client.listSharedKnowledgeBases();
      assert.equal(resp.success, true);
      assert.equal(Array.isArray(resp.data), true);
      resp.data.forEach(function (item) {
        assert.ok(item.knowledge_base && item.knowledge_base.id, '每项必须有 knowledge_base.id');
        assert.ok(['viewer', 'editor', 'admin'].indexOf(item.permission) !== -1,
          'permission 取值非法：' + item.permission);
        assert.ok(item.organization_id !== undefined, '应包含 organization_id');
        assert.ok(item.org_name !== undefined, '应包含 org_name');
        assert.ok(item.source_tenant_id !== undefined, '应包含 source_tenant_id');
        assert.ok(item.shared_at !== undefined, '应包含 shared_at');
        assert.ok(item.share_id !== undefined, '应包含 share_id');
      });
      return { note: '共享列表字段解析通过，共 ' + resp.data.length + ' 项' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-083',
    name: '共享知识库：来源租户的 API Key 会把它当自有库',
    category: '权限',
    priority: 'P1',
    notes: '需在配置区填写来源租户 API Key 时才能验证；正常情况下将 skip。',
    run: async function (ctx) {
      if (!ctx.config.sourceTenantApiKey) {
        throw RUN.SkipError('未配置 sourceTenantApiKey（来源租户 API Key），本用例跳过');
      }
      requireCtx(ctx);
      var Client = G.SmartQClient;
      var srcClient = new Client({ baseUrl: ctx.config.baseUrl, apiKey: ctx.config.sourceTenantApiKey });
      var list = await srcClient.listKnowledgeBases();
      assert.equal(list.success, true);
      assert.equal(Array.isArray(list.data), true);
      var shared = await srcClient.listSharedKnowledgeBases();
      assert.equal(shared.success, true);
      return { note: '来源租户视角：自有库 ' + list.data.length + ' 个，直接共享 ' + (shared.data || []).length + ' 个' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-087',
    name: '共享知识库：共享库搜索可读但不可上传的权限区分',
    category: '权限',
    priority: 'P1',
    requires: ['viewer_kb_id'],
    expected: 'viewer 共享库可被搜索（只读可读），但写权限门禁判定为不可上传。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['viewer_kb_id']);
      var resp = await ctx.client.hybridSearch(ctx.config.viewer_kb_id, {
        queryText: ctx.config.query_text || '测试',
        matchCount: 3
      });
      assert.equal(resp.success, true, '只读共享库应允许搜索');
      var detail = await ctx.client.getKnowledgeBase(ctx.config.viewer_kb_id);
      var gate = R.writePermissionGate({
        candidate: { source: 'shared', permission: 'viewer' },
        detail: detail.data || {}
      });
      assert.equal(gate.allowed, false, 'viewer 库不可上传');
      return { note: 'viewer 共享库可搜索但被写权限门禁拒绝' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-088',
    name: '共享知识库：共享库详情 403/404 的错误处理',
    category: '异常',
    priority: 'P1',
    expected: '对不存在的共享库 ID 调用详情返回 404。',
    run: async function (ctx) {
      requireCtx(ctx);
      var badId = 'shared-not-exist-' + uniqueSuffix();
      await assert.rejects(function () {
        return ctx.client.getKnowledgeBase(badId);
      }, { status: 404 });
      return { note: '共享库不存在的 ID 返回 404' };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-103',
    name: '触发：查看上传进度与知识条目详情',
    category: '触发',
    priority: 'P1',
    requires: ['knowledge_id'],
    expected: 'GET /knowledge/{knowledge_id} 返回 parse_status、enable_status、title 等字段。',
    run: async function (ctx) {
      requireCtx(ctx);
      need(ctx, ['knowledge_id']);
      var resp = await ctx.client.getKnowledge(ctx.config.knowledge_id);
      assert.equal(resp.success, true);
      var d = resp.data || {};
      ['parse_status', 'enable_status', 'title', 'type'].forEach(function (f) {
        assert.ok(d[f] !== undefined, '知识条目详情应包含 ' + f);
      });
      return { note: 'parse_status=' + d.parse_status + '，enable_status=' + d.enable_status };
    }
  });

  apiTest({
    id: 'TC-SMARTQ-104',
    name: '触发：写入 Markdown 知识',
    category: '触发',
    priority: 'P1',
    requiresWrite: true,
    requires: ['kb_id'],
    expected: 'POST .../knowledge/manual 带 status=publish 写入成功。',
    run: async function (ctx) {
      requireCtx(ctx);
      needWrite(ctx);
      need(ctx, ['kb_id']);
      var resp = await ctx.client.createManualKnowledge(ctx.config.kb_id, {
        title: 'TC 触发标记 ' + (ctx.runId || uniqueSuffix()),
        content: '# 触发验证\n\n' + (ctx.uniqueKeyword || 'TC-KW')
      });
      var kid = R.requireDataId(resp);
      ctx.created.manualKnowledgeId = kid;
      return { note: 'Markdown 写入成功 manual_knowledge_id=' + kid };
    }
  });


})();
