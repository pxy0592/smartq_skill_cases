/*!
 * rules.js —— SmartQ 技能浏览器测试套件：与网络无关的纯规则函数
 *
 * 所有函数均可脱离浏览器 DOM 独立执行（也支持 Node 下 require 做冒烟验证）。
 * 规则依据：/mnt/skills/agentia/smartq/SKILL.md
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SmartQRules = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 常量
   * ------------------------------------------------------------------ */

  var PRESIGN_TTL_SECONDS = 2 * 60 * 60; // image_info.url 预签名地址有效期约 2 小时
  var PRESIGN_TTL_MS = PRESIGN_TTL_SECONDS * 1000;

  var DEFAULT_CHUNKING_CONFIG = {
    chunk_size: 1000,
    chunk_overlap: 200,
    separators: ['.'],
    enable_multimodel: false,
    strategy: 'auto',
    enable_parent_child: true
  };

  // 技能文档定义的解析器路由：所有文档类型统一走 intelliq_multimodal（精智多模态解析）
  var PARSER_ENGINE_RULES = [
    { file_types: ['pdf'], engine: 'intelliq_multimodal' },
    { file_types: ['doc', 'docx'], engine: 'intelliq_multimodal' },
    { file_types: ['ppt', 'pptx'], engine: 'intelliq_multimodal' },
    { file_types: ['xls', 'xlsx'], engine: 'intelliq_multimodal' },
    { file_types: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'tiff', 'webp'], engine: 'intelliq_multimodal' },
    { file_types: ['mp3', 'wav', 'm4a', 'flac', 'ogg'], engine: 'intelliq_multimodal' },
    { file_types: ['mp4', 'avi', 'mkv', 'mov'], engine: 'intelliq_multimodal' }
  ];

  var REQUIRED_PARSER_TYPES = [
    'pdf',
    'doc', 'docx',
    'ppt', 'pptx',
    'xls', 'xlsx',
    'jpg', 'jpeg', 'png', 'gif', 'bmp', 'tiff', 'webp',
    'mp3', 'wav', 'm4a', 'flac', 'ogg',
    'mp4', 'avi', 'mkv', 'mov'
  ];

  var REQUIRED_CREATE_PATHS = [
    ['name', 'name'],
    ['description', 'description'],
    ['type', 'type'],
    ['embedding_model_id', 'embedding_model_id'],
    ['summary_model_id', 'summary_model_id'],
    ['indexing_strategy', 'indexing_strategy'],
    ['chunking_config', 'chunking_config'],
    ['chunking_config.strategy', 'chunking_config.strategy'],
    ['chunking_config.parser_engine_rules', 'chunking_config.parser_engine_rules'],
    ['storage_provider_config.provider', 'storage_provider_config.provider'],
    ['wiki_config.synthesis_model_id', 'wiki_config.synthesis_model_id']
  ];

  var HTTP_ERROR_HINTS = {
    400: '请求错误：检查必需字段和参数格式；若 message 提示 FAQ 知识库不支持文件上传，应改用 FAQ 导入功能。',
    401: '未授权：验证 SMARTQ_API_KEY 是否正确。',
    403: '禁止访问：确认当前凭据是否有资源访问权限；共享库先复核 GET /knowledge-bases/{id} 的 my_permission（须为 editor 或 admin），并确认共享未被降权或回收。',
    404: '资源不存在：检查资源 ID 是否存在；共享库按序排查：API Key 是否属于接收共享的租户 → 该租户是否为共享空间成员 → 该库是否仅通过共享智能体可见（只读，不支持上传）。',
    413: '请求体过大：减小文件或拆分内容。',
    500: '服务端错误：短暂等待后重试。'
  };

  var PERMISSION_RANK = { viewer: 1, editor: 2, admin: 3 };

  /* ------------------------------------------------------------------ *
   * 通用小工具
   * ------------------------------------------------------------------ */

  function hasText(value) {
    if (value === undefined || value === null) return false;
    if (typeof value === 'string') return value.trim().length > 0;
    return true;
  }

  function getPath(obj, path) {
    var parts = String(path).split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function truncate(text, max) {
    var s = String(text === undefined || text === null ? '' : text);
    var m = max || 200;
    return s.length > m ? s.slice(0, m) + '…' : s;
  }

  /* ------------------------------------------------------------------ *
   * 凭据检查（SKILL.md「凭据检查」）
   * ------------------------------------------------------------------ */

  function checkCredentials(credentials) {
    var creds = credentials || {};
    var missing = [];
    if (!hasText(creds.baseUrl)) missing.push('SMARTQ_BASE_URL');
    if (!hasText(creds.apiKey)) missing.push('SMARTQ_API_KEY');
    if (missing.length > 0) {
      return {
        ok: false,
        missing: missing,
        message: '缺少 SmartQ 凭据：' + missing.join('、') + '。请按照配置说明设置 SMARTQ_BASE_URL 和 SMARTQ_API_KEY 后重试，未发起任何 API 调用。'
      };
    }
    return { ok: true, missing: [], message: '凭据齐全，可以继续调用 SmartQ API。' };
  }

  function normalizeBaseUrl(url) {
    return String(url === undefined || url === null ? '' : url).trim().replace(/\/+$/, '');
  }

  function buildUrl(baseUrl, endpoint) {
    var base = normalizeBaseUrl(baseUrl);
    var path = String(endpoint === undefined || endpoint === null ? '' : endpoint).replace(/^\/+/, '');
    if (!path) return base;
    return base + '/' + path;
  }

  var requestIdCounter = 0;

  function generateRequestId() {
    requestIdCounter += 1;
    var now = Date.now().toString(36);
    var rand = Math.random().toString(36).slice(2, 10);
    return 'req-' + now + '-' + requestIdCounter + '-' + rand;
  }

  /**
   * 统一请求头：X-API-Key、X-Request-ID、Content-Type: application/json
   * （multipart 上传时传 json=false，不设置 Content-Type）。
   */
  function buildHeaders(options) {
    var opts = options || {};
    var headers = {
      'X-API-Key': opts.apiKey || '',
      'X-Request-ID': opts.requestId || generateRequestId()
    };
    if (opts.json !== false) {
      headers['Content-Type'] = 'application/json';
    }
    return headers;
  }

  /* ------------------------------------------------------------------ *
   * 响应成功判定与错误解析
   * ------------------------------------------------------------------ */

  function isSuccessResponse(body) {
    return !!body && typeof body === 'object' && body.success === true;
  }

  function normalizeErrorPayload(body) {
    if (body && typeof body === 'object' && body.error && typeof body.error === 'object') {
      return {
        code: body.error.code || 'UNKNOWN_ERROR',
        message: body.error.message || '未知 SmartQ API 错误',
        details: body.error.details || ''
      };
    }
    return {
      code: 'UNKNOWN_ERROR',
      message: '响应未包含 success: true',
      details: ''
    };
  }

  function formatApiError(body) {
    var error = normalizeErrorPayload(body);
    var parts = [];
    if (error.code) parts.push(error.code);
    if (error.message) parts.push(error.message);
    if (error.details) parts.push(error.details);
    return 'SmartQ API 请求失败：' + parts.join(': ');
  }

  /**
   * 纯函数版的 requireSuccess：不是 success === true 就抛出带 code/details 的 Error。
   */
  function requireSuccessBody(body) {
    if (isSuccessResponse(body)) return body;
    var error = normalizeErrorPayload(body);
    var err = new Error(formatApiError(body));
    err.name = 'SmartQResponseError';
    err.code = error.code;
    err.details = error.details;
    err.payload = error;
    throw err;
  }

  function parseJsonText(text) {
    if (text === undefined || text === null) {
      return { isJson: false, json: null, error: '空响应' };
    }
    var raw = String(text);
    if (!raw.trim()) {
      return { isJson: false, json: null, error: '空响应' };
    }
    try {
      return { isJson: true, json: JSON.parse(raw), error: null };
    } catch (e) {
      return { isJson: false, json: null, error: e && e.message ? e.message : 'JSON 解析失败' };
    }
  }

  /**
   * 从成功响应里取 data.id；缺少时给出明确错误（用于「创建响应缺 data.id」等用例）。
   */
  function requireDataId(body) {
    requireSuccessBody(body);
    var data = body.data;
    if (!data || !hasText(data.id)) {
      var err = new Error('响应中没有 data.id，无法继续后续步骤。');
      err.code = 'MISSING_DATA_ID';
      throw err;
    }
    return data.id;
  }

  /* ------------------------------------------------------------------ *
   * 租户模型解析：resolve_model_ids 的「内置优先」规则
   * ------------------------------------------------------------------ */

  function modelSortKey(model) {
    var builtin = model && model.is_builtin === true ? 0 : 1;
    var isDefault = model && model.is_default === true ? 0 : 1;
    return builtin * 10 + isDefault;
  }

  function selectModelId(models, requiredType) {
    if (!Array.isArray(models)) return '';
    var candidates = models.filter(function (m) {
      return m && m.type === requiredType && m.status === 'active' && hasText(m.id);
    });
    if (candidates.length === 0) return '';
    candidates.sort(function (a, b) {
      return modelSortKey(a) - modelSortKey(b);
    });
    return candidates[0].id || '';
  }

  function validateModelsResponse(body) {
    if (!isSuccessResponse(body)) {
      return { ok: false, message: '无法获取有效的租户模型列表：' + formatApiError(body) };
    }
    if (!Array.isArray(body.data)) {
      return { ok: false, message: '无法获取有效的租户模型列表：响应 data 不是数组。' };
    }
    return { ok: true, message: '' };
  }

  /**
   * resolve_model_ids：active 的内置默认 → 其他 active 内置 → active 租户自有；
   * 任一类型没有可用模型时必须抛出错误（必须在创建知识库前停止）。
   */
  function resolveModelIds(modelsOrResponse) {
    var models;
    if (Array.isArray(modelsOrResponse)) {
      models = modelsOrResponse;
    } else {
      var valid = validateModelsResponse(modelsOrResponse);
      if (!valid.ok) throw new Error(valid.message);
      models = modelsOrResponse.data;
    }
    var embeddingModelId = selectModelId(models, 'Embedding');
    var knowledgeQaModelId = selectModelId(models, 'KnowledgeQA');
    var missing = [];
    if (!embeddingModelId) missing.push('Embedding');
    if (!knowledgeQaModelId) missing.push('KnowledgeQA');
    if (missing.length > 0) {
      throw new Error('没有可用的 active ' + missing.join(' 或 ') + ' 模型，必须在创建知识库前停止并要求用户配置模型。');
    }
    return { embeddingModelId: embeddingModelId, knowledgeQaModelId: knowledgeQaModelId };
  }

  /* ------------------------------------------------------------------ *
   * 创建 document + wiki 知识库：请求体构造与校验
   * ------------------------------------------------------------------ */

  function deepCopyParserEngineRules() {
    return PARSER_ENGINE_RULES.map(function (rule) {
      return { file_types: rule.file_types.slice(), engine: rule.engine };
    });
  }

  function buildCreateKnowledgeBaseBody(params) {
    var p = params || {};
    var synthesis = p.synthesisModelId || p.summaryModelId;
    return {
      name: p.name,
      description: p.description,
      type: 'document',
      embedding_model_id: p.embeddingModelId,
      summary_model_id: p.summaryModelId,
      indexing_strategy: {
        vector_enabled: true,
        keyword_enabled: true,
        wiki_enabled: true,
        graph_enabled: false
      },
      chunking_config: {
        chunk_size: DEFAULT_CHUNKING_CONFIG.chunk_size,
        chunk_overlap: DEFAULT_CHUNKING_CONFIG.chunk_overlap,
        separators: DEFAULT_CHUNKING_CONFIG.separators.slice(),
        enable_multimodel: DEFAULT_CHUNKING_CONFIG.enable_multimodel,
        strategy: DEFAULT_CHUNKING_CONFIG.strategy,
        enable_parent_child: DEFAULT_CHUNKING_CONFIG.enable_parent_child,
        parser_engine_rules: deepCopyParserEngineRules()
      },
      storage_provider_config: { provider: p.storageProvider || 'local' },
      wiki_config: { synthesis_model_id: synthesis }
    };
  }

  /**
   * 技能适用边界：只支持创建 document + wiki；不得创建 faq / wiki 类型；不支持图索引。
   */
  function checkCreateSupport(input) {
    var i = input || {};
    if (i.type === 'faq') {
      return {
        allowed: false,
        code: 'TYPE_FAQ_NOT_SUPPORTED',
        reason: 'SmartQ 技能只支持创建 type=document 且 wiki_enabled=true 的知识库，不支持 FAQ 知识库（type=faq）；FAQ 请使用 FAQ 导入功能。'
      };
    }
    if (i.type === 'wiki') {
      return {
        allowed: false,
        code: 'TYPE_WIKI_NOT_SUPPORTED',
        reason: 'SmartQ 技能不支持创建独立 Wiki 知识库（type=wiki）；请创建 type=document 并通过 indexing_strategy.wiki_enabled=true 启用 Wiki 索引。'
      };
    }
    if (i.type && i.type !== 'document') {
      return {
        allowed: false,
        code: 'TYPE_UNSUPPORTED',
        reason: 'type 必须为 "document"（document+wiki 不是合法 type 值）。'
      };
    }
    if (i.graphEnabled === true) {
      return {
        allowed: false,
        code: 'GRAPH_NOT_SUPPORTED',
        reason: 'SmartQ 技能创建的知识库固定 graph_enabled=false，不支持图索引需求。'
      };
    }
    return { allowed: true, code: 'OK', reason: '' };
  }

  function hasKeyDeep(obj, keyName) {
    if (!obj || typeof obj !== 'object') return false;
    if (Object.prototype.hasOwnProperty.call(obj, keyName)) return true;
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      if (hasKeyDeep(obj[keys[i]], keyName)) return true;
    }
    return false;
  }

  function validateCreateBody(body) {
    var errors = [];
    if (!body || typeof body !== 'object') {
      return { ok: false, errors: ['请求体不是对象'] };
    }
    REQUIRED_CREATE_PATHS.forEach(function (pair) {
      var path = pair[0];
      var label = pair[1];
      if (!hasText(getPath(body, path))) {
        errors.push('缺少必需字段：' + label);
      }
    });
    if (body.type !== 'document') {
      errors.push('type 必须显式为 "document"（当前：' + String(body.type) + '）');
    }
    var idx = body.indexing_strategy;
    if (!idx || typeof idx !== 'object') {
      errors.push('缺少 indexing_strategy 对象');
    } else {
      if (idx.vector_enabled !== true) errors.push('indexing_strategy.vector_enabled 必须为 true');
      if (idx.keyword_enabled !== true) errors.push('indexing_strategy.keyword_enabled 必须为 true');
      if (idx.wiki_enabled !== true) errors.push('indexing_strategy.wiki_enabled 必须为 true');
      if (idx.graph_enabled !== false) errors.push('indexing_strategy.graph_enabled 必须为 false');
    }
    var chunk = body.chunking_config;
    if (!chunk || typeof chunk !== 'object') {
      errors.push('缺少 chunking_config 对象');
    } else {
      if (typeof chunk.chunk_size !== 'number') errors.push('chunking_config.chunk_size 必须为数字');
      if (typeof chunk.chunk_overlap !== 'number') errors.push('chunking_config.chunk_overlap 必须为数字');
      if (!Array.isArray(chunk.separators)) errors.push('chunking_config.separators 必须为数组');
      if (!hasText(chunk.strategy)) errors.push('chunking_config.strategy 不能为空');
      if (typeof chunk.enable_parent_child !== 'boolean') errors.push('chunking_config.enable_parent_child 必须为布尔值');
      if (!Array.isArray(chunk.parser_engine_rules) || chunk.parser_engine_rules.length === 0) {
        errors.push('chunking_config.parser_engine_rules 必须为非空数组');
      } else {
        chunk.parser_engine_rules.forEach(function (rule, i) {
          if (!rule || !Array.isArray(rule.file_types) || !hasText(rule.engine)) {
            errors.push('parser_engine_rules[' + i + '] 必须包含 file_types 数组与 engine 字符串');
          }
        });
      }
    }
    if (!body.storage_provider_config || !hasText(getPath(body, 'storage_provider_config.provider'))) {
      errors.push('缺少 storage_provider_config.provider');
    }
    if (idx && idx.wiki_enabled === true) {
      if (!body.wiki_config || !hasText(getPath(body, 'wiki_config.synthesis_model_id'))) {
        errors.push('wiki_enabled=true 时必须提供 wiki_config.synthesis_model_id');
      }
    }
    if (hasKeyDeep(body, 'enable_multimodal')) {
      errors.push('字段名拼写错误：应使用 enable_multimodel，而不是 enable_multimodal');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function coversParserEngineRules(body) {
    var rules = body && body.chunking_config && body.chunking_config.parser_engine_rules;
    if (!Array.isArray(rules)) return { ok: false, missing: REQUIRED_PARSER_TYPES.slice() };
    var covered = {};
    rules.forEach(function (rule) {
      if (!rule || !Array.isArray(rule.file_types)) return;
      rule.file_types.forEach(function (t) {
        if (rule.engine === 'intelliq_multimodal') covered[t] = true;
      });
    });
    var missing = REQUIRED_PARSER_TYPES.filter(function (t) {
      return !covered[t];
    });
    return { ok: missing.length === 0, missing: missing };
  }

  /* ------------------------------------------------------------------ *
   * 共享知识库：候选合并、定位消歧、写权限门禁
   * ------------------------------------------------------------------ */

  function buildKnowledgeBaseCandidates(ownList, sharedList) {
    var own = Array.isArray(ownList) ? ownList : [];
    var shared = Array.isArray(sharedList) ? sharedList : [];
    var candidates = [];
    own.forEach(function (kb) {
      if (!kb || !kb.id) return;
      candidates.push({
        id: kb.id,
        name: kb.name,
        type: kb.type,
        source: 'own',
        permission: 'admin',
        org: '',
        raw: kb
      });
    });
    shared.forEach(function (item) {
      var kb = (item && item.knowledge_base) || {};
      if (!kb.id) return;
      candidates.push({
        id: kb.id,
        name: kb.name,
        type: kb.type,
        source: 'shared',
        permission: item.permission,
        org: item.org_name || '',
        organizationId: item.organization_id,
        sourceTenantId: item.source_tenant_id,
        sharedAt: item.shared_at,
        shareId: item.share_id,
        raw: item
      });
    });
    return candidates;
  }

  /**
   * 定位规则：精确（区分大小写）唯一 → 忽略大小写唯一 → 多个匹配必须停下 → 未找到。
   * 返回 status: unique | case_insensitive | ambiguous | not_found
   */
  function locateKnowledgeBaseCandidate(candidates, queryName) {
    var list = Array.isArray(candidates) ? candidates : [];
    var name = String(queryName === undefined || queryName === null ? '' : queryName);

    var exact = list.filter(function (c) { return c.name === name; });
    if (exact.length === 1) {
      return { status: 'unique', matchType: 'exact', candidates: exact };
    }
    if (exact.length > 1) {
      return { status: 'ambiguous', matchType: 'exact', candidates: exact };
    }
    var lower = name.toLowerCase();
    var ci = list.filter(function (c) {
      return String(c.name || '').toLowerCase() === lower;
    });
    if (ci.length === 1) {
      return { status: 'case_insensitive', matchType: 'case_insensitive', candidates: ci };
    }
    if (ci.length > 1) {
      return { status: 'ambiguous', matchType: 'case_insensitive', candidates: ci };
    }
    return { status: 'not_found', matchType: 'none', candidates: [] };
  }

  /**
   * 定位计划：用户直接给完整 kb_id 时仍需详情复核；多匹配时必须停下请用户指定。
   */
  function planKnowledgeBaseTarget(input) {
    var i = input || {};
    if (hasText(i.directId)) {
      return {
        status: 'direct_id',
        candidate: { id: String(i.directId).trim() },
        requiresDetailReview: true,
        nextStep: 'get_knowledge_base_detail',
        message: '用户直接给出完整知识库 ID，仍需调用 GET /knowledge-bases/{id} 执行写权限门禁的详情复核。'
      };
    }
    var loc = locateKnowledgeBaseCandidate(i.candidates, i.queryName);
    if (loc.status === 'unique' || loc.status === 'case_insensitive') {
      return {
        status: loc.status,
        candidate: loc.candidates[0],
        requiresDetailReview: true,
        nextStep: 'get_knowledge_base_detail',
        message: '唯一命中知识库，进入详情复核。'
      };
    }
    if (loc.status === 'ambiguous') {
      return {
        status: 'ambiguous',
        candidates: loc.candidates,
        requiresDetailReview: false,
        nextStep: 'ask_user_to_choose',
        message: '存在多个匹配，必须停止上传，列出候选的 name、source、org、permission、id，请用户指定目标。'
      };
    }
    return {
      status: 'not_found',
      candidates: [],
      requiresDetailReview: false,
      nextStep: 'report_not_found',
      message: '未找到该知识库，不要猜测 ID；请列出候选或检查共享配置。'
    };
  }

  function normalizePermission(perm) {
    var p = String(perm === undefined || perm === null ? '' : perm).trim().toLowerCase();
    return PERMISSION_RANK[p] ? p : '';
  }

  /**
   * 有效权限受租户角色上限收敛：min(共享权限, 租户角色)。
   */
  function effectivePermission(sharedPermission, tenantRole) {
    var sp = normalizePermission(sharedPermission);
    var tr = normalizePermission(tenantRole);
    if (!sp) return '';
    if (!tr) return sp;
    return PERMISSION_RANK[sp] <= PERMISSION_RANK[tr] ? sp : tr;
  }

  /**
   * 写权限门禁（按 SKILL.md 顺序）：
   *   1) 初筛：共享库 permission 必须为 editor/admin，viewer 立即停止；
   *   2) 详情复核：共享库 detail.my_permission 必须为 editor/admin；
   *   3) 类型预检：detail.type == "faq" 时停止文件上传。
   * 返回 { allowed, step, reason }。
   */
  function writePermissionGate(input) {
    var i = input || {};
    var candidate = i.candidate || {};
    var detail = i.detail || null;

    if (candidate.source === 'agent_only' || candidate.sourceFromAgent === true) {
      return {
        allowed: false,
        step: 'visibility_check',
        reason: '仅通过共享智能体可见的知识库为只读，不支持上传文件；请空间管理员改为直接共享并授予 editor 或 admin。'
      };
    }

    if (candidate.source === 'shared') {
      var p = normalizePermission(candidate.permission);
      if (p !== 'editor' && p !== 'admin') {
        return {
          allowed: false,
          step: 'initial_screen',
          reason: '共享知识库为只读（permission=' + String(candidate.permission) + '），无法上传。'
        };
      }
    }

    if (!detail) {
      return {
        allowed: false,
        step: 'detail_review_required',
        reason: '上传前必须调用 GET /knowledge-bases/{id} 执行详情复核，缺少详情响应。'
      };
    }

    if (detail.type === 'faq') {
      return {
        allowed: false,
        step: 'type_precheck',
        reason: 'FAQ 知识库不支持文件上传，请使用 FAQ 导入功能。'
      };
    }

    if (hasText(detail.my_permission)) {
      var mp = normalizePermission(detail.my_permission);
      if (mp !== 'editor' && mp !== 'admin') {
        return {
          allowed: false,
          step: 'detail_review',
          reason: '共享知识库为只读（my_permission=' + String(detail.my_permission) + '），无法上传。'
        };
      }
    } else if (candidate.source === 'shared') {
      return {
        allowed: false,
        step: 'detail_review',
        reason: '共享知识库详情未返回 my_permission，无法确认可写权限，停止上传。'
      };
    }

    return { allowed: true, step: 'passed', reason: '' };
  }

  /* ------------------------------------------------------------------ *
   * 搜索：请求体构造、接口选择、结果合并
   * ------------------------------------------------------------------ */

  function getSearchEndpoint(mode, kbId) {
    if (mode === 'single') {
      if (!hasText(kbId)) throw new Error('单库混合搜索需要 kb_id。');
      return 'knowledge-bases/' + encodeURIComponent(kbId) + '/hybrid-search';
    }
    if (mode === 'cross') return 'knowledge-search';
    throw new Error('未知的搜索模式：' + String(mode));
  }

  function buildHybridSearchBody(params) {
    var p = params || {};
    if (!hasText(p.queryText)) {
      throw new Error('query_text 不能为空：单库混合搜索必须提供 query_text。');
    }
    var body = {
      query_text: String(p.queryText),
      match_count: typeof p.matchCount === 'number' ? p.matchCount : 5
    };
    if (typeof p.vectorThreshold === 'number') {
      body.vector_threshold = p.vectorThreshold;
    }
    return body;
  }

  function buildKnowledgeSearchBody(params) {
    var p = params || {};
    if (!hasText(p.query)) {
      throw new Error('query 不能为空：跨库语义搜索必须提供 query。');
    }
    if (!Array.isArray(p.knowledgeBaseIds)) {
      throw new Error('knowledge_base_ids 必须为数组。');
    }
    return {
      query: String(p.query),
      knowledge_base_ids: p.knowledgeBaseIds.slice()
    };
  }

  /**
   * 跨库向量+关键词检索：分别对每个知识库执行 hybrid-search，再按 score 降序合并。
   */
  function mergeHybridResults(lists) {
    var all = [];
    (Array.isArray(lists) ? lists : []).forEach(function (list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (item) {
        if (item && typeof item === 'object') all.push(item);
      });
    });
    var byId = {};
    var merged = [];
    all.forEach(function (item) {
      var key = item.id !== undefined && item.id !== null ? String(item.id) : null;
      if (key !== null) {
        if (Object.prototype.hasOwnProperty.call(byId, key)) {
          var idx = byId[key];
          if (Number(item.score) > Number(merged[idx].score)) merged[idx] = item;
          return;
        }
        byId[key] = merged.length;
      }
      merged.push(item);
    });
    merged.sort(function (a, b) {
      var sa = typeof a.score === 'number' ? a.score : -1;
      var sb = typeof b.score === 'number' ? b.score : -1;
      return sb - sa;
    });
    return merged;
  }

  /* ------------------------------------------------------------------ *
   * 写入 Markdown / 导入 URL / 上传表单
   * ------------------------------------------------------------------ */

  function validateManualBody(body) {
    var errors = [];
    if (!body || typeof body !== 'object') return { ok: false, errors: ['请求体不是对象'] };
    if (!hasText(body.title)) errors.push('title 不能为空');
    if (!hasText(body.content)) errors.push('content 不能为空');
    if (body.status !== 'publish') {
      errors.push('Markdown 写入必须携带 "status": "publish"，否则文档会停留在 draft 状态，不会触发索引和入库。');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function buildManualKnowledgeBody(params) {
    var p = params || {};
    if (p.status !== undefined && p.status !== 'publish') {
      throw new Error('Markdown 写入必须使用 status="publish"（收到：' + String(p.status) + '）。');
    }
    if (!hasText(p.content)) {
      throw new Error('Markdown content 不能为空。');
    }
    return {
      title: p.title,
      content: p.content,
      status: 'publish'
    };
  }

  function buildImportUrlBody(params) {
    var p = params || {};
    return {
      url: p.url,
      enable_multimodel: p.enableMultimodel === false ? false : true
    };
  }

  /**
   * 构造 multipart 表单：字段 file + enable_multimodel（精确拼写，不是 enable_multimodal）。
   */
  function buildUploadFormData(file, enableMultimodel) {
    if (typeof FormData === 'undefined') {
      throw new Error('当前环境不支持 FormData，无法构造文件上传表单。');
    }
    var fd = new FormData();
    fd.append('file', file);
    fd.append('enable_multimodel', enableMultimodel === false ? 'false' : 'true');
    return fd;
  }

  /* ------------------------------------------------------------------ *
   * 知识列表分页与响应归一化
   * ------------------------------------------------------------------ */

  function buildKnowledgeListQuery(params) {
    var p = params || {};
    var parts = [];
    if (p.page !== undefined) parts.push('page=' + encodeURIComponent(p.page));
    if (p.pageSize !== undefined) parts.push('page_size=' + encodeURIComponent(p.pageSize));
    if (hasText(p.tagId)) parts.push('tag_id=' + encodeURIComponent(p.tagId));
    return parts.join('&');
  }

  /**
   * 归一化知识列表分页响应；空列表是正常结果而不是错误。
   */
  function normalizeKnowledgePage(body) {
    requireSuccessBody(body);
    var data = Array.isArray(body.data) ? body.data : [];
    return {
      items: data,
      total: typeof body.total === 'number' ? body.total : data.length,
      page: typeof body.page === 'number' ? body.page : 1,
      page_size: typeof body.page_size === 'number' ? body.page_size : data.length
    };
  }

  /* ------------------------------------------------------------------ *
   * image_info 解析与展示规则
   * ------------------------------------------------------------------ */

  function parseImageInfo(raw) {
    if (raw === undefined || raw === null || raw === '') return [];
    if (Array.isArray(raw)) return raw.filter(function (x) { return x && typeof x === 'object'; });
    if (typeof raw === 'string') {
      var s = raw.trim();
      if (!s) return [];
      try {
        var parsed = JSON.parse(s);
        if (Array.isArray(parsed)) return parsed.filter(function (x) { return x && typeof x === 'object'; });
        return [];
      } catch (e) {
        return [];
      }
    }
    return [];
  }

  function imageCaption(image, knowledgeTitle) {
    var img = image || {};
    var caption = hasText(img.caption) ? String(img.caption).trim() : '';
    if (caption) return caption;
    if (hasText(knowledgeTitle)) return String(knowledgeTitle).trim();
    return '相关图片';
  }

  function imageMarkdown(image, knowledgeTitle) {
    var img = image || {};
    if (!hasText(img.url)) return '';
    var alt = imageCaption(img, knowledgeTitle).replace(/[\[\]]/g, '');
    return '![' + alt + '](<' + img.url + '>)';
  }

  /**
   * 从混合搜索结果的 text 分块中收集图片：
   *  - 仅处理 chunk_type === "text" 的分块；
   *  - image_info 可能是 JSON 字符串或数组，空值/解析失败时忽略并继续；
   *  - 只保留 url 非空的图片；
   *  - 去重：优先非空 original_url，否则按 url。
   */
  function collectImagesFromChunks(chunks) {
    var out = [];
    var seenOriginal = {};
    var seenUrl = {};
    (Array.isArray(chunks) ? chunks : []).forEach(function (chunk) {
      if (!chunk || chunk.chunk_type !== 'text') return;
      var images = parseImageInfo(chunk.image_info);
      images.forEach(function (img) {
        if (!img || !hasText(img.url)) return;
        var original = hasText(img.original_url) ? String(img.original_url) : '';
        if (original) {
          if (Object.prototype.hasOwnProperty.call(seenOriginal, original)) return;
          seenOriginal[original] = true;
        } else {
          if (Object.prototype.hasOwnProperty.call(seenUrl, img.url)) return;
          seenUrl[img.url] = true;
        }
        out.push({
          url: img.url,
          originalUrl: original,
          caption: img.caption || '',
          ocrText: img.ocr_text || ''
        });
      });
    });
    return out;
  }

  function isPresignedUrlUsable(issuedAtMs, nowMs) {
    var issued = Number(issuedAtMs);
    var now = nowMs === undefined ? Date.now() : Number(nowMs);
    if (!isFinite(issued) || !isFinite(now)) return false;
    if (now < issued) return true;
    return (now - issued) < PRESIGN_TTL_MS;
  }

  /* ------------------------------------------------------------------ *
   * 错误提示（HTTP 状态码 → 建议动作）
   * ------------------------------------------------------------------ */

  function describeHttpError(status) {
    var code = Number(status);
    if (HTTP_ERROR_HINTS[code]) return HTTP_ERROR_HINTS[code];
    return '未识别的 HTTP 状态码：' + String(status);
  }

  /* ------------------------------------------------------------------ *
   * 导出
   * ------------------------------------------------------------------ */

  return {
    // 常量
    PRESIGN_TTL_SECONDS: PRESIGN_TTL_SECONDS,
    PRESIGN_TTL_MS: PRESIGN_TTL_MS,
    PARSER_ENGINE_RULES: PARSER_ENGINE_RULES,
    REQUIRED_PARSER_TYPES: REQUIRED_PARSER_TYPES,
    DEFAULT_CHUNKING_CONFIG: DEFAULT_CHUNKING_CONFIG,
    HTTP_ERROR_HINTS: HTTP_ERROR_HINTS,

    // 工具
    hasText: hasText,
    getPath: getPath,
    cloneJson: cloneJson,
    truncate: truncate,

    // 凭据与请求
    checkCredentials: checkCredentials,
    normalizeBaseUrl: normalizeBaseUrl,
    buildUrl: buildUrl,
    generateRequestId: generateRequestId,
    buildHeaders: buildHeaders,

    // 响应
    isSuccessResponse: isSuccessResponse,
    normalizeErrorPayload: normalizeErrorPayload,
    formatApiError: formatApiError,
    requireSuccessBody: requireSuccessBody,
    parseJsonText: parseJsonText,
    requireDataId: requireDataId,

    // 模型
    modelSortKey: modelSortKey,
    selectModelId: selectModelId,
    validateModelsResponse: validateModelsResponse,
    resolveModelIds: resolveModelIds,

    // 创建知识库
    buildCreateKnowledgeBaseBody: buildCreateKnowledgeBaseBody,
    checkCreateSupport: checkCreateSupport,
    hasKeyDeep: hasKeyDeep,
    validateCreateBody: validateCreateBody,
    coversParserEngineRules: coversParserEngineRules,

    // 共享知识库
    buildKnowledgeBaseCandidates: buildKnowledgeBaseCandidates,
    locateKnowledgeBaseCandidate: locateKnowledgeBaseCandidate,
    planKnowledgeBaseTarget: planKnowledgeBaseTarget,
    normalizePermission: normalizePermission,
    effectivePermission: effectivePermission,
    writePermissionGate: writePermissionGate,

    // 搜索
    getSearchEndpoint: getSearchEndpoint,
    buildHybridSearchBody: buildHybridSearchBody,
    buildKnowledgeSearchBody: buildKnowledgeSearchBody,
    mergeHybridResults: mergeHybridResults,

    // 写入
    validateManualBody: validateManualBody,
    buildManualKnowledgeBody: buildManualKnowledgeBody,
    buildImportUrlBody: buildImportUrlBody,
    buildUploadFormData: buildUploadFormData,

    // 列表
    buildKnowledgeListQuery: buildKnowledgeListQuery,
    normalizeKnowledgePage: normalizeKnowledgePage,

    // image_info
    parseImageInfo: parseImageInfo,
    imageCaption: imageCaption,
    imageMarkdown: imageMarkdown,
    collectImagesFromChunks: collectImagesFromChunks,
    isPresignedUrlUsable: isPresignedUrlUsable,

    // 错误
    describeHttpError: describeHttpError
  };
});
