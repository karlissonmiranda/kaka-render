// render.cjs — render do vídeo inteiro (sem som) quadro a quadro → FFmpeg (H.264, CRF 16, tune animation).
// uso: node render.cjs <pasta_ep> [--saida render/video.mp4] [--de 0] [--ate fim] [--paralelo 2] [--rapido] [--amostras 4] [--crf 16] [--planos planos.js]
//   --paralelo N  divide em N trechos, cada um num Chrome, e emenda no fim (uma GPU dedicada aguenta 2 bem)
//   --rapido      1 amostra por quadro (prévia de ritmo; sem antisserrilhado nem motion blur)
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const { abrir, ffmpegRGBA, argv } = require('./_servidor.cjs');

async function trecho(ep, op, i0, i1, saida, rotulo) {
  const s = await abrir(ep, { planos: op.planos });
  const fps = s.info.fps;
  const ff = ffmpegRGBA(saida, { fps, crf: op.crf ? +op.crf : 16, preset: op.rapido ? 'veryfast' : 'slow' });
  s.receber(async (buf) => { await ff.escrever(buf); });
  // aquecimento: o 1º renderFrame de um Chrome novo sai preto (shaders compilando) — renderiza e descarta
  for (let k = 0; k < 2; k++) { await s.page.evaluate(([t, o]) => window.renderFrame(t, o), [i0 / fps, { rapido: !!op.rapido, amostras: op.amostras ? +op.amostras : undefined }]); await s.page.evaluate((u) => window.lumas(), null); await new Promise((r) => setTimeout(r, 300)); }
  const t0 = Date.now(); let amostras = 0;
  for (let i = i0; i < i1; i++) {
    const t = i / fps;
    const r = await s.page.evaluate(([t, o]) => window.renderFrame(t, o), [t, { rapido: !!op.rapido, amostras: op.amostras ? +op.amostras : undefined }]);
    amostras += r.amostras;
    await s.page.evaluate((u) => window.enviarQuadro(u), `http://127.0.0.1:${s.porta}/quadro`);
    const feitos = i - i0 + 1;
    if (feitos % 30 === 0 || i === i1 - 1) {
      const dt = (Date.now() - t0) / 1000, v = feitos / dt, falta = (i1 - i - 1) / v;
      console.log(`${rotulo} ${feitos}/${i1 - i0} quadros  ${v.toFixed(1)} q/s  média ${(amostras / feitos).toFixed(1)} amostras  faltam ${falta.toFixed(0)} s`);
    }
  }
  await ff.fim(); await s.fechar();
  return { saida, quadros: i1 - i0, seg: (Date.now() - t0) / 1000 };
}

(async () => {
  const op = argv(process.argv.slice(2));
  const ep = path.resolve(op._[0] || '.');
  const saida = path.resolve(ep, op.saida || path.join('render', 'video.mp4'));
  fs.mkdirSync(path.dirname(saida), { recursive: true });
  // descobre duração e fps
  const s = await abrir(ep, { planos: op.planos });
  const { duracao, fps, avisos, textos } = s.info; await s.fechar();
  if (avisos && avisos.length) console.log('avisos do plano:', avisos.join(' | '));
  for (const tx of textos || []) if (tx.alerta) console.log(`texto "${tx.texto}": ${tx.alerta}`);
  const i0 = Math.round((op.de ? +op.de : 0) * fps), i1 = Math.round((op.ate ? +op.ate : duracao) * fps);
  const N = Math.max(1, Math.min(4, +(op.paralelo || 1)));
  const t0 = Date.now();
  console.log(`render: ${i1 - i0} quadros (${((i1 - i0) / fps).toFixed(2)} s @ ${fps} fps) em ${N} trecho(s) → ${saida}`);
  if (N === 1) await trecho(ep, op, i0, i1, saida, '[1]');
  else {
    const tam = Math.ceil((i1 - i0) / N), partes = [];
    for (let k = 0; k < N; k++) { const a = i0 + k * tam, b = Math.min(i1, a + tam); if (a < b) partes.push({ a, b, arq: saida.replace(/\.mp4$/, `_parte${k + 1}.mp4`) }); }
    await Promise.all(partes.map((p, k) => trecho(ep, op, p.a, p.b, p.arq, `[${k + 1}]`)));
    const lista = saida.replace(/\.mp4$/, '_lista.txt');
    fs.writeFileSync(lista, partes.map((p) => `file '${p.arq.replace(/\\/g, '/')}'`).join('\n'));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', saida], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('falha ao emendar os trechos');
    for (const p of partes) fs.unlinkSync(p.arq); fs.unlinkSync(lista);
  }
  console.log(`ok: ${saida}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
})().catch((e) => { console.error(e); process.exit(1); });
