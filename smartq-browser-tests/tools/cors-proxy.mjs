#!/usr/bin/env node
/**
 * tools/cors-proxy.mjs —— 零依赖 Node 静态服务器 + 反向代理
 *
 * 作用：
 *   1) 托管 smartq-browser-tests 目录下的静态文件（index.html / js/*）；
 *   2) 提供 /__proxy?url=<encoded target url> 反向代理：浏览器把 SMARTQ_BASE_URL 设为
 *      http://127.0.0.1:8787/__proxy?url=<smartq-base-url> 后，跨域请求由 Node 代为转发，
 *      避免浏览器 CORS 限制（浏览器直连 SmartQ 需要 SmartQ 服务端返回 CORS 头）。
 *
 * 用法：
 *   node tools/cors-proxy.mjs                 # 默认 127.0.0.1:8787
 *   node tools/cors-proxy.mjs --port 9000
 *   SMARTQ_TARGET=https://your-smartq-host/api/v1 node tools/cors-proxy.mjs
 *
 * 安全说明：只用于本地测试，默认仅监听 127.0.0.1；不要把 API Key 写进脚本。
 * 代理只转发请求头 X-API-Key / X-Request-ID / Content-Type，不记录任何凭据。
 */
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const out = { port: 8787, host: '127.0.0.1' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--port' && argv[i + 1]) { out.port = Number(argv[++i]); }
    else if (a === '--host' && argv[i + 1]) { out.host = argv[++i]; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'X-API-Key, X-Request-ID, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
  });
  res.end(body);
}

function proxyRequest(req, res, targetUrl) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'X-API-Key, X-Request-ID, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
    });
    res.end();
    return;
  }

  let target;
  try {
    target = new URL(targetUrl);
  } catch (e) {
    sendJson(res, 400, { success: false, error: { code: 'BAD_PROXY_URL', message: '无效的 url 参数：' + targetUrl } });
    return;
  }

  const lib = target.protocol === 'https:' ? https : http;
  const headers = {};
  ['x-api-key', 'x-request-id', 'content-type', 'content-length', 'accept'].forEach((h) => {
    if (req.headers[h]) headers[h] = req.headers[h];
  });

  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    if (body.length && !headers['content-length']) headers['content-length'] = String(body.length);

    const proxyReq = lib.request({
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      path: target.pathname + target.search,
      method: req.method,
      headers,
      timeout: 120000
    }, (proxyRes) => {
      const respChunks = [];
      proxyRes.on('data', (c) => respChunks.push(c));
      proxyRes.on('end', () => {
        const buf = Buffer.concat(respChunks);
        res.writeHead(proxyRes.statusCode || 502, {
          'Content-Type': proxyRes.headers['content-type'] || 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'X-API-Key, X-Request-ID, Content-Type',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
        });
        res.end(buf);
      });
    });

    proxyReq.on('timeout', () => {
      proxyReq.destroy(new Error('proxy timeout'));
    });
    proxyReq.on('error', (err) => {
      sendJson(res, 502, { success: false, error: { code: 'PROXY_UPSTREAM_ERROR', message: '代理上游请求失败：' + err.message } });
    });
    if (body.length) proxyReq.write(body);
    proxyReq.end();
  });
}

const server = http.createServer((req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);

  if (parsed.pathname === '/__proxy') {
    const targetUrl = parsed.searchParams.get('url');
    if (!targetUrl) {
      sendJson(res, 400, { success: false, error: { code: 'MISSING_URL', message: '缺少 url 参数，例如 /__proxy?url=https%3A%2F%2F...' } });
      return;
    }
    proxyRequest(req, res, targetUrl);
    return;
  }

  // 静态文件
  let rel = decodeURIComponent(parsed.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.join(ROOT, rel);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('未找到：' + rel);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(args.port, args.host, () => {
  console.log('SmartQ 浏览器测试套件静态服务器已启动：');
  console.log('  http://' + args.host + ':' + args.port + '/index.html');
  console.log('');
  console.log('若浏览器直连 SmartQ 被 CORS 拦截，可在页面配置区把 SMARTQ_BASE_URL 改为：');
  console.log('  http://' + args.host + ':' + args.port + '/__proxy?url=' + encodeURIComponent(process.env.SMARTQ_TARGET || 'https://your-smartq-host/api/v1'));
  console.log('（代理会原样转发 X-API-Key / X-Request-ID / Content-Type 并添加 CORS 头）');
});
