// checar.cjs — trava de qualidade antes do render. Varre o episódio e acusa (ERRO = tem que corrigir, AVISO = olhe):
//   safe zone (rosto do sujeito e toda caixa 2D), rosto tapado, câmera dentro de objeto, legenda em cima do rosto,
//   ritmo (plano longo/curto, gancho lento, cortes/min), silêncio sem evento, piscada rápida (fotossensibilidade),
//   rosto escuro, regra dos 180°, texto de placa pequeno demais.
// uso: node checar.cjs <pasta_ep> [--luz] [--quadros] [--planos planos.js] [--nao-falhar]
//   --luz      mede a luz renderizando a 10 q/s em modo rápido (piscadas e rosto escuro)
//   --quadros  salva os quadros com problema (com a safe zone por cima) em previas/checagem/
const path = require('path');
const fs = require('fs');
const { abrir, ffmpegRGBA, argv } = require('./_servidor.cjs');

const inter = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

(async () => {
  const op = argv(process.argv.slice(2));
  const ep = path.resolve(op._[0] || '.');
  const s = await abrir(ep, { planos: op.planos });
  const { info } = s; const planos = info.planos; const dur = info.duracao;
  const erros = [], avisos = [];
  const add = (lista, t, plano, msg) => { const k = `${plano}|${msg}`; const ja = lista.find((x) => x.k === k); if (ja) { ja.ate = t; ja.n++; } else lista.push({ k, de: t, ate: t, plano, msg, n: 1 }); };
  for (const a of info.avisos || []) avisos.push({ k: a, de: 0, ate: 0, plano: '-', msg: a, n: 1 });
  for (const tx of info.textos || []) if (tx.alerta) avisos.push({ k: tx.texto, de: 0, ate: 0, plano: '-', msg: `placa "${tx.texto}": ${tx.alerta}`, n: 1 });
  // amostragem geométrica (6 por segundo + início/fim de cada plano)
  const ts = new Set();
  for (let t = 0; t < dur; t += 1 / 6) ts.add(+t.toFixed(3));
  for (const p of planos) { ts.add(+(p.ini + 0.02).toFixed(3)); ts.add(+(p.fim - 0.04).toFixed(3)); }
  const lista = [...ts].filter((t) => t >= 0 && t < dur).sort((a, b) => a - b);
  const amostras = [];
  for (const t of lista) {
    const i = await s.page.evaluate((t) => window.info(t), t);
    amostras.push(i);
    if (i.camDentro) add(erros, t, i.plano, `câmera dentro de "${i.camDentro}"`);
    for (const a of i.cam.avisos || []) (/ROSTO TAPADO/.test(a) ? add(erros, t, i.plano, a) : null);
    for (const su of i.sujeitos) {
      if (su.sujeito && su.foraSafe.length) add(erros, t, i.plano, `rosto de ${su.nome} fora da safe zone: ${su.foraSafe.join(', ')}`);
      if (su.sujeito && su.tapado) add(avisos, t, i.plano, `rosto de ${su.nome} tapado por ${su.tapado}`);
    }
    for (const c of i.caixas) {
      if (c.fora.length) add(erros, t, i.plano, `${c.tipo} fora da safe zone: ${c.fora.join(', ')}`);
      if (c.tipo === 'legenda') for (const su of i.sujeitos.filter((x) => x.sujeito)) {
        const rosto = { x0: su.cx - su.r * 0.75, x1: su.cx + su.r * 0.75, y0: su.cy - su.r * 0.6, y1: su.cy + su.r * 0.75 };
        const a = inter(c, rosto) / Math.max(1, (c.x1 - c.x0) * (c.y1 - c.y0));
        if (a > 0.25) add(avisos, t, i.plano, `legenda em cima do rosto de ${su.nome} (${Math.round(a * 100)}%): suba o rosto (tela:[x,y]) ou reenquadre`);
      }
    }
  }
  // pescoço: estalo (a cabeça gira rápido demais em relação ao peito num único quadro) e cabeça presa no limite —
  // o erro que mais denuncia animação ruim (as referências quebram pescoço de personagem)
  const rapidos = new Set(await s.page.evaluate(() => window.M.planos.filter((p) => p.rapido).map((p) => p.id)));
  for (const t of lista) {
    const ps = await s.page.evaluate((t) => window.M.pescoco(t), t);
    for (const x of ps) {
      if (rapidos.has(x.plano)) continue;
      if (x.vel > 12) add(erros, t, x.plano, `pescoço de ${x.id} estalou: ${x.vel.toFixed(0)}°/quadro (a cabeça pula) — alongue a transição do olhar (dur 0.35+) ou troque o alvo`);
      else if (x.vel > 8) add(avisos, t, x.plano, `pescoço de ${x.id} rápido: ${x.vel.toFixed(0)}°/quadro — confira se a virada fica suave`);
      if (x.rel > 72) add(avisos, t, x.plano, `pescoço de ${x.id} no limite (${x.rel.toFixed(0)}° do peito): gire o tronco (pose) ou mude o alvo do olhar`);
    }
  }
  // ritmo
  const durs = planos.map((p) => p.fim - p.ini);
  const P = await s.page.evaluate(() => window.M.planos.map((p) => ({ id: p.id, longo: !!p.longo, rapido: !!p.rapido, cruza: !!p.cruza, temMov: !!(p.cam && (p.cam.mov || p.cam.chicote || p.cam.soco || p.cam.tremor || p.cam.foco || p.cam.mao || p.cam.para || p.cam.chaves || (p.cam.tipo === 'pov' && Array.isArray(p.cam.olha)))), acoes: Object.values(p.atores || {}).some((a) => a.acoes || a.exprs || a.trilha), fx: !!p.fx })));
  planos.forEach((p, k) => {
    const d = durs[k], m = P[k];
    if (d > 3.5 && !m.longo) add(avisos, p.ini, p.id, `plano de ${d.toFixed(1)} s: acima de 3,5 s só com evento interno (movimento, ação, troca de luz) — marque longo:true se for de propósito`);
    if (d > 3.5 && !m.temMov && !m.acoes && !m.fx) add(erros, p.ini, p.id, `plano de ${d.toFixed(1)} s PARADO (sem movimento de câmera, ação nem efeito): é o erro nº 1 das referências`);
    if (d < 0.35 && !m.rapido) add(avisos, p.ini, p.id, `plano de ${d.toFixed(2)} s: curto demais para ler (marque rapido:true se for flash de propósito)`);
  });
  if (planos.length && planos[0].fim > 2.6) add(avisos, 0, planos[0].id, `primeiro corte só em ${planos[0].fim.toFixed(1)} s: o gancho pede corte ou movimento forte antes de 2,5 s`);
  const cpm = (planos.length / dur) * 60, med = durs.reduce((a, b) => a + b, 0) / Math.max(1, durs.length);
  if (cpm < 22) add(avisos, 0, '-', `ritmo lento: ${cpm.toFixed(0)} cortes/min (alvo 26–40)`);
  // ÁPICE NO QUADRO 0 (regra 0): o 1º quadro já é pico — grito, bicho em quadro, impacto ou revelação.
  // meta.apice = { tipo: 'grito'|'bicho'|'impacto'|'revelacao', quem: 'id do bicho', via: 'espelho' (bicho só no reflexo), o: 'descrição' }
  const ap = await s.page.evaluate(() => {
    const M = window.M, a = (M.P.meta || {}).apice; if (!a) return { falta: true };
    const pl0 = M.planos[0], T = (x) => M.T(x, pl0), cam = pl0.cam || {}, ev = [];
    for (const sc of [].concat(cam.soco || [])) ev.push(T(sc.em));
    for (const tr of [].concat(cam.tremor || [])) ev.push(T(tr.em));
    for (const f of [].concat((pl0.fx || {}).flash || [])) ev.push(T(f.em));
    for (const so of [].concat(pl0.sons || [])) ev.push(T(so.em ?? '@0'));
    const f0 = M.tempo.falas[0] || null;
    M.montar(0.1); const naTela = [...M._ultimo.naTela];
    let raioPx = 0; if (a.quem && M.elenco[a.quem]) { const p = M.elenco[a.quem]; const b = M._projEsfera(p.ponto('cabeca'), p.raioCabeca()); raioPx = b ? b.r : 0; }
    return { a, ev: ev.sort((x, y) => x - y), f0: f0 && { ini: f0.ini, estilo: f0.estilo, quem: f0.quem }, naTela, raioPx };
  });
  if (ap.falta) add(avisos, 0, planos[0].id, 'sem meta.apice: o quadro 0 tem que parar o scroll (algo gigantesco já em movimento, o monstro, um impacto ou a regra acontecendo); declare meta.apice = { tipo, quem, o }');
  else {
    const { a } = ap, cedo = (x) => x !== undefined && x !== null && x <= 0.4;
    const temAlgo = (ap.f0 && cedo(ap.f0.ini)) || ap.ev.some(cedo);
    if (a.tipo === 'grito' && !(ap.f0 && cedo(ap.f0.ini) && ap.f0.estilo === 'grito')) add(erros, 0, planos[0].id, `ápice "grito": a 1ª fala tem que ser grito e começar até 0,4 s (começa em ${ap.f0 ? ap.f0.ini.toFixed(2) : '—'} s, estilo ${ap.f0 ? ap.f0.estilo : '—'}) — use vozes.py --inicio 0.05 e tag [gritando]`);
    if (a.tipo === 'bicho' && a.via !== 'espelho' && !(ap.naTela.includes(a.quem) && ap.raioPx >= 45)) add(erros, 0, planos[0].id, `ápice "bicho": ${a.quem || '(quem?)'} tem que estar em quadro e grande no quadro 0 (em quadro: ${ap.naTela.includes(a.quem) ? 'sim' : 'não'}, cabeça ${ap.raioPx.toFixed(0)} px de raio; mínimo 45)`);
    if (a.tipo === 'impacto' && !ap.ev.some(cedo)) add(erros, 0, planos[0].id, 'ápice "impacto": ponha soco/tremor/flash/som no plano 1 até 0,4 s');
    if (!temAlgo) add(erros, 0, planos[0].id, 'ápice: nada acontece até 0,4 s (nem fala, nem soco/tremor/flash/som) — o 1º quadro tem que bater');
  }
  // silêncio sem evento: buraco entre falas > 1,2 s sem corte dentro
  const falas = await s.page.evaluate(() => window.M.tempo.falas.map((f) => [f.ini, f.fim]));
  for (let k = 0; k < falas.length - 1; k++) {
    const a = falas[k][1], b = falas[k + 1][0];
    if (b - a > 1.2) { const corte = planos.some((p) => p.ini > a && p.ini < b); if (!corte) add(avisos, a, '-', `silêncio de ${(b - a).toFixed(1)} s sem corte: ponha um evento visual (corte, susto, luz, ação) — silêncio vazio derruba retenção`); }
  }
  // regra dos 180°: mesmo par em quadro em planos seguidos com a câmera trocando de lado
  const meio = await Promise.all(planos.map((p) => s.page.evaluate((t) => { const M = window.M; M.montar(t); const vis = [...M._ultimo.naTela]; const pos = {}; for (const id of vis) if (M.elenco[id]) pos[id] = M.elenco[id].ponto('cabeca').toArray(); return { vis: vis.filter((id) => pos[id]), pos, cam: M.camera.position.toArray() }; }, (p.ini + p.fim) / 2)));
  for (let k = 1; k < planos.length; k++) {
    const a = meio[k - 1], b = meio[k]; if (P[k].cruza) continue;
    const par = a.vis.filter((x) => b.vis.includes(x));
    if (par.length < 2) continue;
    const [u, v] = par; const ld = (m) => { const U = m.pos[u], V = m.pos[v], C = m.cam; return Math.sign((V[0] - U[0]) * (C[2] - U[2]) - (V[2] - U[2]) * (C[0] - U[0])); };
    if (ld(a) && ld(b) && ld(a) !== ld(b)) add(avisos, planos[k].ini, planos[k].id, `câmera cruzou o eixo entre ${u} e ${v} (regra dos 180°): quem olha pra direita passa a olhar pra esquerda — marque cruza:true se for de propósito`);
  }
  // luz: piscadas e rosto escuro
  if (op.luz) {
    const lumas = [];
    for (let t = 0; t < dur; t += 0.1) {
      await s.page.evaluate((t) => window.renderFrame(t, { rapido: true }), t);
      const i = amostras.reduce((m, x) => (Math.abs(x.t - t) < Math.abs(m.t - t) ? x : m), amostras[0]);
      const caixas = i.sujeitos.filter((x) => x.sujeito).map((x) => ({ x0: x.cx - x.r * 0.6, x1: x.cx + x.r * 0.6, y0: x.cy - x.r * 0.5, y1: x.cy + x.r * 0.6 }));
      const l = await s.page.evaluate((c) => window.lumas(c), caixas);
      lumas.push({ t, g: l.geral, rosto: l.caixas[0] ?? null, plano: i.plano });
      if (l.caixas[0] !== undefined && l.caixas[0] !== null && l.caixas[0] < 24) add(avisos, t, i.plano, `rosto do sujeito escuro (luma ${l.caixas[0].toFixed(0)}/255): aumente luzRosto.forca ou acenda uma prática`);
      if (l.geral < 10) add(avisos, t, i.plano, 'quadro quase preto: no TikTok parece vídeo travado — deixe algo aceso para ler');
    }
    // ápice: o quadro 0 nunca é escuro (quem passa o dedo precisa LER o pico)
    if (lumas.length && lumas[0].g < 22) add(erros, 0, lumas[0].plano, `quadro 0 escuro (luma ${lumas[0].g.toFixed(0)}/255): o ápice tem que ser legível no 1º quadro — acenda o bicho/rosto`);
    // piscadas: mais de 3 saltos fortes (>45) por segundo, sustentado > 1 s
    let janela = [];
    for (let k = 1; k < lumas.length; k++) {
      const d = Math.abs(lumas[k].g - lumas[k - 1].g);
      janela.push(d > 45 ? 1 : 0); if (janela.length > 10) janela.shift();
      if (janela.reduce((a, b) => a + b, 0) > 3) add(erros, lumas[k].t, lumas[k].plano, 'piscada rápida demais (>3 por segundo): risco de fotossensibilidade — troque por pulso suave (pulsa, até 2 Hz)');
    }
    fs.writeFileSync(path.join(ep, 'previas', 'lumas.json'), JSON.stringify(lumas));
  }
  // quadros dos problemas
  const todos = [...erros.map((x) => ({ ...x, tipo: 'ERRO' })), ...avisos.map((x) => ({ ...x, tipo: 'AVISO' }))];
  if (op.quadros && todos.length) {
    const dir = path.join(ep, 'previas', 'checagem'); fs.mkdirSync(dir, { recursive: true });
    let n = 0;
    for (const x of todos.slice(0, 40)) {
      if (x.plano === '-') continue;
      const t = (x.de + x.ate) / 2; const arq = path.join(dir, `${x.tipo}_${String(n++).padStart(2, '0')}_${t.toFixed(2)}s.jpg`);
      const ff = ffmpegRGBA(arq, { imagens: true, fps: 1 }); s.receber(async (b) => { await ff.escrever(b); });
      await s.page.evaluate((t) => window.renderFrame(t, { debug: true, rapido: true }), t);
      await s.page.evaluate((u) => window.enviarQuadro(u), `http://127.0.0.1:${s.porta}/quadro`); await ff.fim();
    }
  }
  await s.fechar();
  const rel = { duracao: dur, planos: planos.length, cortesPorMin: +cpm.toFixed(1), planoMedio: +med.toFixed(2), planoMaisLongo: +Math.max(...durs).toFixed(2), erros: erros.map(({ k, ...r }) => r), avisos: avisos.map(({ k, ...r }) => r) };
  fs.mkdirSync(path.join(ep, 'previas'), { recursive: true });
  fs.writeFileSync(path.join(ep, 'previas', 'checagem.json'), JSON.stringify(rel, null, 1));
  console.log(`\n== CHECAGEM: ${planos.length} planos, ${dur.toFixed(1)} s, ${cpm.toFixed(0)} cortes/min, plano médio ${med.toFixed(2)} s`);
  for (const x of erros) console.log(`ERRO  ${x.de.toFixed(2)}–${x.ate.toFixed(2)}s [${x.plano}] ${x.msg}`);
  for (const x of avisos) console.log(`AVISO ${x.de.toFixed(2)}–${x.ate.toFixed(2)}s [${x.plano}] ${x.msg}`);
  console.log(erros.length ? `\n${erros.length} erro(s): corrija antes do render.` : '\nsem erros.');
  process.exit(erros.length && !op['nao-falhar'] ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
