/*!
 * smartq-client.js —— SmartQ API 客户端（浏览器 fetch 封装）
 *
 * 依据 SKILL.md：
 *   - 所有请求发到 $SMARTQ_BASE_URL，请求头含 X-API-Key、X-Request-ID、Content-Type: application/json
 *     （multipart 文件上传除外，不设置 Content-Type，由浏览器生成 boundary）
 *   - 成功判定：响应 JSON 为对象且 success === true
 *   - 错误解析：error.code / error.message / error.details
 *   - parse_status 轮询：pending/processing → 继续等待；completed → 返回；
 *     failed → 抛出含 error_message 的错误；超时 → 抛出超时错误
 */
(function (root) {
  'use strict';

  var Rules = root.SmartQRules;
  if (!Rules && typeof require === 'function') {
    Rules = require('./rules.js');
  }

  function SmartQApiError(message, info) {
    var err = new Error(message);
    err.name = 'SmartQApiError';
    info = info || {};
    err.status = info.status;
    err.code = info.code || 'UNKNOWN_ERROR';
    err.details = info.details || '';
    err.body = info.body === undefined ? null : info.body;
    err.transport = !!info.transport;
    return err;
  }

  function isSuccess(body) {
    return !!body && typeof body === 'object' && body.success === true;
  }

  /**
   * 统一 requireSuccess 判定：不是一个 success === true 的 JSON 对象就抛出错误。
   */
  function requireSuccess(body, status) {
    if (isSuccess(body)) return body;
    var payload = Rules.normalizeErrorPayload(body);
    var message = 'SmartQ API 请求失败：' + [payload.code, payload.message, payload.details]
      .filter(function (x) { return !!x; }).join(': ');
    throw new SmartQApiError(message, {
      status: status,
      code: payload.code,
      details: payload.details,
      body: body
    });
  }

  /**
   * 解析一次 fetch 的响应：检查 HTTP 状态 + JSON 解析 + success 判定。
   */
  function parseFetchResponse(resp, text) {
    var rawText = text === undefined || text === null ? '' : String(text);
    if (!rawText.trim()) {
      throw new SmartQApiError(
        'SmartQ API 返回了空响应，未找到 success 字段（HTTP ' + resp.status + '）',
        { status: resp.status, code: 'EMPTY_RESPONSE' }
      );
    }
    var parsed = Rules.parseJsonText(text);
    if (!resp.ok) {
      if (parsed.isJson && parsed.json && typeof parsed.json === 'object' && parsed.json.error) {
        var payload = Rules.normalizeErrorPayload(parsed.json);
        throw new SmartQApiError(
          'SmartQ API 请求失败（HTTP ' + resp.status + '）：' + [payload.code, payload.message, payload.details]
            .filter(function (x) { return !!x; }).join(': ') + ' —— 建议：' + Rules.describeHttpError(resp.status),
          { status: resp.status, code: payload.code, details: payload.details, body: parsed.json }
        );
      }
      throw new SmartQApiError(
        'SmartQ API 请求失败（HTTP ' + resp.status + '）：' + Rules.truncate(text, 300) + ' —— 建议：' + Rules.describeHttpError(resp.status),
        { status: resp.status, code: 'HTTP_' + resp.status, body: parsed.json }
      );
    }
    if (!parsed.isJson) {
      throw new SmartQApiError(
        'SmartQ API 返回了无效 JSON：' + Rules.truncate(text, 300),
        { status: resp.status, code: 'INVALID_JSON' }
      );
    }
    if (!isSuccess(parsed.json)) {
      requireSuccess(parsed.json, resp.status);
    }
    return parsed.json;
  }

  function SmartQClient(config) {
    config = config || {};
    this.baseUrl = Rules.normalizeBaseUrl(config.baseUrl);
    this.apiKey = config.apiKey || '';
    this.fetchImpl = config.fetch || (typeof fetch !== 'undefined' ? fetch.bind(root) : null);
    this.timeoutMs = typeof config.timeoutMs === 'number' ? config.timeoutMs : 120000;
    this.connectTimeoutMs = typeof config.connectTimeoutMs === 'number' ? config.connectTimeoutMs : 10000;
    this.poll = config.poll || {};
    this.poll.maxAttempts = typeof this.poll.maxAttempts === 'number' ? this.poll.maxAttempts : 60;
    this.poll.intervalMs = typeof this.poll.intervalMs === 'number' ? this.poll.intervalMs : 5000;
    this.lastRequestId = '';
  }

  SmartQClient.prototype.assertCreds = function () {
    var check = Rules.checkCredentials({ baseUrl: this.baseUrl, apiKey: this.apiKey });
    if (!check.ok) {
      var err = new SmartQApiError(check.message, { code: 'MISSING_CREDENTIALS' });
      throw err;
    }
  };

  /**
   * 底层请求：method + endpoint（相对路径）。返回解析后的 JSON（已通过 success 判定）。
   * options: { body: JSON 对象 | null, formData: FormData | null, headers: {}, timeoutMs }
   */
  SmartQClient.prototype.request = async function (method, endpoint, options) {
    options = options || {};
    this.assertCreds();
    var url = Rules.buildUrl(this.baseUrl, endpoint);
    var requestId = Rules.generateRequestId();
    this.lastRequestId = requestId;

    var isMultipart = !!options.formData;
    var headers = {
      'X-API-Key': this.apiKey,
      'X-Request-ID': requestId
    };
    if (!isMultipart) {
      headers['Content-Type'] = 'application/json';
    }

    var init = {
      method: String(method || 'GET').toUpperCase(),
      headers: headers,
      mode: 'cors',
      cache: 'no-store'
    };
    if (options.formData) {
      init.body = options.formData;
    } else if (options.body !== undefined && options.body !== null) {
      init.body = JSON.stringify(options.body);
    }

    var controller = null;
    var timer = null;
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      init.signal = controller.signal;
      var timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : this.timeoutMs;
      timer = setTimeout(function () { controller.abort(); }, timeoutMs);
    }

    var resp;
    var text;
    try {
      resp = await this.fetchImpl(url, init);
      text = await resp.text();
    } catch (e) {
      var isAbort = e && (e.name === 'AbortError' || e.name === 'TimeoutError');
      throw new SmartQApiError(
        isAbort
          ? '请求超时（' + (options.timeoutMs || this.timeoutMs) + ' ms）：' + method + ' ' + endpoint
          : '网络请求失败（无法连接 SmartQ 服务或浏览器 CORS 拦截）：' + (e && e.message ? e.message : String(e)) +
            '。请检查 SMARTQ_BASE_URL 是否可达，以及是否需要通过 tools/cors-proxy.mjs 转发。',
        { transport: true, code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR' }
      );
    } finally {
      if (timer) clearTimeout(timer);
    }

    return parseFetchResponse(resp, text);
  };

  SmartQClient.prototype.get = function (endpoint) {
    return this.request('GET', endpoint);
  };
  SmartQClient.prototype.post = function (endpoint, body) {
    return this.request('POST', endpoint, { body: body });
  };
  SmartQClient.prototype.put = function (endpoint, body) {
    return this.request('PUT', endpoint, { body: body });
  };
  SmartQClient.prototype.del = function (endpoint) {
    return this.request('DELETE', endpoint);
  };

  /* ---------------- 业务接口 ---------------- */

  SmartQClient.prototype.listModels = function () {
    return this.get('models');
  };

  /**
   * 解析出可用于创建知识库的模型 ID；规则来自 rules.resolveModelIds（内置优先）。
   */
  SmartQClient.prototype.resolveModelIds = async function () {
    var modelsResponse = await this.listModels();
    return Rules.resolveModelIds(modelsResponse);
  };

  SmartQClient.prototype.listKnowledgeBases = function () {
    return this.get('knowledge-bases');
  };

  SmartQClient.prototype.listSharedKnowledgeBases = function (params) {
    var p = params || {};
    var parts = [];
    if (p.type) parts.push('type=' + encodeURIComponent(p.type));
    if (p.keyword) parts.push('keyword=' + encodeURIComponent(p.keyword));
    var ep = 'shared-knowledge-bases' + (parts.length ? '?' + parts.join('&') : '');
    return this.get(ep);
  };

  SmartQClient.prototype.getKnowledgeBase = function (kbId) {
    return this.get('knowledge-bases/' + encodeURIComponent(kbId));
  };

  SmartQClient.prototype.createKnowledgeBase = function (body) {
    return this.post('knowledge-bases', body);
  };

  SmartQClient.prototype.listKnowledge = function (kbId, query) {
    var qs = typeof query === 'string' ? query : Rules.buildKnowledgeListQuery(query);
    return this.get('knowledge-bases/' + encodeURIComponent(kbId) + '/knowledge' + (qs ? '?' + qs : ''));
  };

  SmartQClient.prototype.getKnowledge = function (knowledgeId) {
    return this.get('knowledge/' + encodeURIComponent(knowledgeId));
  };

  /**
   * multipart 文件上传：字段 file + enable_multimodel。
   */
  SmartQClient.prototype.uploadFile = function (kbId, file, enableMultimodel) {
    var fd = Rules.buildUploadFormData(file, enableMultimodel);
    return this.request('POST',
      'knowledge-bases/' + encodeURIComponent(kbId) + '/knowledge/file',
      { formData: fd });
  };

  SmartQClient.prototype.importUrl = function (kbId, url, enableMultimodel) {
    var body = Rules.buildImportUrlBody({ url: url, enableMultimodel: enableMultimodel });
    return this.post('knowledge-bases/' + encodeURIComponent(kbId) + '/knowledge/url', body);
  };

  SmartQClient.prototype.createManualKnowledge = function (kbId, params) {
    var body = Rules.buildManualKnowledgeBody(params);
    return this.post('knowledge-bases/' + encodeURIComponent(kbId) + '/knowledge/manual', body);
  };

  SmartQClient.prototype.updateManualKnowledge = function (knowledgeId, params) {
    return this.put('knowledge/manual/' + encodeURIComponent(knowledgeId), {
      title: params.title,
      content: params.content
    });
  };

  SmartQClient.prototype.hybridSearch = function (kbId, params) {
    var body = Rules.buildHybridSearchBody(params);
    return this.post('knowledge-bases/' + encodeURIComponent(kbId) + '/hybrid-search', body);
  };

  SmartQClient.prototype.knowledgeSearch = function (params) {
    var body = Rules.buildKnowledgeSearchBody(params);
    return this.post('knowledge-search', body);
  };

  SmartQClient.prototype.deleteKnowledge = function (knowledgeId) {
    return this.del('knowledge/' + encodeURIComponent(knowledgeId));
  };

  /**
   * 删除知识条目（按 SKILL.md 的成功判定规则）：
   *   - 响应体非空：requireSuccess 必须为 success:true；
   *   - 响应体为空（允许的成功形式）：再次 GET /knowledge/:id 确认返回 404 才算删除成功。
   * 返回 { deleted: true, verifiedBy: 'success' | '404' }。
   */
  SmartQClient.prototype.deleteKnowledgeChecked = async function (knowledgeId) {
    var resp;
    var rawText = '';
    try {
      // 直接使用底层 request 无法拿到「空响应」区分，这里显式 fetch 一次
      var url = Rules.buildUrl(this.baseUrl, 'knowledge/' + encodeURIComponent(knowledgeId));
      var headers = { 'X-API-Key': this.apiKey, 'X-Request-ID': Rules.generateRequestId() };
      var r = await this.fetchImpl(url, { method: 'DELETE', headers: headers, mode: 'cors', cache: 'no-store' });
      rawText = await r.text();
      if (!r.ok) {
        throw new SmartQApiError(
          'SmartQ API 请求失败（HTTP ' + r.status + '）删除知识条目',
          { status: r.status, code: 'HTTP_' + r.status, body: Rules.parseJsonText(rawText).json }
        );
      }
      if (rawText && rawText.trim()) {
        var parsed = Rules.parseJsonText(rawText);
        if (!parsed.isJson) {
          throw new SmartQApiError('SmartQ API 返回了无效 JSON：' + Rules.truncate(rawText, 200), { status: r.status, code: 'INVALID_JSON' });
        }
        requireSuccess(parsed.json, r.status);
        return { deleted: true, verifiedBy: 'success' };
      }
    } catch (e) {
      if (e && e.name === 'SmartQApiError') throw e;
      throw new SmartQApiError('网络请求失败：' + (e && e.message ? e.message : String(e)), { transport: true, code: 'NETWORK_ERROR' });
    }

    // 空成功响应：必须再查一次，确认 404
    try {
      await this.getKnowledge(knowledgeId);
    } catch (e2) {
      if (e2 && e2.status === 404) {
        return { deleted: true, verifiedBy: '404' };
      }
      throw e2;
    }
    throw new SmartQApiError(
      '删除接口返回空响应，但再次 GET /knowledge/' + knowledgeId + ' 仍能读到该条目（未确认删除成功）',
      { code: 'DELETE_NOT_CONFIRMED' }
    );
  };

  /**
   * 对幂等 GET 请求在 500 时做有限次重试（SKILL.md：500 短暂等待后重试）。
   * 非 GET（创建/上传等非幂等请求）不自动重试。
   */
  SmartQClient.prototype.getWithRetry = async function (endpoint, options) {
    var opts = options || {};
    var maxRetries = typeof opts.maxRetries === 'number' ? opts.maxRetries : 1;
    var delayMs = typeof opts.delayMs === 'number' ? opts.delayMs : 500;
    var sleep = opts.sleep || function (ms) {
      return new Promise(function (resolve) { setTimeout(resolve, ms); });
    };
    var lastErr = null;
    for (var attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this.get(endpoint);
      } catch (e) {
        lastErr = e;
        var retriable = e && (e.status === 500 || e.code === 'HTTP_500' || e.code === 'NETWORK_ERROR' || e.code === 'TIMEOUT');
        if (!retriable || attempt === maxRetries) throw e;
        if (opts.onRetry) { try { opts.onRetry(e, attempt + 1); } catch (e3) { /* ignore */ } }
        await sleep(delayMs);
      }
    }
    throw lastErr;
  };

  /* ---------------- parse_status 轮询 ---------------- */

  /**
   * 轮询 GET /knowledge/:id：
   *   pending / processing → 等待后重试；
   *   completed → 返回 { knowledgeId, parseStatus:'completed', enableStatus, data };
   *   failed → 抛出错误（含 error_message）；
   *   其他值 → 抛出「未知的 parse_status」错误；
   *   达到 maxAttempts → 抛出超时错误。
   *
   * options: { maxAttempts, intervalMs, onUpdate(data, attempt), sleep(ms) 可注入（测试用） }
   */
  SmartQClient.prototype.pollKnowledgeUntilDone = async function (knowledgeId, options) {
    options = options || {};
    var maxAttempts = typeof options.maxAttempts === 'number' ? options.maxAttempts : this.poll.maxAttempts;
    var intervalMs = typeof options.intervalMs === 'number' ? options.intervalMs : this.poll.intervalMs;
    var sleep = options.sleep || function (ms) {
      return new Promise(function (resolve) { setTimeout(resolve, ms); });
    };

    var lastData = null;
    for (var attempt = 1; attempt <= maxAttempts; attempt++) {
      var response = await this.getKnowledge(knowledgeId);
      // getKnowledge 已做 requireSuccess
      var data = response && response.data ? response.data : {};
      lastData = data;
      var parseStatus = data.parse_status;

      if (typeof options.onUpdate === 'function') {
        try { options.onUpdate(data, attempt); } catch (e) { /* 回调失败不影响轮询 */ }
      }

      if (parseStatus === 'completed') {
        return {
          knowledgeId: knowledgeId,
          parseStatus: 'completed',
          enableStatus: data.enable_status,
          data: data
        };
      }
      if (parseStatus === 'failed') {
        var msg = data.error_message || '未知解析错误';
        throw new SmartQApiError(
          '知识解析失败：parse_status=failed；knowledge_id=' + knowledgeId + '；error_message=' + msg,
          { code: 'PARSE_FAILED', details: msg, body: response }
        );
      }
      if (parseStatus === 'pending' || parseStatus === 'processing') {
        if (attempt === maxAttempts) {
          throw new SmartQApiError(
            '等待知识解析超时：已轮询 ' + maxAttempts + ' 次（每次间隔 ' + intervalMs + ' ms），最后一次 parse_status=' + String(parseStatus),
            { code: 'PARSE_TIMEOUT', body: response }
          );
        }
        await sleep(intervalMs);
        continue;
      }
      throw new SmartQApiError(
        '未知的 parse_status：' + String(parseStatus) + '（knowledge_id=' + knowledgeId + '）',
        { code: 'UNKNOWN_PARSE_STATUS', body: response }
      );
    }
    throw new SmartQApiError(
      '等待知识解析超时：已轮询 ' + maxAttempts + ' 次（knowledge_id=' + knowledgeId + '）',
      { code: 'PARSE_TIMEOUT', body: lastData }
    );
  };

  /* ---------------- 导出 ---------------- */

  root.SmartQClient = SmartQClient;
  root.SmartQApiError = SmartQApiError;
  root.SmartQClientInternals = {
    requireSuccess: requireSuccess,
    parseFetchResponse: parseFetchResponse,
    isSuccess: isSuccess
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = {
      SmartQClient: SmartQClient,
      SmartQApiError: SmartQApiError,
      requireSuccess: requireSuccess,
      parseFetchResponse: parseFetchResponse,
      isSuccess: isSuccess
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
