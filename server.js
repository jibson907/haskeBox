'use strict';

/**
 * Haske Movement Box – frontend server (no dependencies).
 *
 * Serves the public app (/) and the admin dashboard (/admin/), and forwards every /api/... and /health request to
 * the backend (BACKEND_URL). The browser therefore talks to ONE address: no CORS set-up, and the admin sign-in cookie
 * works as a normal same-site cookie.
 *
 *   npm start                 PORT=3000, BACKEND_URL=https://haske-backend.vercel.app (defaults: the deployed backend)
 *   BACKEND_URL=http://localhost:4000 npm start   use a backend running on this computer
 *   PORT=8080 BACKEND_URL=https://api.example.org npm start
 *
 * Settings come from environment variables or an optional frontend/.env file (KEY=value lines).
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const ROOT = __dirname;
// The deployed backend (Vercel). Override with BACKEND_URL, e.g. http://localhost:4000 for a local backend.
const DEFAULT_BACKEND_URL = 'https://haske-backend.vercel.app';
const PUBLIC_DIRS = ['css', 'js', 'images', 'admin'];
const PUBLIC_FILES = ['index.html', 'favicon.svg'];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};
const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'host']);

/** Read frontend/.env (simple KEY=value lines) without overriding real environment variables. */
function loadEnvFile(file = path.join(ROOT, '.env')) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
}

/** Map a URL path to a file inside the public folders only (never server.js, .env, package.json …). */
function resolveFile(urlPath) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  if (p === '/' || p === '') p = '/index.html';
  if (p === '/admin' || p === '/admin/') p = '/admin/index.html';
  const rel = path.normalize(p).replace(/^([/\\])+/, '');
  if (rel.includes('..')) return null;
  const top = rel.split(/[/\\]/)[0];
  if (!PUBLIC_FILES.includes(rel) && !PUBLIC_DIRS.includes(top)) return null;
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) return null;
  return file;
}

// When this server hosts the app it forwards /api itself: the app then uses the same address (apiBase '').
const LOCAL_CONFIG = "window.HASKE_CONFIG = { apiBase: '' }; // served by server.js, which forwards /api to BACKEND_URL\n";

function serveStatic(req, res) {
  if (req.url.split('?')[0] === '/js/config.js') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    return res.end(req.method === 'HEAD' ? undefined : LOCAL_CONFIG);
  }
  const file = resolveFile(req.url);
  if (!file) return notFound(res);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound(res);
    const ext = path.extname(file).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
    res.setHeader('Content-Length', st.size);
    // Pages and scripts are re-checked on every load so changes show at once; images may be cached for a day.
    res.setHeader('Cache-Control', /\.(png|jpe?g|webp|svg|ico)$/.test(ext) ? 'public, max-age=86400' : 'no-cache');
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

function notFound(res) {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Not found');
}

/** Forward /api/... and /health to the backend, keeping method, headers, cookies and body. */
function proxy(req, res, backend) {
  const target = new URL(req.url, backend);
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) if (!HOP_BY_HOP.has(k.toLowerCase())) headers[k] = v;
  const clientIp = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  headers['x-forwarded-for'] = req.headers['x-forwarded-for'] ? `${req.headers['x-forwarded-for']}, ${clientIp}` : clientIp;
  headers['x-forwarded-proto'] = req.socket.encrypted ? 'https' : 'http';
  headers['x-forwarded-host'] = req.headers.host || '';
  const lib = target.protocol === 'https:' ? https : http;
  const up = lib.request(target, { method: req.method, headers }, (upRes) => {
    const out = {};
    for (const [k, v] of Object.entries(upRes.headers)) if (!HOP_BY_HOP.has(k.toLowerCase())) out[k] = v;
    res.writeHead(upRes.statusCode || 502, out);
    upRes.pipe(res);
  });
  up.setTimeout(120000, () => up.destroy(new Error('backend timeout')));
  up.on('error', (err) => {
    if (res.headersSent) { res.destroy(); return; }
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'The Haske server is not reachable right now.', code: 'BACKEND_UNREACHABLE', detail: err.code || err.message }));
  });
  req.pipe(up);
}

function createServer({ backendUrl } = {}) {
  const backend = new URL(backendUrl || DEFAULT_BACKEND_URL);
  return http.createServer((req, res) => {
    securityHeaders(res);
    if (req.url.startsWith('/api/') || req.url === '/health' || req.url.startsWith('/health?')) return proxy(req, res, backend);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; return res.end(); }
    return serveStatic(req, res);
  });
}

if (require.main === module) {
  loadEnvFile();
  const port = parseInt(process.env.PORT, 10) || 3000;
  const backendUrl = process.env.BACKEND_URL || DEFAULT_BACKEND_URL;
  createServer({ backendUrl }).listen(port, () => {
    console.log(`[frontend] Haske Movement Box on http://localhost:${port}  (admin: /admin/, API -> ${backendUrl})`);
  });
}

module.exports = { createServer, resolveFile };
