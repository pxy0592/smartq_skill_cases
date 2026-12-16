/*!
 * app.js —— index.html 的界面控制逻辑
 *
 * 负责：读取配置区、localStorage / sessionStorage 存取、创建 SmartQClient、
 *       调度运行（全部 / unit / api）、渲染统计与明细、筛选、人工检查清单、导出报告。
 */
(function () {
  'use strict';

  var R = window.SmartQRules;
  var RUN = window.SmartQRunner;
  var Client = window.SmartQClient;

  var STORAGE_CONFIG_KEY = 'smartq_browser_tests_config_v1';
  var STORAGE_MANUAL_KEY = 'smartq_browser_tests_manual_v1';
  var SS_API_KEY = 'smartq_browser_tests_api_key';

  var state = {
    results: {},       // id -> result
    manualMarks: {},   // id -> 'pass' | 'fail'
    running: false,
    stopRequested: false
  };

  /* --------------------------- DOM helpers --------------------------- */

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function logLine(text) {
    var box = $('log');
    var time = new Date().toLocaleTimeString('zh-CN');
    box.textContent += '[' + time + '] ' + text + '\n';
    box.scrollTop = box.scrollHeight;
  }

  /* --------------------------- 配置字段 --------------------------- */

  var CONFIG_FIELDS = [
    'baseUrl', 'apiKey', 'kb_id', 'kb_name', 'shared_kb_id', 'shared_kb_name', 'org_name',
    'viewer_kb_id', 'viewer_kb_name', 'faq_kb_id', 'knowledge_id', 'manual_knowledge_id',
    'query_text', 'query', 'url', 'invalid_api_key', 'sourceTenantApiKey',
    'pollMaxAttempts', 'pollIntervalMs', 'matchCount', 'runId'
  ];

  var NUMERIC_FIELDS = { pollMaxAttempts: 60, pollIntervalMs: 5000, matchCount: 5 };

  function getDomConfig() {
    var cfg = {};
    CONFIG_FIELDS.forEach(function (k) {
      var el = $('cfg-' + k);
      cfg[k] = el ? el.value : '';
    });
    cfg.allowWrite = $('cfg-allowWrite').checked;
    cfg.confirmDelete = $('cfg-confirmDelete').checked;
    Object.keys(NUMERIC_FIELDS).forEach(function (k) {
      var n = Number(cfg[k]);
      cfg[k] = isFinite(n) && n > 0 ? n : NUMERIC_FIELDS[k];
    });
    if (!cfg.runId) {
      cfg.runId = String(Date.now()).slice(-6) + '-' + Math.floor(Math.random() * 1000);
      $('cfg-runId').value = cfg.runId;
    }
    return cfg;
  }

  function setDomConfig(cfg) {
    CONFIG_FIELDS.forEach(function (k) {
      var el = $('cfg-' + k);
      if (!el) return;
      if (k === 'apiKey' || k === 'invalid_api_key' || k === 'sourceTenantApiKey') return; // 不写回敏感字段
      el.value = cfg[k] === undefined ? '' : cfg[k];
    });
    if (typeof cfg.allowWrite === 'boolean') $('cfg-allowWrite').checked = cfg.allowWrite;
  }

  function saveConfig() {
    var cfg = getDomConfig();
    try {
      // API Key 只存 sessionStorage（当前标签页），不落 localStorage
      sessionStorage.setItem(SS_API_KEY, cfg.apiKey || '');
      var persist = {};
      CONFIG_FIELDS.forEach(function (k) {
        if (k === 'apiKey' || k === 'invalid_api_key' || k === 'sourceTenantApiKey') return;
        persist[k] = cfg[k];
      });
      persist.allowWrite = cfg.allowWrite;
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(persist));
      $('config-status').textContent = '已保存配置（API Key 仅保存在当前标签页 sessionStorage）。';
      logLine('配置已保存。');
    } catch (e) {
      $('config-status').textContent = '保存配置失败：' + e.message;
    }
  }

  function loadConfig() {
    try {
      var raw = localStorage.getItem(STORAGE_CONFIG_KEY);
      if (raw) setDomConfig(JSON.parse(raw));
      var key = sessionStorage.getItem(SS_API_KEY);
      if (key) $('cfg-apiKey').value = key;
      $('config-status').textContent = '已从本地存储恢复非敏感配置。';
    } catch (e) {
      $('config-status').textContent = '读取本地配置失败：' + e.message;
    }
  }

  function clearConfig() {
    try {
      localStorage.removeItem(STORAGE_CONFIG_KEY);
      localStorage.removeItem(STORAGE_MANUAL_KEY);
      sessionStorage.removeItem(SS_API_KEY);
    } catch (e) { /* ignore */ }
    CONFIG_FIELDS.forEach(function (k) {
      var el = $('cfg-' + k);
      if (el) el.value = NUMERIC_FIELDS[k] !== undefined ? NUMERIC_FIELDS[k] : '';
    });
    $('cfg-allowWrite').checked = false;
    $('cfg-confirmDelete').checked = false;
    $('config-status').textContent = '已清除本地存储的配置。';
    logLine('已清除配置。');
  }

  /* --------------------------- 运行上下文 --------------------------- */

  function buildContext(cfg) {
    var client = null;
    if (R.hasText(cfg.baseUrl) && R.hasText(cfg.apiKey)) {
      client = new Client({
        baseUrl: cfg.baseUrl,
        apiKey: cfg.apiKey,
        poll: { maxAttempts: cfg.pollMaxAttempts, intervalMs: cfg.pollIntervalMs }
      });
    }
    var created = { kbId: null, knowledgeIds: [], manualKnowledgeId: null, sharedKnowledgeIds: [] };
    return {
      config: cfg,
      client: client,
      runId: cfg.runId,
      uniqueKeyword: 'TC-KW-' + cfg.runId,
      confirmDelete: cfg.confirmDelete === true,
      created: created,
      log: function (msg) { logLine(msg); },
      onFixture: function (key, value) {
        logLine('自动回填夹具 ' + key + ' = ' + value);
        var el = $('cfg-' + key);
        if (el && !R.hasText(el.value)) {
          el.value = value;
          cfg[key] = value;
          try {
            var persisted = JSON.parse(localStorage.getItem(STORAGE_CONFIG_KEY) || '{}');
            persisted[key] = value;
            localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(persisted));
          } catch (e) { /* ignore */ }
        }
      }
    };
  }

  /* --------------------------- 渲染 --------------------------- */

  function statusOf(test) {
    if (state.manualMarks[test.id] === 'pass') return 'manual_pass';
    if (state.manualMarks[test.id] === 'fail') return 'manual_fail';
    var r = state.results[test.id];
    if (r) return r.status;
    return test.mode === 'manual' ? 'manual' : 'pending';
  }

  function statusBadgeClass(status) {
    if (status === 'manual_pass') return 'manual_pass';
    if (status === 'manual_fail') return 'manual_fail';
    return status;
  }

  function resultFor(test) {
    var r = state.results[test.id];
    if (r) return r;
    var st = statusOf(test);
    return {
      id: test.id, name: test.name, category: test.category, priority: test.priority,
      mode: test.mode, status: st, durationMs: null, message: '',
      expected: '', actual: ''
    };
  }

  function renderStats() {
    var tests = RUN.listTests();
    var resultsObj = {};
    tests.forEach(function (t) {
      var st = statusOf(t);
      var r = state.results[t.id];
      resultsObj[t.id] = {
        status: st,
        mode: t.mode,
        durationMs: r ? r.durationMs : null
      };
    });
    var s = RUN.summarize(resultsObj, tests);
    var manualPending = 0;
    tests.forEach(function (t) {
      if (t.mode === 'manual' && (state.manualMarks[t.id] !== 'pass' && state.manualMarks[t.id] !== 'fail')) manualPending += 1;
    });
    $('stats').innerHTML = [
      '<div class="stat"><b>' + s.total + '</b><span>用例总数</span></div>',
      '<div class="stat pass"><b>' + s.pass + '</b><span>通过</span></div>',
      '<div class="stat fail"><b>' + s.fail + '</b><span>失败</span></div>',
      '<div class="stat skip"><b>' + s.skip + '</b><span>跳过</span></div>',
      '<div class="stat error"><b>' + s.error + '</b><span>错误</span></div>',
      '<div class="stat manual"><b>' + manualPending + '</b><span>待人工确认</span></div>'
    ].join('');
  }

  function currentFilter() {
    return {
      category: $('filter-category').value,
      priority: $('filter-priority').value,
      mode: $('filter-mode').value,
      status: $('filter-status').value,
      keyword: $('filter-keyword').value
    };
  }

  function renderTable() {
    var all = RUN.listTests();
    var filt = currentFilter();
    var statusByTest = {};
    all.forEach(function (t) { statusByTest[t.id] = statusOf(t); });
    var filtered = RUN.filterTests(all, {
      category: filt.category, priority: filt.priority, mode: filt.mode, keyword: filt.keyword,
      status: filt.status,
      results: (function () {
        var m = {};
        Object.keys(statusByTest).forEach(function (id) { m[id] = { status: statusByTest[id] }; });
        return m;
      })()
    });

    var rows = [];
    filtered.forEach(function (t) {
      var r = resultFor(t);
      var st = statusByTest[t.id];
      var label = statusLabelOf(st);
      var msgHtml = esc(r.message || '');
      if (r.expected || r.actual) {
        msgHtml += '<div class="exp-act">期望：' + esc(r.expected || '-') + '；实际：' + esc(r.actual || '-') + '</div>';
      }
      var manualHtml = '';
      if (t.mode === 'manual') {
        manualHtml = '<details class="manual-box"><summary>人工检查清单（' + t.checklist.length + ' 项）</summary><ul>' +
          t.checklist.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' +
          '<div class="manual-actions">' +
          '<button data-manual-pass="' + esc(t.id) + '">标记通过</button>' +
          '<button data-manual-fail="' + esc(t.id) + '">标记不通过</button>' +
          '</div></details>';
      }
      rows.push('<tr data-test-id="' + esc(t.id) + '">' +
        '<td><b>' + esc(t.id) + '</b></td>' +
        '<td>' + esc(t.name) + manualHtml + '</td>' +
        '<td>' + esc(t.category) + '</td>' +
        '<td>' + esc(t.priority) + '</td>' +
        '<td class="mode">' + esc(t.mode) + '</td>' +
        '<td><span class="badge ' + statusBadgeClass(st) + '">' + esc(label) + '</span></td>' +
        '<td>' + (r.durationMs === null || r.durationMs === undefined ? '-' : r.durationMs) + '</td>' +
        '<td class="msg">' + msgHtml + '</td>' +
        '</tr>');
    });
    $('results-body').innerHTML = rows.join('');
    $('filter-count').textContent = '显示 ' + filtered.length + ' / ' + all.length + ' 条';

    // 手动标记按钮绑定
    document.querySelectorAll('[data-manual-pass]').forEach(function (btn) {
      btn.addEventListener('click', function () { markManual(btn.getAttribute('data-manual-pass'), 'pass'); });
    });
    document.querySelectorAll('[data-manual-fail]').forEach(function (btn) {
      btn.addEventListener('click', function () { markManual(btn.getAttribute('data-manual-fail'), 'fail'); });
    });
  }

  function statusLabelOf(st) {
    switch (st) {
      case 'pass': return '通过';
      case 'manual_pass': return '通过（人工）';
      case 'fail': return '失败';
      case 'manual_fail': return '失败（人工）';
      case 'skip': return '跳过';
      case 'error': return '错误';
      case 'manual': return '待人工确认';
      default: return '未运行';
    }
  }

  function renderManualList() {
    var tests = RUN.listTests().filter(function (t) { return t.mode === 'manual'; });
    $('manual-list').innerHTML = tests.map(function (t) {
      var st = statusOf(t);
      return '<div class="card" style="padding:10px 12px;margin-bottom:10px">' +
        '<div><b>' + esc(t.id) + '</b> ' + esc(t.name) +
        ' <span class="badge ' + statusBadgeClass(st) + '">' + esc(statusLabelOf(st)) + '</span>' +
        ' <span class="muted">' + esc(t.category) + ' / ' + esc(t.priority) + '</span></div>' +
        '<div class="muted">' + esc(t.precondition || '') + '</div>' +
        '<ul>' + t.checklist.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' +
        '<div class="muted">预期：' + esc(t.expected || '') + '</div>' +
        '<div class="manual-actions">' +
        '<button data-manual-pass="' + esc(t.id) + '">标记通过</button>' +
        '<button data-manual-fail="' + esc(t.id) + '">标记不通过</button>' +
        '</div></div>';
    }).join('');
    document.querySelectorAll('#manual-list [data-manual-pass]').forEach(function (btn) {
      btn.addEventListener('click', function () { markManual(btn.getAttribute('data-manual-pass'), 'pass'); });
    });
    document.querySelectorAll('#manual-list [data-manual-fail]').forEach(function (btn) {
      btn.addEventListener('click', function () { markManual(btn.getAttribute('data-manual-fail'), 'fail'); });
    });
  }

  function markManual(id, mark) {
    state.manualMarks[id] = mark;
    try {
      localStorage.setItem(STORAGE_MANUAL_KEY, JSON.stringify(state.manualMarks));
    } catch (e) { /* ignore */ }
    logLine('人工用例 ' + id + ' 标记为：' + (mark === 'pass' ? '通过' : '不通过'));
    renderAll();
  }

  function renderAll() {
    renderStats();
    renderTable();
    renderManualList();
  }

  /* --------------------------- 运行 --------------------------- */

  function setRunning(flag) {
    state.running = flag;
    $('btn-run-all').disabled = flag;
    $('btn-run-unit').disabled = flag;
    $('btn-run-api').disabled = flag;
    $('btn-stop').disabled = !flag;
  }

  function showBanner(html, kind) {
    var b = $('run-banner');
    if (!html) { b.className = 'hidden'; b.innerHTML = ''; return; }
    b.className = kind === 'ok' ? 'ok-banner' : 'warn-banner';
    b.innerHTML = html;
  }

  async function runTests(tests, title) {
    if (state.running) return;
    state.stopRequested = false;
    setRunning(true);
    state.results = {};
    showBanner('', '');
    var cfg = getDomConfig();
    var ctx = buildContext(cfg);

    if (!ctx.client) {
      showBanner('未完整配置 SMARTQ_BASE_URL / SMARTQ_API_KEY：unit 用例仍会执行，api 用例将被跳过（skip）。', 'warn');
    }
    if (cfg.allowWrite) {
      showBanner('⚠ 已开启「允许写操作」：会真实创建/上传/写入/编辑 SmartQ 资源，请确认这是测试租户。', 'warn');
    }

    var total = tests.length;
    var done = 0;
    var bar = $('progress-bar');
    bar.max = total;
    bar.value = 0;
    $('progress-text').textContent = title + '：0 / ' + total;

    logLine('==== 开始运行：' + title + '（' + total + ' 条）====');

    var resultsList = await RUN.runMany(tests, ctx, {
      shouldStop: function () { return state.stopRequested; },
      onResult: function (res, i, n) {
        if (res.mode !== 'manual') state.results[res.id] = res;
        done = i + 1;
        bar.value = done;
        $('progress-text').textContent = title + '：' + done + ' / ' + n;
        renderStats();
        renderTable();
        if (res.status !== 'pass' && res.mode !== 'manual') {
          logLine(res.id + ' [' + res.status + '] ' + (res.message || '').slice(0, 200));
        }
      }
    });

    logLine('==== 运行结束：通过 ' + resultsList.filter(function (r) { return r.status === 'pass'; }).length +
      '，失败 ' + resultsList.filter(function (r) { return r.status === 'fail'; }).length +
      '，跳过 ' + resultsList.filter(function (r) { return r.status === 'skip'; }).length +
      '，错误 ' + resultsList.filter(function (r) { return r.status === 'error'; }).length + ' ====');
    setRunning(false);
    renderAll();
    if (state.stopRequested) {
      showBanner('运行已被用户停止。', 'warn');
      logLine('用户停止了本次运行。');
    }
  }

  /* --------------------------- 导出 --------------------------- */

  function buildReportInputs() {
    var cfg = getDomConfig();
    var resultsObj = {};
    RUN.listTests().forEach(function (t) {
      var st = statusOf(t);
      var r = state.results[t.id];
      resultsObj[t.id] = r ? Object.assign({}, r, { status: st }) : { status: st, mode: t.mode, durationMs: null, message: '' };
    });
    return { cfg: cfg, resultsObj: resultsObj };
  }

  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function exportJson() {
    var inp = buildReportInputs();
    var report = RUN.buildJsonReport(inp.cfg, inp.resultsObj, {
      source: 'smartq-browser-tests',
      note: 'API Key 已隐藏；该报告只包含配置摘要与运行结果'
    });
    download('smartq-browser-test-report.json', JSON.stringify(report, null, 2), 'application/json;charset=utf-8');
    logLine('已导出 JSON 报告。');
  }

  function exportMarkdown() {
    var inp = buildReportInputs();
    var md = RUN.buildMarkdownReport(inp.cfg, inp.resultsObj, {});
    download('smartq-browser-test-report.md', md, 'text/markdown;charset=utf-8');
    logLine('已导出 Markdown 报告。');
  }

  /* --------------------------- 事件绑定 --------------------------- */

  function bindEvents() {
    $('btn-save-config').addEventListener('click', saveConfig);
    $('btn-clear-config').addEventListener('click', clearConfig);
    $('btn-run-all').addEventListener('click', function () {
      runTests(RUN.listTests(), '全部测试');
    });
    $('btn-run-unit').addEventListener('click', function () {
      runTests(RUN.listTests().filter(function (t) { return t.mode === 'unit'; }), '离线规则测试（unit）');
    });
    $('btn-run-api').addEventListener('click', function () {
      runTests(RUN.listTests().filter(function (t) { return t.mode === 'api'; }), '在线 API 测试（api）');
    });
    $('btn-stop').addEventListener('click', function () {
      state.stopRequested = true;
      logLine('已请求停止运行（当前用例结束后停止）。');
    });
    $('btn-reset-results').addEventListener('click', function () {
      state.results = {};
      state.manualMarks = {};
      try { localStorage.removeItem(STORAGE_MANUAL_KEY); } catch (e) { /* ignore */ }
      $('progress-bar').value = 0;
      $('progress-text').textContent = '尚未运行';
      renderAll();
      logLine('已清空本地结果（不会删除 SmartQ 资源）。');
    });
    $('btn-export-json').addEventListener('click', exportJson);
    $('btn-export-md').addEventListener('click', exportMarkdown);

    ['filter-category', 'filter-priority', 'filter-mode', 'filter-status'].forEach(function (id) {
      $(id).addEventListener('change', renderTable);
    });
    $('filter-keyword').addEventListener('input', renderTable);
    $('cfg-allowWrite').addEventListener('change', function () {
      if (this.checked) {
        showBanner('已开启「允许写操作」：仅对测试租户使用；写操作会真实修改 SmartQ 数据。', 'warn');
      } else {
        showBanner('', '');
      }
    });
    $('cfg-confirmDelete').addEventListener('change', function () {
      if (this.checked) {
        logLine('已开启「允许删除」：删除类用例将在确认后执行真实 DELETE 请求。');
      }
    });
  }

  /* --------------------------- 启动 --------------------------- */

  function init() {
    loadConfig();
    try {
      var marks = localStorage.getItem(STORAGE_MANUAL_KEY);
      if (marks) state.manualMarks = JSON.parse(marks) || {};
    } catch (e) { /* ignore */ }
    bindEvents();
    renderAll();
    logLine('测试套件已加载，共注册 ' + RUN.listTests().length + ' 条测试。');
    var set = RUN.listTests();
    var cnt = { unit: 0, api: 0, manual: 0 };
    set.forEach(function (t) { cnt[t.mode] += 1; });
    logLine('方式分布：unit ' + cnt.unit + '，api ' + cnt.api + '，manual ' + cnt.manual);
    if (typeof fetch === 'undefined') {
      showBanner('当前浏览器不支持 fetch，无法执行 API 测试。', 'warn');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
