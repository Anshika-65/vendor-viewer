const http = require('http');
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const API_KEY = process.env.API_KEY || '';
fs.mkdirSync(DATA_DIR, { recursive: true });

const TOKEN_RE = /^[A-Za-z0-9]{16,64}$/;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function page(d) {
  const rows = (d.fields || []).map(f =>
    `<div class="r"><span>${esc(f.k)}</span><b>${esc(f.v)}</b></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vendor: ${esc(d.no)}</title>
<style>
body{margin:0;background:#f3f6fa;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#111827;padding:16px}
.h{background:#111827;color:#fff;border-radius:16px;padding:20px}
.h h1{margin:0 0 6px;font-size:22px;word-break:break-word}.h p{margin:0 0 12px;color:#cbd5e1}
.badge{display:inline-block;background:#0284c7;border-radius:999px;padding:8px 16px;font-weight:600}
.c{background:#fff;border-radius:16px;padding:18px;margin-top:16px}
.c h2{margin:0 0 8px;font-size:18px;border-bottom:1px solid #e5e7eb;padding-bottom:10px}
.r{display:flex;justify-content:space-between;gap:16px;padding:12px 0;border-bottom:1px dashed #e5e7eb}
.r span{color:#64748b;flex:0 0 45%}.r b{text-align:right;word-break:break-word}
.f{color:#64748b;font-size:12px;text-align:center;margin-top:16px}
</style></head><body>
<div class="h"><h1>Vendor: ${esc(d.no)}</h1><p>${esc(d.name)}</p><span class="badge">Verified QR Snapshot</span></div>
<div class="c"><h2>Vendor Details</h2>${rows}</div>
<div class="f">Snapshot: ${esc(d.ts)}</div>
</body></html>`;
}

function send(res, code, type, body) {
  res.writeHead(code, { 'Content-Type': type });
  res.end(body);
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.split('/').filter(Boolean);

  if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'vendor' && TOKEN_RE.test(parts[2] || '')) {
    if (!API_KEY) return send(res, 503, 'text/plain', 'API_KEY not configured');
    if (req.headers['x-api-key'] !== API_KEY) return send(res, 401, 'text/plain', 'Unauthorized');
    let body = '';
    req.on('data', c => {
      body += c;
      if (body.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      try {
        const d = JSON.parse(body);
        if (!Array.isArray(d.fields)) throw new Error('bad');
        fs.writeFileSync(path.join(DATA_DIR, parts[2] + '.json'), JSON.stringify(d));
        send(res, 200, 'text/plain', 'ok');
      } catch (e) {
        send(res, 400, 'text/plain', 'Invalid data');
      }
    });
    return;
  }

  if (req.method === 'GET' && parts[0] === 'v' && TOKEN_RE.test(parts[1] || '')) {
    const f = path.join(DATA_DIR, parts[1] + '.json');
    if (!fs.existsSync(f)) return send(res, 404, 'text/plain', 'Vendor not found. Regenerate the QR in Business Central.');
    return send(res, 200, 'text/html; charset=utf-8', page(JSON.parse(fs.readFileSync(f, 'utf8'))));
  }

  send(res, 200, 'text/plain', 'Vendor QR viewer is running.');
}).listen(process.env.PORT || 3000);