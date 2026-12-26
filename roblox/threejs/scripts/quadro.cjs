// quadro.cjs — renderiza quadros soltos em JPG para conferir (com a safe zone por cima em --debug).
// uso: node quadro.cjs <pasta_ep> <t1,t2,...|passo:0.5|planos> [--debug] [--saida previas] [--rapido] [--amostras 4] [--planos planos.js] [--prefixo q]
//      [--capa "TÍTULO|DA CAPA" --parte 2]  (quadro de capa: sem legenda, título grande na área segura; | quebra a linha)
//   "planos" = um quadro no meio de cada plano (e no começo dos planos com chicote)
const path = require('path');
const fs = require('fs');
const { abrir, ffmpegRGBA, argv } = require('./_servidor.cjs');

(async () => {
  const op = argv(process.argv.slice(2));
  const ep = path.resolve(op._[0] || '.');
  const quais = String(op._[1] || 'planos');
  const saida = path.resolve(ep, op.saida || 'previas');
  fs.mkdirSync(saida, { recursive: true });
  const t0 = Date.now();
  const s = await abrir(ep, { planos: op.planos, verbose: !!op.verbose });
  const { info } = s;
  if (info.avisos && info.avisos.length) console.log('avisos:', info.avisos.join(' | '));
  let tempos = [];
  if (quais === 'planos') tempos = info.planos.map((p) => +(p.ini + (p.fim - p.ini) * 0.55).toFixed(3));
  else if (quais.startsWith('passo:')) { const d = parseFloat(quais.slice(6)); for (let t = 0; t < info.duracao; t += d) tempos.push(+t.toFixed(3)); }
  else tempos = quais.split(',').map(Number);
  const pref = op.prefixo || 'q';
  const lista = [];
  for (let i = 0; i < tempos.length; i++) {
    const t = tempos[i];
    const arq = path.join(saida, `${pref}_${String(i).padStart(3, '0')}_${t.toFixed(2)}s.jpg`);
    const ff = ffmpegRGBA(arq, { imagens: true, fps: 1 });
    s.receber(async (buf) => { await ff.escrever(buf); });
    const capa = op.limpo ? { limpa: true } : op.capa ? { texto: String(op.capa).split('|').join(String.fromCharCode(10)), parte: op.parte ? +op.parte : undefined, y: op['capa-y'] ? +op['capa-y'] : undefined, yParte: op['capa-parte-y'] ? +op['capa-parte-y'] : undefined } : undefined; // --capa-y / --capa-parte-y: tira o título/a tarja de cima do rosto
    const r = await s.page.evaluate(([t, o]) => window.renderFrame(t, o), [t, { debug: !!op.debug, rapido: !!op.rapido, amostras: op.amostras ? +op.amostras : undefined, capa }]);
    await s.page.evaluate((u) => window.enviarQuadro(u), `http://127.0.0.1:${s.porta}/quadro?i=${i}`);
    await ff.fim();
    lista.push({ t, arq, plano: r.plano, amostras: r.amostras });
    console.log(`${t.toFixed(2)}s  ${r.plano}  (${r.amostras} amostras)  → ${path.basename(arq)}`);
  }
  fs.writeFileSync(path.join(saida, `${pref}_lista.json`), JSON.stringify({ quadros: lista, planos: info.planos, gpu: s.gl }, null, 1));
  await s.fechar();
  console.log(`ok: ${lista.length} quadros em ${((Date.now() - t0) / 1000).toFixed(1)} s → ${saida}`);
})().catch((e) => { console.error(e); process.exit(1); });
