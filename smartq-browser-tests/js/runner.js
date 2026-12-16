/*!
 * runner.js —— SmartQ 浏览器测试套件：迷你测试运行器
 *
 * 职责：注册用例、断言工具、按筛选条件执行、统计（通过/失败/跳过/错误）、
 *       记录耗时、导出 JSON / Markdown 报告。
 *
 * 用例定义结构：
 *   {
 *     id: 'TC-SMARTQ-009',          // 必有，稳定编号
 *     name: '…',                     // 必有
 *     category: '功能|异常|边界|权限|触发',
 *     priority: 'P0|P1|P2',
 *     mode: 'unit' | 'api' | 'manual',
 *     precondition: '…',
 *     expected: '…',
 *     requiresWrite: false,
 *     requires: ['kb_id'],           // 必需的配置字段（缺失 → skip）
 *     checklist: ['…'],              // 仅 manual 用例：人工检查清单
 *     run: async (ctx) => {}         // unit/api 用例
 *   }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SmartQRunner = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 错误类型
   * ------------------------------------------------------------------ */

  function AssertionError(message, expected, actual) {
    var e = new Error(message);
    e.name = 'AssertionError';
    e.expected = expected;
    e.actual = actual;
    return e;
  }

  function SkipError(reason) {
    var e = new Error(reason || '跳过');
    e.name = 'SkipError';
    e.skip = true;
    return e;
  }

  /* ------------------------------------------------------------------ *
   * 断言工具：失败信息统一带「期望 vs 实际」
   * ------------------------------------------------------------------ */

  function fmt(value) {
    if (value === undefined) return 'undefined';
    if (value === null) return 'null';
    if (typeof value === 'string') {
      var s = value.length > 400 ? value.slice(0, 400) + '…' : value;
      return JSON.stringify(s);
    }
    try {
      var j = JSON.stringify(value);
      if (j === undefined) return String(value);
      return j.length > 400 ? j.slice(0, 400) + '…' : j;
    } catch (e) {
      return String(value);
    }
  }

  function failMessage(message, expected, actual) {
    var parts = [message || '断言失败'];
    parts.push('期望 ' + fmt(expected));
    parts.push('实际 ' + fmt(actual));
    return parts.join('；');
  }

  var assert = {
    ok: function (value, message) {
      if (!value) throw AssertionError(failMessage(message || '期望为真值', true, value), true, value);
      return value;
    },
    equal: function (actual, expected, message) {
      if (actual !== expected) {
        throw AssertionError(failMessage(message || '值不相等', expected, actual), expected, actual);
      }
      return actual;
    },
    notEqual: function (actual, unexpected, message) {
      if (actual === unexpected) {
        throw AssertionError(failMessage(message || '值不应相等', '≠ ' + fmt(unexpected), actual), '≠ ' + fmt(unexpected), actual);
      }
      return actual;
    },
    deepEqual: function (actual, expected, message) {
      var a = JSON.stringify(actual);
      var b = JSON.stringify(expected);
      if (a !== b) {
        throw AssertionError(failMessage(message || '结构不相等', expected, actual), expected, actual);
      }
      return actual;
    },
    includes: function (haystack, needle, message) {
      var ok = false;
      if (typeof haystack === 'string') ok = haystack.indexOf(needle) !== -1;
      else if (Array.isArray(haystack)) ok = haystack.indexOf(needle) !== -1;
      if (!ok) {
        throw AssertionError(failMessage(message || '未包含期望内容', '包含 ' + fmt(needle), haystack), needle, haystack);
      }
      return haystack;
    },
    notIncludes: function (haystack, needle, message) {
      var hit = false;
      if (typeof haystack === 'string') hit = haystack.indexOf(needle) !== -1;
      else if (Array.isArray(haystack)) hit = haystack.indexOf(needle) !== -1;
      if (hit) {
        throw AssertionError(failMessage(message || '不应包含该内容', '不包含 ' + fmt(needle), haystack), '不包含 ' + fmt(needle), haystack);
      }
      return haystack;
    },
    match: function (text, regex, message) {
      if (!regex.test(String(text))) {
        throw AssertionError(failMessage(message || '文本不匹配正则', String(regex), text), String(regex), text);
      }
      return text;
    },
    truthy: function (value, message) {
      if (!value) throw AssertionError(failMessage(message || '期望为真值', 'truthy', value), 'truthy', value);
      return value;
    },
    has: function (obj, key, message) {
      var has = obj !== null && obj !== undefined && Object.prototype.hasOwnProperty.call(obj, key);
      if (!has) throw AssertionError(failMessage(message || ('缺少字段 ' + key), '存在字段 ' + key, obj), key, obj);
      return obj[key];
    },
    atLeast: function (value, min, message) {
      if (!(Number(value) >= min)) {
        throw AssertionError(failMessage(message || '数值小于期望下限', '>= ' + min, value), min, value);
      }
      return value;
    },
    atMost: function (value, max, message) {
      if (!(Number(value) <= max)) {
        throw AssertionError(failMessage(message || '数值超过期望上限', '<= ' + max, value), max, value);
      }
      return value;
    },
    between: function (value, min, max, message) {
      var n = Number(value);
      if (!(n >= min && n <= max)) {
        throw AssertionError(failMessage(message || '数值不在范围内', min + ' ~ ' + max, value), min + ' ~ ' + max, value);
      }
      return value;
    },
    /**
     * 期望同步函数（或返回 Promise 的函数）抛错；predicate 可为正则或函数。
     */
    throws: function (fn, predicate, message) {
      var threw = false;
      var caught = null;
      try {
        fn();
      } catch (e) {
        threw = true;
        caught = e;
      }
      if (!threw) throw AssertionError(failMessage(message || '期望抛出错误但未抛出', '抛出错误', '未抛出'), 'throws', 'no error');
      if (predicate) {
        if (predicate instanceof RegExp) {
          if (!predicate.test(String(caught && caught.message))) {
            throw AssertionError(failMessage(message || '错误信息不匹配', String(predicate), caught.message), String(predicate), caught.message);
          }
        } else if (typeof predicate === 'function') {
          if (!predicate(caught)) {
            throw AssertionError(failMessage(message || '错误不满足判定条件', 'predicate true', caught && caught.message), 'predicate true', caught && caught.message);
          }
        }
      }
      return caught;
    },
    /**
     * 期望 async 函数 reject；可传 { status, code, messageIncludes } 判定。
     */
    rejects: async function (fn, expect, message) {
      var threw = false;
      var caught = null;
      try {
        await fn();
      } catch (e) {
        threw = true;
        caught = e;
      }
      if (!threw) {
        throw AssertionError(failMessage(message || '期望请求失败但成功返回', expect ? JSON.stringify(expect) : 'reject', 'resolved'), expect, 'resolved');
      }
      if (expect) {
        if (expect.status !== undefined && caught.status !== expect.status) {
          var exp = 'HTTP ' + expect.status + ' / code ' + (expect.code || '*') + ' / 包含 ' + (expect.messageIncludes || '*');
          var act = 'HTTP ' + (caught.status === undefined ? '(无)' : caught.status) + ' / code ' + caught.code + ' / ' + (caught.message || '');
          throw AssertionError(failMessage(message || '错误状态不符合期望', exp, act), exp, act);
        }
        if (expect.code !== undefined && caught.code !== expect.code) {
          throw AssertionError(failMessage(message || '错误码不符合期望', expect.code, caught.code), expect.code, caught.code);
        }
        if (expect.messageIncludes !== undefined && String(caught.message || '').indexOf(expect.messageIncludes) === -1) {
          throw AssertionError(failMessage(message || '错误消息未包含期望文本', '包含 ' + expect.messageIncludes, caught.message), expect.messageIncludes, caught.message);
        }
      }
      return caught;
    }
  };

  /* ------------------------------------------------------------------ *
   * 注册表
   * ------------------------------------------------------------------ */

  var registry = [];
  var registryById = {};

  function register(def) {
    if (Array.isArray(def)) {
      def.forEach(register);
      return;
    }
    if (!def || !def.id) throw new Error('用例缺少 id');
    if (registryById[def.id]) throw new Error('用例编号重复：' + def.id);
    var normalized = {
      id: String(def.id),
      name: def.name || def.id,
      category: def.category || '功能',
      priority: def.priority || 'P1',
      mode: def.mode || 'unit',
      precondition: def.precondition || '',
      expected: def.expected || '',
      requires: Array.isArray(def.requires) ? def.requires : [],
      requiresWrite: def.requiresWrite === true,
      checklist: Array.isArray(def.checklist) ? def.checklist : [],
      notes: def.notes || '',
      run: typeof def.run === 'function' ? def.run : null
    };
    if (normalized.mode === 'manual' && normalized.checklist.length === 0) {
      normalized.checklist = ['按用例描述完成人工检查，结果符合预期'];
    }
    registry.push(normalized);
    registryById[normalized.id] = normalized;
  }

  function byNumericId(a, b) {
    var na = parseInt(String(a.id).replace(/[^0-9]/g, ''), 10) || 0;
    var nb = parseInt(String(b.id).replace(/[^0-9]/g, ''), 10) || 0;
    return na - nb;
  }

  function listTests() {
    return registry.slice().sort(byNumericId);
  }

  function getTest(id) {
    return registryById[id] || null;
  }

  /* ------------------------------------------------------------------ *
   * 筛选
   * ------------------------------------------------------------------ */

  /**
   * @param {Array} tests
   * @param {Object} filter { category, priority, mode, status, keyword, results }
   *   status: 'pass' | 'fail' | 'skip' | 'error' | 'pending'（尚未运行 / manual 未标记）
   */
  function filterTests(tests, filter) {
    var f = filter || {};
    return tests.filter(function (t) {
      if (f.category && f.category !== 'all' && t.category !== f.category) return false;
      if (f.priority && f.priority !== 'all' && t.priority !== f.priority) return false;
      if (f.mode && f.mode !== 'all' && t.mode !== f.mode) return false;
      if (f.keyword) {
        var kw = String(f.keyword).toLowerCase();
        var text = (t.id + ' ' + t.name + ' ' + (t.notes || '')).toLowerCase();
        if (text.indexOf(kw) === -1) return false;
      }
      if (f.status && f.status !== 'all') {
        var r = f.results && f.results[t.id];
        var st = r ? r.status : (t.mode === 'manual' ? 'manual' : 'pending');
        if (f.status === 'pending') {
          if (st !== 'pending') return false;
        } else if (f.status === 'manual') {
          if (st !== 'manual' && st !== 'manual_pass' && st !== 'manual_fail') return false;
        } else if (f.status === 'pass') {
          if (st !== 'pass' && st !== 'manual_pass') return false;
        } else if (f.status === 'fail') {
          if (st !== 'fail' && st !== 'manual_fail') return false;
        } else if (st !== f.status) {
          return false;
        }
      }
      return true;
    });
  }

  /* ------------------------------------------------------------------ *
   * 执行
   * ------------------------------------------------------------------ */

  function now() {
    if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function normalizeOutcome(out) {
    if (out === undefined || out === null) return { status: 'pass', note: '' };
    if (typeof out === 'string') return { status: 'pass', note: out };
    if (out.skip === true || out.status === 'skip') return { status: 'skip', note: out.reason || out.note || '' };
    if (out.status === 'fail') {
      return { status: 'fail', note: out.message || out.note || '', expected: out.expected, actual: out.actual };
    }
    return { status: 'pass', note: out.note || out.message || '' };
  }

  /**
   * 执行单个用例，永远返回结果对象，不抛出。
   */
  async function runOne(test, ctx) {
    var started = now();
    var result = {
      id: test.id,
      name: test.name,
      category: test.category,
      priority: test.priority,
      mode: test.mode,
      status: 'pass',
      durationMs: 0,
      message: '',
      expected: '',
      actual: '',
      at: new Date().toISOString()
    };

    if (test.mode === 'manual') {
      result.status = 'manual';
      result.message = '人工用例：请在页面“人工检查清单”中确认后标记结果。';
      result.durationMs = 0;
      return result;
    }
    if (!test.run) {
      result.status = 'error';
      result.message = '用例未实现 run 函数';
      return result;
    }

    try {
      var out = await test.run(ctx);
      var outcome = normalizeOutcome(out);
      result.status = outcome.status;
      result.message = outcome.note || '';
      if (outcome.expected !== undefined) result.expected = fmt(outcome.expected);
      if (outcome.actual !== undefined) result.actual = fmt(outcome.actual);
    } catch (e) {
      if (e && e.skip === true) {
        result.status = 'skip';
        result.message = e.message || '跳过';
      } else if (e && e.name === 'AssertionError') {
        result.status = 'fail';
        result.message = e.message || '断言失败';
        result.expected = fmt(e.expected);
        result.actual = fmt(e.actual);
      } else {
        result.status = 'error';
        var code = e && e.code ? '[' + e.code + '] ' : '';
        var status = e && e.status !== undefined && e.status !== null ? 'HTTP ' + e.status + ' ' : '';
        result.message = code + status + (e && e.message ? e.message : String(e));
        if (e && e.details) result.actual = String(e.details);
      }
    }
    result.durationMs = Math.round((now() - started) * 10) / 10;
    return result;
  }

  /**
   * 顺序执行用例列表；onResult(result, index, total) 在每个用例结束后回调。
   */
  async function runMany(tests, ctx, options) {
    options = options || {};
    var results = [];
    var total = tests.length;
    for (var i = 0; i < total; i++) {
      var test = tests[i];
      if (typeof options.shouldStop === 'function' && options.shouldStop()) break;
      var result = await runOne(test, ctx);
      results.push(result);
      if (typeof options.onResult === 'function') {
        try { options.onResult(result, i, total); } catch (e) { /* ignore */ }
      }
    }
    return results;
  }

  /* ------------------------------------------------------------------ *
   * 统计与报告
   * ------------------------------------------------------------------ */

  function statusLabel(status) {
    switch (status) {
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

  function summarize(results, allTests) {
    var summary = {
      total: allTests ? allTests.length : Object.keys(results).length,
      executed: 0,
      pass: 0,
      fail: 0,
      skip: 0,
      error: 0,
      manual: 0
    };
    var ids = allTests ? allTests.map(function (t) { return t.id; }) : Object.keys(results);
    ids.forEach(function (id) {
      var r = results[id];
      if (!r) {
        if (allTests) {
          var t = registryById[id];
          if (t && t.mode === 'manual') summary.manual += 1;
        }
        return;
      }
      if (r.status === 'pass' || r.status === 'manual_pass') summary.pass += 1;
      else if (r.status === 'fail' || r.status === 'manual_fail') summary.fail += 1;
      else if (r.status === 'skip') summary.skip += 1;
      else if (r.status === 'error') summary.error += 1;
      else if (r.status === 'manual') summary.manual += 1;
      if (r.mode !== 'manual') summary.executed += 1;
    });
    return summary;
  }

  function sanitizeConfig(config) {
    var c = config || {};
    var safe = {};
    Object.keys(c).forEach(function (k) {
      if (k === 'apiKey' || k === 'apiKeyRaw') safe[k] = c[k] ? '***（已隐藏）' : '';
      else if (typeof c[k] === 'object' && c[k] !== null) safe[k] = '[object]';
      else safe[k] = c[k];
    });
    return safe;
  }

  function buildJsonReport(config, results, meta) {
    var tests = listTests();
    var summary = summarize(results, tests);
    var rows = tests.map(function (t) {
      var r = results[t.id] || null;
      return {
        id: t.id,
        name: t.name,
        category: t.category,
        priority: t.priority,
        mode: t.mode,
        status: r ? r.status : (t.mode === 'manual' ? 'manual' : 'pending'),
        statusLabel: statusLabel(r ? r.status : (t.mode === 'manual' ? 'manual' : 'pending')),
        durationMs: r ? r.durationMs : null,
        message: r ? r.message : '',
        expected: r ? r.expected : '',
        actual: r ? r.actual : '',
        at: r ? r.at : null
      };
    });
    return {
      suite: 'smartq-browser-tests',
      version: '1.0',
      generatedAt: new Date().toISOString(),
      meta: meta || {},
      config: sanitizeConfig(config),
      summary: summary,
      results: rows
    };
  }

  function escapeMd(text) {
    return String(text === undefined || text === null ? '' : text)
      .replace(/\|/g, '\\|')
      .replace(/\n/g, ' ')
      .replace(/\r/g, ' ');
  }

  function buildMarkdownReport(config, results, meta) {
    var json = buildJsonReport(config, results, meta);
    var lines = [];
    lines.push('# SmartQ 浏览器测试套件 —— 执行报告');
    lines.push('');
    lines.push('- 生成时间：' + new Date().toLocaleString('zh-CN'));
    lines.push('- 基础地址：`' + (json.config.baseUrl || '（未配置）') + '`');
    lines.push('- 测试清单总数：' + json.summary.total);
    lines.push('- 通过：' + json.summary.pass + ' ｜ 失败：' + json.summary.fail + ' ｜ 跳过：' + json.summary.skip +
      ' ｜ 错误：' + json.summary.error + ' ｜ 待人工确认：' + json.summary.manual);
    lines.push('');
    lines.push('## 汇总');
    lines.push('');
    lines.push('| 指标 | 数值 |');
    lines.push('|---|---|');
    lines.push('| 用例总数 | ' + json.summary.total + ' |');
    lines.push('| 已执行（自动） | ' + json.summary.executed + ' |');
    lines.push('| 通过 | ' + json.summary.pass + ' |');
    lines.push('| 失败 | ' + json.summary.fail + ' |');
    lines.push('| 跳过 | ' + json.summary.skip + ' |');
    lines.push('| 错误 | ' + json.summary.error + ' |');
    lines.push('| 待人工确认 | ' + json.summary.manual + ' |');
    lines.push('');
    lines.push('## 明细');
    lines.push('');
    lines.push('| 编号 | 名称 | 类别 | 优先级 | 方式 | 状态 | 耗时(ms) | 说明 |');
    lines.push('|---|---|---|---|---|---|---|---|');
    json.results.forEach(function (r) {
      lines.push('| ' + [r.id, escapeMd(r.name), r.category, r.priority, r.mode, r.statusLabel,
        r.durationMs === null ? '-' : r.durationMs, escapeMd(r.message)].join(' | ') + ' |');
    });

    var problems = json.results.filter(function (r) {
      return r.status === 'fail' || r.status === 'error' || r.status === 'manual_fail';
    });
    if (problems.length) {
      lines.push('');
      lines.push('## 失败与错误明细');
      lines.push('');
      problems.forEach(function (r) {
        lines.push('### ' + r.id + ' ' + r.name);
        lines.push('');
        lines.push('- 状态：' + r.statusLabel);
        lines.push('- 说明：' + (r.message || '（无）'));
        if (r.expected) lines.push('- 期望：' + r.expected);
        if (r.actual) lines.push('- 实际：' + r.actual);
        lines.push('');
      });
    }
    return lines.join('\n');
  }

  return {
    // 错误类型
    AssertionError: AssertionError,
    SkipError: SkipError,

    // 断言与格式化
    assert: assert,
    fmt: fmt,

    // 注册表
    register: register,
    listTests: listTests,
    getTest: getTest,
    filterTests: filterTests,

    // 执行
    runOne: runOne,
    runMany: runMany,

    // 报告
    summarize: summarize,
    statusLabel: statusLabel,
    buildJsonReport: buildJsonReport,
    buildMarkdownReport: buildMarkdownReport,
    sanitizeConfig: sanitizeConfig
  };
});
