/*
 * e3trip landing — zero-dependency Node server
 *   - serves the static hook landing page
 *   - POST /api/apply  receives the application form, validates it,
 *     appends to submissions/submissions.jsonl, and optionally forwards
 *     to a Feishu (Lark) bot webhook for real-time lead alerts.
 *
 * Run:  node server.js            (defaults to port 3000)
 * Env:  PORT=8080                 override listen port
 *       FEISHU_WEBHOOK=https://...  optional custom-bot webhook for lead alerts
 *
 * GDPR note: submissions are stored locally as JSONL. Each record keeps the
 * visitor's consent flag and an ISO timestamp. Do not expose the /submissions
 * directory publicly; rotate/delete files on a fixed retention schedule.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const https = require('https');

const ROOT = __dirname;

// Load .env if present (zero-dependency, never overrides existing process.env).
// Keeps the Feishu webhook and any secrets OUT of the committed code/repo.
try {
  const envPath = path.join(ROOT, '.env');
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  }
} catch (e) { /* ignore missing or unreadable .env */ }

const PORT = parseInt(process.env.PORT || '3000', 10);
const FEISHU_WEBHOOK = process.env.FEISHU_WEBHOOK || '';
const SUB_DIR = path.join(ROOT, 'submissions');
const SUB_FILE = path.join(SUB_DIR, 'submissions.jsonl');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const PROGRAMS = new Set(['university', 'silkroad', 'internship', 'summer']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ensureStore() {
  if (!fs.existsSync(SUB_DIR)) fs.mkdirSync(SUB_DIR, { recursive: true });
}
ensureStore();

function appendSubmission(record) {
  const line = JSON.stringify(record) + '\n';
  fs.appendFile(SUB_FILE, line, (err) => {
    if (err) console.error('[apply] write error:', err.message);
    else console.log('[apply] saved lead:', record.email);
  });
}

function forwardToFeishu(record) {
  if (!FEISHU_WEBHOOK) return;
  const text =
    '[e3trip 新线索]\n' +
    `姓名: ${record.name}\n邮箱: ${record.email}\n大学: ${record.uni || '-'}\n` +
    `专业: ${record.major || '-'}\n项目: ${record.program}\n语言: ${record.lang}\n` +
    `留言: ${record.msg || '-'}\n时间: ${record.ts}`;
  const payload = JSON.stringify({ msg_type: 'text', content: { text } });
  const u = new URL(FEISHU_WEBHOOK);
  const req = (u.protocol === 'https:' ? https : http).request(
    {
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
    },
    (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => console.log('[feishu] forward result:', body.trim()));
    }
  );
  req.on('error', (e) => console.error('[feishu] forward failed:', e.message));
  req.write(payload);
  req.end();
}

function readBody(req, limit = 65536) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new Error('payload too large')); req.destroy(); return; }
      data += chunk;
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function handleApply(req, res) {
  readBody(req)
    .then((raw) => {
      let data;
      try { data = JSON.parse(raw || '{}'); }
      catch { return sendJson(res, 400, { ok: false, error: 'invalid_json' }); }

      const name = String(data.name || '').trim();
      const email = String(data.email || '').trim();
      const program = String(data.program || '');
      const consent = data.consent === true || data.consent === 'true' || data.consent === 'on';

      if (!name) return sendJson(res, 400, { ok: false, error: 'name_required' });
      if (!EMAIL_RE.test(email)) return sendJson(res, 400, { ok: false, error: 'email_invalid' });
      if (!PROGRAMS.has(program)) return sendJson(res, 400, { ok: false, error: 'program_invalid' });
      if (!consent) return sendJson(res, 400, { ok: false, error: 'consent_required' });

      const record = {
        ts: new Date().toISOString(),
        ip: req.socket.remoteAddress,
        lang: String(data.lang || 'de'),
        name,
        email,
        uni: String(data.uni || '').trim(),
        major: String(data.major || '').trim(),
        program,
        msg: String(data.msg || '').trim().slice(0, 2000),
        consent: true,
      };
      appendSubmission(record);
      forwardToFeishu(record);
      sendJson(res, 200, { ok: true });
    })
    .catch(() => sendJson(res, 400, { ok: false, error: 'bad_request' }));
}

function serveStatic(req, res) {
  let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (pathname === '/') pathname = '/index.html';
  // prevent path traversal
  const filePath = path.normalize(path.join(ROOT, pathname));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(filePath, (err, buf) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.split('?')[0] === '/api/apply') {
    handleApply(req, res);
  } else if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(req, res);
  } else {
    res.writeHead(405); res.end('Method not allowed');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`e3trip landing server listening on 0.0.0.0:${PORT}`);
  console.log(`(Render health check on "/"`);
  console.log(`Feishu lead alerts: ${FEISHU_WEBHOOK ? 'ENABLED' : 'disabled (set FEISHU_WEBHOOK to enable)'}`);
  console.log(`Submissions stored at: ${SUB_FILE}`);
});
