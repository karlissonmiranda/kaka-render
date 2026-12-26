// _servidor.cjs — servidor local (127.0.0.1) para o motor + Chrome sem tela (playwright-core, GPU) + recepção de quadros.
// Rotas: /motor/* (motor Three.js), /node_modules/*, /assets/* (rostos da skill), /ep/* (pasta do episódio), POST /quadro (RGBA cru de baixo pra cima)
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.css': 'text/css' };

function servidor(pastaEp) {
  const rotas = [['/motor/', path.join(RAIZ, 'motor')], ['/node_modules/', path.join(RAIZ, 'node_modules')], ['/assets/', path.resolve(RAIZ, '..', 'assets')], ['/ep/', path.resolve(pastaEp)]];
  let receptor = null;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && u.pathname === '/quadro') {
      const partes = []; req.on('data', (c) => partes.push(c));
      req.on('end', async () => {
        try { if (receptor) await receptor(Buffer.concat(partes), u.searchParams); res.writeHead(200); res.end('ok'); }
        catch (e) { res.writeHead(500); res.end(String(e && e.stack || e)); }
      });
      return;
    }
    for (const [pre, dir] of rotas) {
      if (!u.pathname.startsWith(pre)) continue;
      const f = path.resolve(dir, decodeURIComponent(u.pathname.slice(pre.length)));
      if (!f.startsWith(dir)) { res.writeHead(403); res.end(); return; }
      fs.readFile(f, (err, data) => {
        if (err) { res.writeHead(404); res.end('404 ' + u.pathname); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(data);
      });
      return;
    }
    res.writeHead(404); res.end();
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ srv, porta: srv.address().port, receber: (f) => { receptor = f; } })));
}

const ESC = +(process.env.ROBLOX_ESC || 1); // prévia: ROBLOX_ESC=0.35 (imagem menor, muito mais rápido); ROBLOX_CENAS=noite monta só essa cena
async function abrir(pastaEp, op = {}) {
  const { chromium } = require(path.join(RAIZ, 'node_modules', 'playwright-core'));
  const s = await servidor(pastaEp);
  const browser = await chromium.launch({
    headless: true, channel: 'chrome',
    args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', (process.platform === 'win32' ? '--use-angle=d3d11' : process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=swiftshader'), '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => { const t = m.text(); logs.push(t); if (m.type() === 'error' || op.verbose) console.log('[página]', t); });
  page.on('pageerror', (e) => { logs.push(String(e)); console.log('[página:erro]', e.message); });
  const qs = new URLSearchParams({ planos: op.planos || 'planos.js', esc: String(ESC), ...(process.env.ROBLOX_TAM ? { tam: process.env.ROBLOX_TAM } : {}), ...(process.env.ROBLOX_CENAS ? { cenas: process.env.ROBLOX_CENAS } : {}) });
  await page.goto(`http://127.0.0.1:${s.porta}/motor/index.html?${qs}`);
  await page.waitForFunction(() => window.__carregado === true, null, { timeout: 900000 });
  const info = await page.evaluate((o) => window.preparar(o), op.preparar || {});
  const gl = await page.evaluate(() => { const g = window.M.nucleo.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'desconhecido'; });
  if (op.verbose) console.log('GPU:', gl);
  if (/SwiftShader|llvmpipe|Software/i.test(gl)) console.log('AVISO: Chrome sem GPU (' + gl + '): o render vai ficar muito lento.');
  return { browser, page, info, porta: s.porta, srv: s.srv, receber: s.receber, logs, gl,
    async fechar() { await browser.close(); s.srv.close(); } };
}

// ffmpeg recebendo RGBA cru (de baixo pra cima → vflip)
function ffmpegRGBA(saida, op = {}) {
  const { spawn } = require('child_process');
  const fps = op.fps || 30;
  const args = ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', (process.env.ROBLOX_TAM || '1080x1920').split('x').map((v) => Math.round(+v * ESC / 2) * 2).join('x'), '-r', String(fps), '-i', '-', '-vf', 'vflip'];
  if (op.imagens) args.push('-q:v', '2', saida);
  else args.push('-c:v', 'libx264', '-preset', op.preset || 'slow', '-crf', String(op.crf ?? 16), '-tune', 'animation', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', saida);
  const p = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  const escrever = (buf) => new Promise((ok, erro) => { if (!p.stdin.write(buf)) p.stdin.once('drain', ok); else ok(); });
  const fim = () => new Promise((ok, erro) => { p.on('close', (c) => (c === 0 ? ok() : erro(new Error('ffmpeg saiu com ' + c)))); p.stdin.end(); });
  return { escrever, fim, proc: p };
}

function argv(lista) {
  const op = { _: [] };
  for (let i = 0; i < lista.length; i++) { const a = lista[i]; if (a.startsWith('--')) { const k = a.slice(2); const v = lista[i + 1] && !lista[i + 1].startsWith('--') ? lista[++i] : true; op[k] = v; } else op._.push(a); }
  return op;
}

module.exports = { servidor, abrir, ffmpegRGBA, argv, RAIZ };
