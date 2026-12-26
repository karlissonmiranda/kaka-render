// tela.js — camada 2D por cima da imagem: legendas (cor por personagem, etiqueta de quem fala fora de quadro,
// destaque de palavra, sussurro/rádio/grito), cartões (regra, dica, título, hora, contagem, escolha, parte, objetivo, nome),
// pálpebras do POV e o modo de depuração com a safe zone. Toda caixa é medida e guardada para a checagem.
import * as THREE from 'three';
import { clamp, easeDe, inv, lerp, fbm1 } from './util.js';

export const SAFE = { x0: 120, x1: 960, y0: 240, y1: 1260, colX: 780, colY: 840 };
export function dentroSafe(b) { // b = {x0,y0,x1,y1}
  const f = [];
  if (b.y0 < SAFE.y0) f.push('acima da safe zone (y<240)'); if (b.y1 > SAFE.y1) f.push('abaixo da safe zone (y>1260)');
  if (b.x0 < SAFE.x0) f.push('margem esquerda'); if (b.x1 > SAFE.x1) f.push('margem direita');
  if (b.x1 > SAFE.colX && b.y1 > SAFE.colY) f.push('em cima da coluna de ícones (x>780, y>840)');
  return f;
}
const FONTE = 'Montserrat';
const PALETA = ['#ffffff', '#ffd166', '#8fe3ff', '#ff7a7a', '#c9b6ff', '#a6f59a', '#ffb36b'];

export class Tela {
  constructor(W = 1080, H = 1920, op = {}) {
    this.W = W; this.H = H; this.op = op;
    this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H; this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.NoColorSpace; this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false;
    this.caixas = []; this._chave = '';
    this.leg = { tam: 66, base: 1168, maxLarg: 640, contorno: 12, ...(op.legenda || {}) };
  }
  corDe(quem, elenco) { const e = elenco && elenco[quem]; if (e && e.corLegenda) return e.corLegenda; const ks = Object.keys(elenco || {}); const i = Math.max(0, ks.indexOf(quem)); return PALETA[i % PALETA.length]; }

  // estado: { t, blocos:[bloco ativo], elenco, visiveis:Set, cartoes:[{tipo,...,ini,fim}], palpebra:0..1, debug, caixasSujeito }
  desenhar(e) {
    const chave = JSON.stringify([Math.round(e.t * 30), e.debug]);
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.W, this.H);
    this.caixas = [];
    if (e.palpebra > 0.001) this._palpebra(g, e.palpebra, e.palpebraForma);
    if (e.binoculo > 0.001) this._binoculo(g, e.binoculo);
    for (const c of e.cartoes || []) this._cartao(g, c, e.t, e);
    if (e.legendaLigada !== false) {
      // falas sobrepostas (o eco, duas vozes juntas): empilha — a que começou antes sobe uma linha; só a de cima leva etiqueta
      const bl = (e.blocos || []).slice().sort((x, y) => (x.fala && y.fala ? x.fala.ini - y.fala.ini : 0) || x.ini - y.ini);
      const passo = this.leg.tam * 1.22;
      bl.forEach((b, i) => this._legenda(g, b, e, bl.length > 1 ? -(bl.length - 1 - i) * passo : 0, bl.length > 1 && i > 0, bl.length > 1));
    }
    if (e.debug) this._debug(g, e);
    this.tex.needsUpdate = true;
    return chave;
  }

  _texto(g, txt, x, y, op) {
    g.font = `${op.estilo || ''} ${op.peso || 900} ${op.tam}px ${op.familia || FONTE}`.trim();
    g.textAlign = op.alinha || 'center'; g.textBaseline = 'alphabetic';
    if (op.contorno) { g.lineJoin = 'round'; g.miterLimit = 2; g.strokeStyle = op.corContorno || '#0b0716'; g.lineWidth = op.contorno; g.strokeText(txt, x, y); }
    g.fillStyle = op.cor || '#fff'; g.fillText(txt, x, y);
  }

  _legenda(g, b, e, dy = 0, semEtiqueta = false, empilhada = false) {
    const L = this.leg, t = e.t;
    const quem = b.quem, cor = this.corDe(quem, e.elenco);
    const cfgQ = (e.elenco && e.elenco[quem]) || {};
    // estiloFixo: a narração fica sempre no mesmo estilo (o sussurro da voz não encolhe a legenda dela)
    const estilo = (cfgQ.estiloFixo && cfgQ.estiloLegenda) || b.estilo || cfgQ.estiloLegenda || null;
    if (estilo === 'mensagem' || cfgQ.estiloLegenda === 'mensagem') return this._legendaMensagem(g, b, e, cfgQ);
    let tam = L.tam * (estilo === 'grito' ? 1.18 : estilo === 'sussurro' ? 0.9 : 1);
    const italico = estilo === 'sussurro' || estilo === 'pensamento' ? 'italic' : '';
    // mede e quebra em até 2 linhas; se uma linha (palavra longa, grito) não couber entre a margem e a coluna de ícones,
    // a fonte encolhe até caber — legenda nunca invade a coluna nem sai da safe zone
    const medir = (tm) => {
      g.font = `${italico} 900 ${tm}px ${FONTE}`.trim();
      const ws = b.palavras.map((w) => ({ ...w, larg: g.measureText(w.w).width })), esp = g.measureText(' ').width;
      const linhas = [[]], larg = [0];
      for (const w of ws) { const li = linhas.length - 1; const novo = larg[li] + (linhas[li].length ? esp : 0) + w.larg; if (novo > L.maxLarg && linhas[li].length && !empilhada) { linhas.push([w]); larg.push(w.larg); } else { linhas[li].push(w); larg[li] = novo; } }
      return { ws, esp, linhas, larg, maxL: Math.max(...larg) };
    };
    let m = medir(tam);
    const disp = (SAFE.colX - 12) - (SAFE.x0 + 10) - L.contorno;
    if (m.maxL > disp) { tam *= disp / m.maxL; m = medir(tam); }
    const { esp, linhas, larg } = m;
    if (linhas.length > 2) { const k = 2 / linhas.length; tam *= Math.max(0.7, k + 0.2); }
    const maxL = Math.max(...larg);
    // centro: 540 se couber sem invadir a coluna de ícones; senão desloca para a esquerda
    const meia = maxL / 2;
    let cx = 540; if (cx + meia > SAFE.colX - 12) cx = SAFE.colX - 12 - meia; if (cx - meia < SAFE.x0 + 10) cx = SAFE.x0 + 10 + meia;
    const altLinha = tam * 1.12;
    const base = L.base - (linhas.length - 1) * altLinha + dy;
    // entrada com pulinho
    const k = easeDe('volta')(clamp((t - b.ini) / 0.11));
    const alpha = clamp((t - b.ini) / 0.06) * (estilo === 'sussurro' ? 0.92 : 1);
    let sx = 0, sy = 0;
    if (estilo === 'grito') { sx = fbm1(t * 30, 3) * 6; sy = fbm1(t * 33, 4) * 6; }
    g.save(); g.globalAlpha = alpha;
    g.translate(cx + sx, base - tam * 0.35 + sy); g.scale(lerp(0.84, 1, k), lerp(0.84, 1, k)); g.translate(-(cx + sx), -(base - tam * 0.35 + sy));
    // rádio: caixa escura translúcida
    if (estilo === 'radio' || estilo === 'telefone') {
      g.fillStyle = 'rgba(8,10,20,0.62)'; const pad = 22; g.beginPath(); g.roundRect(cx - meia - pad, base - tam - pad * 0.6 - (linhas.length - 1) * altLinha, maxL + pad * 2, altLinha * linhas.length + pad * 0.9, 18); g.fill();
    }
    linhas.forEach((ln, i) => {
      const y = base + i * altLinha; let x = cx - larg[i] / 2;
      for (const w of ln) {
        const vis = t >= w.ini - 0.02;
        if (vis) {
          const pw = easeDe('volta')(clamp((t - w.ini) / 0.09));
          g.save(); g.translate(x + w.larg / 2, y - tam * 0.3); g.scale(lerp(0.75, 1, pw), lerp(0.75, 1, pw)); g.translate(-(x + w.larg / 2), -(y - tam * 0.3));
          this._texto(g, w.w, x + w.larg / 2, y, { tam, cor: w.destaque ? (e.corDestaque || '#ff3d4a') : cor, contorno: L.contorno, estilo: italico });
          g.restore();
        }
        x += w.larg + esp;
      }
    });
    g.restore();
    const caixa = { x0: cx - meia - L.contorno / 2, x1: cx + meia + L.contorno / 2, y0: base - tam * 0.92, y1: base + (linhas.length - 1) * altLinha + tam * 0.25, tipo: 'legenda', quem };
    // etiqueta de quem fala quando a pessoa não está em quadro (ou rádio/telefone)
    const fora = !(e.visiveis && e.visiveis.has(quem));
    const nome = (e.elenco && e.elenco[quem] && (e.elenco[quem].rotulo || e.elenco[quem].nome)) || quem;
    if (!semEtiqueta && ((fora && e.etiquetaFora !== false) || estilo === 'radio' || estilo === 'telefone') && cfgQ.etiqueta !== false) {
      const rot = (estilo === 'radio' ? 'RÁDIO · ' : estilo === 'telefone' ? 'TELEFONE · ' : '') + String(nome).toUpperCase();
      g.save(); g.globalAlpha = alpha; g.font = `800 27px ${FONTE}`; const lw = g.measureText(rot).width + 30;
      const ey = caixa.y0 - 22;
      g.fillStyle = 'rgba(10,8,18,0.78)'; g.beginPath(); g.roundRect(cx - lw / 2, ey - 30, lw, 40, 20); g.fill();
      g.fillStyle = cor; g.textAlign = 'center'; g.fillText(rot, cx, ey - 1);
      g.restore();
      caixa.y0 = ey - 30;
    }
    this.caixas.push(caixa);
  }

  // mensagem de texto lida por uma voz (estilo 'mensagem'): balão de notificação de celular — ícone, remetente, "agora" —
  // com as palavras entrando na hora em que são lidas. Fica na faixa da legenda, fora da coluna de ícones.
  _legendaMensagem(g, b, e, cfg) {
    const L = this.leg, t = e.t;
    const rem = String(cfg.rotulo || cfg.nome || b.quem).toUpperCase();
    const tam = Math.round(L.tam * 0.74), larg = 560, pad = 30, x0 = SAFE.x0 + 22, x1 = x0 + larg + pad * 2; // x1 ≈ 752 < 780
    g.save();
    g.font = `800 ${tam}px ${FONTE}`;
    const esp = g.measureText(' ').width;
    const ws = b.palavras.map((w) => ({ ...w, larg: g.measureText(w.w).width }));
    const linhas = [[]], lw = [0];
    for (const w of ws) { const i = linhas.length - 1; const novo = lw[i] + (linhas[i].length ? esp : 0) + w.larg; if (novo > larg && linhas[i].length) { linhas.push([w]); lw.push(w.larg); } else { linhas[i].push(w); lw[i] = novo; } }
    const altL = tam * 1.18, hCab = 46, h = pad * 0.8 + hCab + linhas.length * altL + pad * 0.55;
    const base = L.base + 34, y0 = base - h;
    const k = easeDe('volta')(clamp((t - b.ini) / 0.16)), a = clamp((t - b.ini) / 0.07);
    g.globalAlpha = a;
    g.translate(0, (1 - k) * 26);
    // sombra + balão
    g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 28; g.shadowOffsetY = 8;
    g.fillStyle = 'rgba(247,246,250,0.97)'; g.beginPath(); g.roundRect(x0, y0, x1 - x0, h, 30); g.fill();
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
    // cabeçalho: ícone vermelho com "?", remetente, "agora"
    const cy = y0 + pad * 0.8 + 16;
    g.fillStyle = '#e5323e'; g.beginPath(); g.arc(x0 + pad + 16, cy, 17, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = `900 24px ${FONTE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x0 + pad + 16, cy + 1);
    g.textAlign = 'left'; g.fillStyle = '#1a1622'; g.font = `800 25px ${FONTE}`; g.fillText(rem, x0 + pad + 44, cy + 1);
    g.textAlign = 'right'; g.fillStyle = '#8b8796'; g.font = `600 22px ${FONTE}`; g.fillText('agora', x1 - pad, cy + 1);
    // corpo: palavra por palavra
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    linhas.forEach((ln, i) => {
      const y = y0 + pad * 0.8 + hCab + (i + 0.82) * altL; let x = x0 + pad;
      for (const w of ln) {
        if (t >= w.ini - 0.02) {
          const pw = easeDe('out')(clamp((t - w.ini) / 0.12));
          g.globalAlpha = a * pw; g.font = `800 ${tam}px ${FONTE}`;
          g.fillStyle = w.destaque ? (e.corDestaque || '#e5323e') : '#15121c'; g.fillText(w.w, x, y + (1 - pw) * 6);
        }
        x += w.larg + esp;
      }
    });
    g.restore();
    this.caixas.push({ x0, x1, y0, y1: y0 + h, tipo: 'legenda', quem: b.quem });
  }

  _cartao(g, c, t, e) {
    if (t < c.ini || t > c.fim) return;
    const ent = easeDe('volta')(clamp((t - c.ini) / 0.16)), sai = 1 - clamp((t - (c.fim - 0.14)) / 0.14);
    const a = c.tipo === 'hud' && !c.fade ? 1 : Math.min(clamp((t - c.ini) / 0.08), sai);
    g.save(); g.globalAlpha = a;
    let caixa = null;
    if (c.tipo === 'regra') {
      const x = 150, y = c.y || 290, w = 780, h = 150;
      const sh = (t - c.ini) < 0.35 ? fbm1(t * 40, 9) * 7 * (1 - (t - c.ini) / 0.35) : 0;
      g.translate(540 + sh, y + h / 2); g.scale(lerp(0.85, 1, ent), lerp(0.85, 1, ent)); g.translate(-540, -(y + h / 2));
      g.fillStyle = 'rgba(12,8,16,0.86)'; g.beginPath(); g.roundRect(x, y, w, h, 22); g.fill();
      g.strokeStyle = '#ff3d4a'; g.lineWidth = 5; g.stroke();
      g.fillStyle = '#ff3d4a'; g.beginPath(); g.roundRect(x + 26, y - 24, 230, 50, 14); g.fill();
      this._texto(g, `REGRA ${c.num ?? ''}`.trim(), x + 141, y + 13, { tam: 34, peso: 900, cor: '#fff' });
      this._encaixa(g, c.texto, 540, y + 100, w - 70, 54, { cor: '#ffffff', contorno: 0 });
      caixa = { x0: x, x1: x + w, y0: y - 24, y1: y + h };
    } else if (c.tipo === 'dica') {
      const x = 150, y = c.y || 300, w = 560, h = 132;
      g.translate(x, y); g.scale(lerp(0.9, 1, ent), lerp(0.9, 1, ent)); g.translate(-x, -y);
      g.fillStyle = 'rgba(250,247,240,0.96)'; g.beginPath(); g.roundRect(x, y, w, h, 20); g.fill();
      g.fillStyle = '#1b1530'; g.beginPath(); g.arc(x + 40, y + 40, 20, 0, 7); g.fill();
      this._texto(g, (c.titulo || 'DICA').toUpperCase(), x + 72, y + 50, { tam: 26, peso: 900, cor: '#1b1530', alinha: 'left' });
      this._encaixa(g, c.texto || '', x + 24, y + 102, w - 48, 36, { cor: '#1b1530', alinha: 'left', destaque: c.destaque, corDestaque: '#d6283a' });
      caixa = { x0: x, x1: x + w, y0: y, y1: y + h };
    } else if (c.tipo === 'titulo') {
      const y = c.y || 300; const linhas = String(c.texto).split('\n');
      g.translate(540, y); g.scale(lerp(0.92, 1, ent), lerp(0.92, 1, ent)); g.translate(-540, -y);
      let yy = y + 60;
      for (const ln of linhas) { this._encaixa(g, ln, 540, yy, 800, c.tam || 64, { cor: '#ffffff', contorno: 12 }); yy += (c.tam || 64) * 1.15; }
      if (c.sub) { this._encaixa(g, c.sub, 540, yy + 10, 800, (c.tam || 64) * 1.05, { cor: c.corSub || '#ffd23f', contorno: 12 }); yy += (c.tam || 64) * 1.2; }
      caixa = { x0: 140, x1: 940, y0: y, y1: yy };
    } else if (c.tipo === 'hora') {
      const y = c.y || 420; const s = lerp(1.25, 1, ent);
      g.translate(540, y); g.scale(s, s); g.translate(-540, -y);
      g.shadowColor = c.cor || '#7dffb2'; g.shadowBlur = 40;
      this._texto(g, c.texto, 540, y + 60, { tam: c.tam || 170, peso: 900, cor: c.cor || '#9dffc6', contorno: 14, corContorno: '#03140b' });
      g.shadowBlur = 0;
      caixa = { x0: 260, x1: 820, y0: y - 80, y1: y + 100 };
    } else if (c.tipo === 'contagem') {
      const y = c.y || 400; const s = lerp(1.6, 1, easeDe('out')(clamp((t - c.ini) / 0.2)));
      g.translate(540, y); g.scale(s, s); g.translate(-540, -y);
      this._texto(g, String(c.texto ?? c.n), 540, y + 70, { tam: c.tam || 220, peso: 900, cor: c.cor || '#ffffff', contorno: 16 });
      caixa = { x0: 420, x1: 660, y0: y - 110, y1: y + 100 };
    } else if (c.tipo === 'escolha') {
      const y = c.y || 470;
      g.fillStyle = 'rgba(6,5,12,0.55)'; g.fillRect(0, 0, this.W, this.H);
      g.globalAlpha = a;
      this._encaixa(g, c.pergunta || 'O QUE VOCÊ FARIA?', 450, y + 60, 620, 70, { cor: '#fff', contorno: 12 });
      const bot = (txt, sub, yy, corB) => { g.fillStyle = corB; g.beginPath(); g.roundRect(150, yy, 600, 96, 22); g.fill(); this._encaixa(g, txt, 450, yy + 64, 540, 48, { cor: '#fff', contorno: 0 }); if (sub) this._encaixa(g, sub, 450, yy + 136, 600, 30, { cor: '#f2efe6', contorno: 6, peso: 700 }); };
      bot(c.a, c.subA, y + 120, '#26b35a'); this._encaixa(g, 'OU', 450, y + 330, 200, 40, { cor: '#ffd23f', contorno: 8 }); bot(c.b, c.subB, y + 370, '#d6283a');
      if (c.rodape) this._encaixa(g, c.rodape, 450, y + 600, 600, 38, { cor: '#fff', contorno: 8, peso: 800 });
      caixa = { x0: 150, x1: 750, y0: y, y1: y + 620 };
    } else if (c.tipo === 'parte') {
      g.fillStyle = '#ff3d4a'; g.beginPath(); g.roundRect(150, c.y || 270, 250, 70, 16); g.fill();
      this._texto(g, `PARTE ${c.n}`, 275, (c.y || 270) + 49, { tam: 40, peso: 900, cor: '#fff' });
      caixa = { x0: 150, x1: 400, y0: c.y || 270, y1: (c.y || 270) + 70 };
    } else if (c.tipo === 'objetivo') {
      const y = c.y || 280; g.fillStyle = 'rgba(10,8,18,0.7)'; g.beginPath(); g.roundRect(150, y, 520, 76, 16); g.fill();
      this._texto(g, 'OBJETIVO', 180, y + 30, { tam: 22, peso: 900, cor: '#ffd23f', alinha: 'left' });
      this._encaixa(g, c.texto, 180, y + 62, 470, 28, { cor: '#fff', alinha: 'left', contorno: 0, peso: 800 });
      caixa = { x0: 150, x1: 670, y0: y, y1: y + 76 };
    } else if (c.tipo === 'nome') {
      const x = c.x || 540, y = c.y || 900; g.font = `800 28px ${FONTE}`; const w = g.measureText(c.texto).width + 34;
      g.fillStyle = 'rgba(10,8,18,0.8)'; g.beginPath(); g.roundRect(x - w / 2, y - 30, w, 42, 21); g.fill();
      this._texto(g, c.texto, x, y + 1, { tam: 28, peso: 800, cor: c.cor || '#ffd166' });
      caixa = { x0: x - w / 2, x1: x + w / 2, y0: y - 30, y1: y + 12 };
    } else if (c.tipo === 'capa') { // capa do post: título grande na área segura + tarja PARTE N
      g.globalAlpha = 1;
      const grad = g.createLinearGradient(0, 240, 0, 900); grad.addColorStop(0, 'rgba(5,4,10,0.72)'); grad.addColorStop(1, 'rgba(5,4,10,0)'); g.fillStyle = grad; g.fillRect(0, 200, 1080, 760);
      // título no alto da área segura; tarja PARTE N embaixo (y≈1150, fora da coluna de ícones) — o rosto fica no meio, livre
      const linhas = String(c.texto || '').split('\n'); let yy = c.y || 360;
      for (const ln of linhas) { this._encaixa(g, ln, 540, yy, 820, c.tam || 112, { cor: '#ffffff', contorno: 18, corDestaque: '#ff3d4a' }); yy += (c.tam || 112) * 1.08; }
      if (c.parte) { const yp = c.yParte || 1150; g.fillStyle = '#ff3d4a'; g.beginPath(); g.roundRect(300, yp - 52, 300, 84, 18); g.fill(); this._texto(g, `PARTE ${c.parte}`, 450, yp + 6, { tam: 50, peso: 900, cor: '#fff' }); this.caixas.push({ x0: 300, x1: 600, y0: yp - 52, y1: yp + 32, tipo: 'capa_parte' }); }
      caixa = { x0: 130, x1: 950, y0: (c.y || 360) - 100, y1: yy };
    } else if (c.tipo === 'hud' && c.cronometro) { // cronômetro vermelho embaixo do relógio: { tipo:'hud', cronometro:true, de, ate, inicio: 480 (s), congela: <s absoluto> }
      const x = c.x || SAFE.x0 + 16, y = c.y || SAFE.y0 + 80;
      const tc = c.congela != null ? Math.min(t, c.congela) : t, el = Math.max(0, tc - c.ini);
      const rest = Math.max(0, Math.ceil((c.inicio ?? 480) - el - 1e-6)), txt = `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`;
      const parado = c.congela != null && t >= c.congela, fr = el - Math.floor(el);
      // ok: <s absoluto> — prazo cumprido: a pílula fica verde com um pulinho e para de piscar
      const kOk = c.ok != null ? clamp((t - c.ok) / 0.25) : 0;
      const pop = parado ? 1 + 0.16 * Math.sin(Math.PI * kOk) : 1 + 0.14 * (1 - easeDe('out')(clamp(fr / 0.2)));
      const entra = easeDe('volta')(clamp((t - c.ini) / 0.3));
      const pisca = kOk > 0 ? 1 : parado ? (Math.floor((t - c.congela) * 2.4) % 2 === 0 ? 1 : 0.32) : 1;
      g.font = `900 44px ${FONTE}`; const wt = g.measureText('0:00').width;
      const w = 74 + wt, h = 62;
      g.save(); g.translate(x, y + h / 2); g.scale(lerp(0.4, 1, entra), lerp(0.4, 1, entra)); g.translate(-x, -(y + h / 2));
      g.shadowColor = kOk > 0.5 ? 'rgba(34,184,102,0.6)' : 'rgba(229,50,62,0.6)'; g.shadowBlur = 24;
      g.fillStyle = kOk > 0 ? `rgb(${Math.round(lerp(229, 34, kOk))},${Math.round(lerp(50, 184, kOk))},${Math.round(lerp(62, 102, kOk))})` : '#e5323e'; g.beginPath(); g.roundRect(x, y, w, h, 16); g.fill(); g.shadowBlur = 0;
      // cronômetro (ícone)
      g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(x + 30, y + 34, 13, 0, Math.PI * 2); g.stroke(); g.fillRect(x + 26, y + 12, 8, 5);
      const ang = -Math.PI / 2 + (parado ? 0 : fr * Math.PI * 2); g.beginPath(); g.moveTo(x + 30, y + 34); g.lineTo(x + 30 + Math.cos(ang) * 9, y + 34 + Math.sin(ang) * 9); g.stroke();
      g.globalAlpha *= pisca;
      g.save(); g.translate(x + 54 + wt / 2, y + h / 2); g.scale(pop, pop); g.translate(-(x + 54 + wt / 2), -(y + h / 2));
      this._texto(g, txt, x + 54 + wt / 2, y + 47, { tam: 44, peso: 900, cor: '#ffffff' });
      g.restore(); g.restore();
      caixa = { x0: x, x1: x + w, y0: y, y1: y + h };
    } else if (c.tipo === 'hud') { // relógio do episódio no canto de cima da área segura: "SEXTA · 10:13" (a hora pula com um tique)
      const x = c.x || SAFE.x0 + 16, y = c.y || SAFE.y0 + 22, dia = String(c.dia || ''), hora = String(c.hora || c.texto || '');
      g.font = `800 25px ${FONTE}`; const wd = dia ? g.measureText(dia).width : 0;
      g.font = `900 27px ${FONTE}`; const wh = g.measureText(hora).width;
      const sep = dia ? 26 : 0, w = 30 + wd + sep + wh + (c.ponto ? 24 : 0), h = 46;
      g.fillStyle = 'rgba(8,8,14,0.5)'; g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill();
      let xx = x + 15;
      if (c.ponto) { const pis = 0.55 + 0.45 * Math.cos(t * Math.PI * 2 * 0.8); g.fillStyle = `rgba(229,50,62,${pis})`; g.beginPath(); g.arc(xx + 7, y + h / 2, 7, 0, Math.PI * 2); g.fill(); xx += 24; }
      if (dia) { this._texto(g, dia, xx, y + 32, { tam: 25, peso: 800, cor: '#f4f2ee', alinha: 'left' }); xx += wd; this._texto(g, '·', xx + sep / 2, y + 32, { tam: 25, peso: 800, cor: '#f4f2ee' }); xx += sep; }
      const pop = c.pop ? 1 + 0.18 * (1 - easeDe('out')(clamp((t - c.ini) / 0.22))) : 1;
      g.save(); g.translate(xx + wh / 2, y + 23); g.scale(pop, pop); g.translate(-(xx + wh / 2), -(y + 23));
      this._texto(g, hora, xx, y + 33, { tam: 27, peso: 900, cor: c.cor || '#ffd23f', alinha: 'left' });
      g.restore();
      caixa = { x0: x, x1: x + w, y0: y, y1: y + h };
    } else if (c.tipo === 'escolha_jogo') {
      // escolha estilo jogo — pergunta + dois cartões numerados lado a lado, o vídeo segue por trás.
      // { tipo:'escolha_jogo', de, ate, pergunta, a, b, rodape, y } — tudo dentro da safe zone (cartões em x 135–765, fora da coluna de ícones)
      const y = c.y || 640, tt = t - c.ini;
      const grad = g.createLinearGradient(0, y - 160, 0, y + 560); grad.addColorStop(0, 'rgba(4,4,10,0)'); grad.addColorStop(0.25, 'rgba(4,4,10,0.62)'); grad.addColorStop(0.8, 'rgba(4,4,10,0.62)'); grad.addColorStop(1, 'rgba(4,4,10,0)');
      g.fillStyle = grad; g.fillRect(0, y - 160, this.W, 720);
      const kq = easeDe('volta')(clamp(tt / 0.22));
      g.save(); g.translate(450, y); g.scale(lerp(0.7, 1, kq), lerp(0.7, 1, kq)); g.translate(-450, -y);
      this._encaixa(g, c.pergunta || 'O QUE VOCÊ FAZ?', 450, y + 20, 640, 66, { cor: '#ffffff', contorno: 12 });
      g.restore();
      const card = (i, txt, x, cor, numCor) => {
        const k = easeDe('volta')(clamp((tt - 0.12 - i * 0.14) / 0.24)); if (k <= 0) return;
        const pul = 1 + 0.025 * Math.sin((tt - i * 0.5) * Math.PI * 2 * 0.9);
        const w = 300, h = 172, cy = y + 80 + h / 2;
        g.save(); g.translate(x + w / 2, cy); g.scale(k * pul, k * pul); g.translate(-(x + w / 2), -cy);
        g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 24; g.fillStyle = 'rgba(14,12,20,0.92)'; g.beginPath(); g.roundRect(x, y + 80, w, h, 22); g.fill(); g.shadowBlur = 0;
        g.strokeStyle = cor; g.lineWidth = 6; g.stroke();
        g.fillStyle = numCor; g.beginPath(); g.arc(x + w / 2, y + 80, 30, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#0e0c14'; g.lineWidth = 5; g.stroke();
        this._texto(g, String(i + 1), x + w / 2, y + 80 + 15, { tam: 40, peso: 900, cor: '#0e0c14' });
        const ls = String(txt).split('\n'); const tam = ls.length > 1 ? 40 : 46;
        ls.forEach((ln, j) => this._encaixa(g, ln, x + w / 2, y + 80 + h / 2 + 22 + (j - (ls.length - 1) / 2) * tam * 1.08, w - 36, tam, { cor: cor, contorno: 0 }));
        g.restore();
      };
      card(0, c.a || 'OPÇÃO 1', 135, '#ffffff', '#ffffff');
      card(1, c.b || 'OPÇÃO 2', 465, '#ffd23f', '#ffd23f');
      if (c.rodape) { const kr = clamp((tt - 0.55) / 0.2); g.globalAlpha = a * kr; this._encaixa(g, c.rodape, 450, y + 330, 600, 36, { cor: '#f4f2ee', contorno: 8, peso: 800 }); g.globalAlpha = a; }
      caixa = { x0: 135, x1: 765, y0: y - 50, y1: y + 345 };
    } else if (c.tipo === 'rebobina') {
      // "◀◀ 2 MIN ANTES" — pílula com as setas de rebobinar desenhadas (sem depender de fonte com o símbolo) e faixas de VHS
      const x = c.x || SAFE.x0 + 16, y = c.y || SAFE.y0 + 22, txt = String(c.texto || '2 MIN ANTES');
      g.font = `900 34px ${FONTE}`; const wt = g.measureText(txt).width; const w = 92 + wt, h = 60;
      const pop = 1 + 0.2 * (1 - easeDe('out')(clamp((t - c.ini) / 0.25)));
      g.save(); g.translate(x, y + h / 2); g.scale(pop, pop); g.translate(-x, -(y + h / 2));
      g.fillStyle = 'rgba(8,8,14,0.72)'; g.beginPath(); g.roundRect(x, y, w, h, 16); g.fill();
      const pis = Math.floor(t * 3) % 2 === 0 ? 1 : 0.55; g.fillStyle = `rgba(255,255,255,${pis})`;
      for (const dx of [0, 22]) { g.beginPath(); g.moveTo(x + 18 + dx, y + h / 2); g.lineTo(x + 40 + dx, y + 14); g.lineTo(x + 40 + dx, y + h - 14); g.closePath(); g.fill(); }
      this._texto(g, txt, x + 76, y + 42, { tam: 34, peso: 900, cor: '#ffffff', alinha: 'left' });
      g.restore();
      caixa = { x0: x, x1: x + w, y0: y, y1: y + h };
    } else if (c.tipo === 'vhs') {
      // tela de videocassete rebobinando (junto com fx.vhs no plano) — "◀◀ REW" piscando no canto, o texto grande com o croma
      // separado e tremendo, e o contador da fita voltando. { tipo:'vhs', de, ate, texto: '2 MIN ANTES', y, contadorDe, contadorAte (s) }
      const dur = Math.max(0.2, c.fim - c.ini), k = clamp((t - c.ini) / dur), fr = Math.floor(t * 30);
      const rnd = (n) => { const s = Math.sin((fr + n * 17.13) * 12.9898) * 43758.5453; return s - Math.floor(s); };
      const MONO = 'Consolas, "Lucida Console", "Courier New", monospace';
      const osd = (txt, x, y, tam, alinha = 'left') => {
        g.font = `700 ${tam}px ${MONO}`; g.textAlign = alinha; g.textBaseline = 'alphabetic';
        g.lineWidth = tam * 0.16; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineJoin = 'round'; g.strokeText(txt, x, y);
        g.fillStyle = 'rgba(255,50,90,0.8)'; g.fillText(txt, x - tam * 0.045, y);
        g.fillStyle = 'rgba(60,225,255,0.8)'; g.fillText(txt, x + tam * 0.045, y);
        g.fillStyle = '#f6f6f2'; g.fillText(txt, x, y);
        return g.measureText(txt).width;
      };
      const x0 = SAFE.x0 + 34, y0 = SAFE.y0 + 92;
      if (Math.floor(t * 5) % 2 === 0) { // ◀◀ desenhado (a fonte nem sempre tem o símbolo)
        g.fillStyle = '#f6f6f2'; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 6;
        for (const dx of [0, 34]) { g.beginPath(); g.moveTo(x0 + dx, y0 - 22); g.lineTo(x0 + 34 + dx, y0 - 46); g.lineTo(x0 + 34 + dx, y0 + 2); g.closePath(); g.stroke(); g.fill(); }
      }
      osd('REW', x0 + 86, y0, 60);
      const jx = (rnd(1) - 0.5) * 14 + (rnd(2) > 0.85 ? (rnd(3) - 0.5) * 40 : 0), yc = c.y || 760;
      const wc = osd(String(c.texto || '2 MIN ANTES'), 540 + jx, yc, c.tam || 96, 'center');
      // contador em segundos ou "h:mm:ss" (texto virava NaN na tela); fica embaixo do REW — no rodapé batia na faixa da legenda
      const seg = (v, d) => (typeof v === 'string' ? v.split(':').reduce((a, x) => a * 60 + (Number(x) || 0), 0) : Number.isFinite(v) ? v : d);
      const de = seg(c.contadorDe, 2878), ate = seg(c.contadorAte, 2758), s = Math.max(0, Math.round(de + (ate - de) * k));
      const p2 = (n) => String(n).padStart(2, '0');
      osd(`SP  ${Math.floor(s / 3600)}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`, x0, y0 + 74, 50);
      g.textAlign = 'left';
      this.caixas.push({ x0: x0, x1: x0 + 260, y0: y0 - 50, y1: y0 + 8, tipo: 'vhs' }, { x0: x0, x1: x0 + 420, y0: y0 + 30, y1: y0 + 86, tipo: 'vhs' });
      caixa = { x0: 540 - wc / 2 - 20, x1: 540 + wc / 2 + 20, y0: yc - (c.tam || 96) * 0.8, y1: yc + 16 };
    } else if (c.tipo === 'texto') {
      this._encaixa(g, c.texto, c.x || 540, c.y || 400, c.larg || 760, c.tam || 56, { cor: c.cor || '#fff', contorno: c.contorno ?? 10, peso: c.peso || 900 });
      caixa = { x0: (c.x || 540) - (c.larg || 760) / 2, x1: (c.x || 540) + (c.larg || 760) / 2, y0: (c.y || 400) - (c.tam || 56), y1: (c.y || 400) + 12 };
    }
    g.restore();
    if (caixa) { caixa.tipo = c.tipo; this.caixas.push(caixa); }
  }

  // escreve encaixando na largura (reduz a fonte se precisar); *palavra* em destaque
  _encaixa(g, txt, x, y, larg, tam, op = {}) {
    const peso = op.peso || 900;
    const limpo = String(txt).replace(/\*/g, '');
    g.font = `${peso} ${tam}px ${FONTE}`; let w = g.measureText(limpo).width;
    if (w > larg) { tam *= larg / w; g.font = `${peso} ${tam}px ${FONTE}`; w = g.measureText(limpo).width; }
    const partes = String(txt).split(/(\*[^*]+\*)/).filter(Boolean);
    let xx = op.alinha === 'left' ? x : x - w / 2;
    for (const p of partes) {
      const dest = p.startsWith('*'); const s = dest ? p.slice(1, -1) : p; const pw = g.measureText(s).width;
      this._texto(g, s, xx, y, { tam, peso, cor: dest ? (op.corDestaque || '#ff3d4a') : op.cor, contorno: op.contorno, alinha: 'left' });
      xx += pw;
    }
  }

  // binóculo: o preto em volta de DOIS círculos (o desenho clássico), borda macia; k < 1 = abaixando (desce e abre)
  _binoculo(g, k) {
    const W = this.W, H = this.H, a = clamp(k);
    if (!this._cBino) { this._cBino = document.createElement('canvas'); this._cBino.width = W; this._cBino.height = H; }
    const c = this._cBino, b = c.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, W, H);
    const dy = (1 - a) * H * 1.05, R = 572 + (1 - a) * 200, cy = 748 + dy, dx = 268;
    b.fillStyle = '#020306'; b.fillRect(0, Math.max(0, dy - 40), W, H); // a máscara inteira desce junto (o que fica em cima dela já é a vista livre)
    b.globalCompositeOperation = 'destination-out';
    for (const cx of [540 - dx, 540 + dx]) { const gr = b.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.02); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = gr; b.beginPath(); b.arc(cx, cy, R * 1.02, 0, Math.PI * 2); b.fill(); }
    b.globalCompositeOperation = 'source-over';
    g.save(); g.globalAlpha = Math.min(1, a * 3); g.drawImage(c, 0, 0); g.restore();
  }

  _palpebra(g, k, forma) {
    const W = this.W, H = this.H, a = clamp(k);
    const curva = 260;
    const yTop = lerp(-curva, H / 2 + 10, a), yBot = lerp(H + curva, H / 2 - 10, a);
    g.save(); g.filter = `blur(${lerp(28, 10, a)}px)`; g.fillStyle = '#020104';
    g.beginPath(); g.moveTo(-50, -50); g.lineTo(W + 50, -50); g.lineTo(W + 50, yTop); g.quadraticCurveTo(W / 2, yTop + curva * (1 - a * 0.6), -50, yTop); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-50, H + 50); g.lineTo(W + 50, H + 50); g.lineTo(W + 50, yBot); g.quadraticCurveTo(W / 2, yBot - curva * (1 - a * 0.6), -50, yBot); g.closePath(); g.fill();
    g.restore();
  }

  _debug(g, e) {
    g.save();
    g.fillStyle = 'rgba(239,68,68,0.28)';
    g.fillRect(0, 0, 1080, 240); g.fillRect(0, 1260, 1080, 660); g.fillRect(0, 240, 120, 1020); g.fillRect(960, 240, 120, 1020); g.fillRect(780, 840, 180, 420);
    g.strokeStyle = '#22c55e'; g.lineWidth = 5; g.setLineDash([26, 16]);
    g.beginPath(); g.moveTo(120, 240); g.lineTo(960, 240); g.lineTo(960, 840); g.lineTo(780, 840); g.lineTo(780, 1260); g.lineTo(120, 1260); g.closePath(); g.stroke();
    g.setLineDash([]);
    for (const b of e.caixasSujeito || []) { g.strokeStyle = b.ok ? '#38bdf8' : '#ff2d55'; g.lineWidth = 4; g.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); g.fillStyle = '#fff'; g.font = '700 26px Montserrat'; g.fillText(b.nome, b.x0 + 6, b.y0 - 8); }
    for (const b of this.caixas) { g.strokeStyle = '#facc15'; g.lineWidth = 3; g.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); }
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 1840, 1080, 80); g.fillStyle = '#fff'; g.font = '700 34px Montserrat'; g.textAlign = 'left';
    g.fillText(`${(e.t || 0).toFixed(2)}s  ${e.plano || ''}`, 24, 1892);
    g.restore();
  }
}
