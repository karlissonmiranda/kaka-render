// rostos.js — rosto 2D desenhado em canvas sobre a cabeça 3D (decalque com projeção frontal).
// Expressões por parâmetros, mistura suave, piscar, olhar, visemas (sincronia labial) e modos de monstro.
import * as THREE from 'three';
import { clamp, lerp, sorteio, hashStr } from './util.js';
import { FORMAS } from './tempo.js';

export const EXPRESSOES = {
  neutro:      { abre: 0.86, aperta: 0.05, pupila: 1.0, sobAlt: 0, sobInt: 0, sobExt: 0, bAbre: 0, bLarg: 0.55, bRed: 0, bSorri: 0.05 },
  atento:      { abre: 0.98, aperta: 0, pupila: 0.95, sobAlt: 0.04, sobInt: 0.05, sobExt: 0, bAbre: 0, bLarg: 0.5, bSorri: 0 },
  medo:        { abre: 1.04, aperta: 0, pupila: 0.72, sobAlt: 0.07, sobInt: 0.16, sobExt: -0.06, bAbre: 0.12, bLarg: 0.42, bRed: 0.3, bSorri: -0.25, olheira: 0.15 },
  terror:      { abre: 1.16, aperta: 0, pupila: 0.48, sobAlt: 0.11, sobInt: 0.22, sobExt: -0.08, bAbre: 0.42, bLarg: 0.5, bRed: 0.5, bSorri: -0.35, olheira: 0.25, suor: 0.6 },
  grito:       { abre: 1.2, aperta: 0, pupila: 0.42, sobAlt: 0.12, sobInt: 0.25, sobExt: -0.1, bAbre: 1.0, bLarg: 0.62, bRed: 0.55, bSorri: -0.4, grito: 1 },
  sussurro:    { abre: 0.8, aperta: 0.12, pupila: 0.85, sobAlt: 0.02, sobInt: 0.12, sobExt: -0.02, bAbre: 0.05, bLarg: 0.4, bRed: 0.4, bSorri: -0.1 },
  desconfiado: { abre: 0.55, aperta: 0.3, pupila: 0.9, sobAlt: -0.03, sobInt: -0.1, sobExt: 0.05, bAbre: 0, bLarg: 0.48, bSorri: -0.12, assimetria: 0.5 },
  triste:      { abre: 0.72, aperta: 0.1, pupila: 1.05, sobAlt: 0.03, sobInt: 0.2, sobExt: -0.1, bAbre: 0, bLarg: 0.45, bSorri: -0.45 },
  choro:       { abre: 0.62, aperta: 0.25, pupila: 1.05, sobAlt: 0.05, sobInt: 0.26, sobExt: -0.12, bAbre: 0.3, bLarg: 0.58, bSorri: -0.6, lagrima: 1 },
  raiva:       { abre: 0.72, aperta: 0.25, pupila: 0.8, sobAlt: -0.06, sobInt: -0.22, sobExt: 0.08, bAbre: 0.15, bLarg: 0.6, bSorri: -0.3, dentes: 1 },
  alivio:      { abre: 0.6, aperta: 0.1, pupila: 1.0, sobAlt: 0.03, sobInt: 0.12, sobExt: -0.04, bAbre: 0.05, bLarg: 0.5, bSorri: 0.25 },
  sorriso:     { abre: 0.7, aperta: 0.35, pupila: 1.05, sobAlt: 0.03, sobInt: 0.02, sobExt: 0.02, bAbre: 0.1, bLarg: 0.7, bSorri: 0.8 },
  sorriso_falso: { abre: 1.0, aperta: 0, pupila: 0.6, sobAlt: 0.02, sobInt: 0, sobExt: 0.03, bAbre: 0.04, bLarg: 0.85, bSorri: 1.0, dentes: 1, semPiscar: true },
  surpresa:    { abre: 1.12, aperta: 0, pupila: 0.8, sobAlt: 0.12, sobInt: 0.1, sobExt: 0.05, bAbre: 0.4, bLarg: 0.35, bRed: 0.9, bSorri: 0 },
  sono:        { abre: 0.32, aperta: 0.1, pupila: 1.0, sobAlt: -0.01, sobInt: 0.05, sobExt: -0.03, bAbre: 0, bLarg: 0.45, bSorri: 0 },
  dormindo:    { abre: 0.0, aperta: 0, pupila: 1, sobAlt: -0.02, sobInt: 0.02, sobExt: -0.02, bAbre: 0.06, bLarg: 0.38, bRed: 0.5, bSorri: 0.05, semPiscar: true },
  olhos_fechados: { abre: 0.0, aperta: 0.2, pupila: 1, sobAlt: 0.04, sobInt: 0.18, sobExt: -0.05, bAbre: 0, bLarg: 0.45, bSorri: -0.2, semPiscar: true },
  vazio:       { modoOlho: 'vazio', abre: 1.18, pupila: 0.3, sobAlt: -0.02, sobInt: 0.04, sobExt: -0.04, bAbre: 0.0, bLarg: 0.7, bSorri: 0.7, semPiscar: true, olheira: 1.0, rachado: 1.0 },
  possuido:    { modoOlho: 'possuido', abre: 1.1, pupila: 0.3, sobAlt: -0.04, sobInt: -0.18, sobExt: 0.1, bAbre: 0.1, bLarg: 0.95, bSorri: 1.0, dentes: 1, semPiscar: true, rachado: 1, olheira: 0.8, modoBoca: 'sorrisao' },
  // berro: o grito grotesco de desenho — boca ENORME do nariz ao queixo (dentes, língua,
  // campainha), olhos saltando com pupila mínima, sobrancelha lá em cima. Combine com cabecaEsc (cabeça esticando) e estica (mola).
  berro:       { abre: 1.22, aperta: 0, pupila: 0.3, sobAlt: 0.17, sobInt: 0.32, sobExt: -0.14, bAbre: 1.0, bLarg: 0.7, bRed: 0.3, bSorri: -0.3, grito: 1, berro: 1, olhoGrande: 1, suor: 0.8, semPiscar: true },
  monstro:     { modoOlho: 'brilho', abre: 1.0, pupila: 0.4, sobAlt: -0.05, sobInt: -0.25, sobExt: 0.1, bAbre: 0.3, bLarg: 1.0, bSorri: 0.6, dentes: 1, semPiscar: true, modoBoca: 'sorrisao' },
};
// torto: 0..1 — a cara entortando: um olho desce e cresce, o outro sobe e encolhe, o sorrisão inclina
const NUM = ['abre', 'aperta', 'pupila', 'sobAlt', 'sobInt', 'sobExt', 'bAbre', 'bLarg', 'bRed', 'bSorri', 'olheira', 'suor', 'lagrima', 'rubor', 'grito', 'dentes', 'rachado', 'assimetria', 'torto', 'berro', 'olhoGrande', 'fera'];
export function misturaExpr(a, b, k) {
  const A = { ...EXPRESSOES.neutro, ...a }, B = { ...EXPRESSOES.neutro, ...b }, r = {};
  for (const n of NUM) r[n] = lerp(A[n] || 0, B[n] || 0, k);
  r.modoOlho = k < 0.5 ? A.modoOlho : B.modoOlho; r.modoBoca = k < 0.5 ? A.modoBoca : B.modoBoca; r.semPiscar = k < 0.5 ? A.semPiscar : B.semPiscar;
  return r;
}

export class Rosto {
  // cfg: { pele, olhos:{cor, tam, estilo:'menina'|'menino'|'adulto'|'idoso'}, sobrancelha:{cor, grossa}, boca:{batom}, sardas, rugas, barba }
  constructor(cfg = {}, S = 1024) {
    this.cfg = cfg; this.S = S;
    this.c = document.createElement('canvas'); this.c.width = this.c.height = S; this.g = this.c.getContext('2d');
    this.ce = document.createElement('canvas'); this.ce.width = this.ce.height = S / 2; this.ge = this.ce.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.texE = new THREE.CanvasTexture(this.ce); this.texE.colorSpace = THREE.SRGBColorSpace;
    this._chave = '';
    const o = cfg.olhos || {};
    this.estilo = o.estilo || 'menina';
    this.corIris = o.cor || '#6b4422';
    this.tamOlho = o.tam || 1.0;
    this.esclera = o.esclera || null; // cor do branco do olho (ex.: '#e8e2d8' em cena de lanterna forte)
    this.pele = new THREE.Color(cfg.pele || '#e9b394');
    this.linha = cfg.linha || '#1a1020';
    this.semente = hashStr(cfg.nome || 'x');
  }
  _px(x, y) { const S = this.S; return [S / 2 + x * S / 2, S / 2 - y * S / 2]; }

  // e: expressão misturada + {olhoX, olhoY, piscar(0..1 fecha), boca:{forma, abre} | null, emissivo}
  desenhar(e) {
    const ch = JSON.stringify([e.abre, e.aperta, e.pupila, e.olhoX, e.olhoY, e.sobAlt, e.sobInt, e.sobExt, e.bAbre, e.bLarg, e.bRed, e.bSorri, e.piscar, e.boca && e.boca.forma, e.boca && e.boca.abre, e.modoOlho, e.modoBoca, e.grito, e.lagrima, e.suor, e.olheira, e.rachado, e.torto, e.berro, e.olhoGrande, e.fera].map((v) => (typeof v === 'number' ? Math.round(v * 60) : v)));
    if (ch === this._chave) return false;
    this._chave = ch;
    const g = this.g, S = this.S;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S);
    const ge = this.ge; ge.setTransform(1, 0, 0, 1, 0, 0); ge.fillStyle = '#000'; ge.fillRect(0, 0, S / 2, S / 2);
    g.setTransform(S / 2, 0, 0, -S / 2, S / 2, S / 2); // unidades de rosto: [-1,1], y pra cima
    ge.setTransform(S / 4, 0, 0, -S / 4, S / 4, S / 4);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const crianca = this.estilo === 'menina' || this.estilo === 'menino';
    const yO = crianca ? -0.02 : 0.06, xO = crianca ? 0.33 : 0.3;
    // bochechas / olheiras
    if ((e.rubor || this.cfg.rubor || 0) > 0.01) this._elipse(g, [-0.5, yO - 0.27], [0.5, yO - 0.27], 0.13, 0.07, `rgba(255,110,120,${0.22 * (e.rubor || this.cfg.rubor)})`);
    if (this.cfg.sardas) this._sardas(g, yO);
    if ((e.olheira || 0) > 0.02) for (const s of [-1, 1]) { g.fillStyle = `rgba(70,40,90,${0.45 * e.olheira})`; g.beginPath(); g.ellipse(s * xO, yO - 0.13, 0.17 * this.tamOlho, 0.12 * this.tamOlho, 0, 0, Math.PI * 2); g.fill(); }
    if (this.cfg.rugas) this._rugas(g, yO);
    // olhos (torto: o direito da tela desce e cresce, o esquerdo sobe e encolhe — a cara entortando)
    const tt = clamp(e.torto || 0, 0, 1.5);
    const dyO = (s) => tt * (s < 0 ? -0.15 : 0.07), dxO = (s) => tt * (s < 0 ? -0.04 : 0.03), kO = (s) => 1 + tt * (s < 0 ? 0.34 : -0.18);
    // fera: a cabeça mudando de jeito — o olho de um lado incha muito e vira buraco preto, o outro também escurece
    const fe = clamp(e.fera || 0, 0, 1.3);
    const kF = (s) => 1 + fe * (s < 0 ? 0.62 : 0.16), dyF = (s) => fe * (s < 0 ? -0.06 : 0.03);
    for (const s of [-1, 1]) {
      const eo = (tt > 0 || fe > 0) ? { ...e, _kOlho: (tt > 0 ? kO(s) : 1) * kF(s) } : e;
      if (fe > 0.28) { eo.modoOlho = 'vazio'; eo.abre = Math.max(eo.abre ?? 1, 1.12); }
      this._olho(g, ge, s, s * xO + dxO(s), yO + dyO(s) + dyF(s), eo);
    }
    if (fe > 0.05) this._veias(g, xO, yO, fe);
    // sobrancelhas (na fera elas afundam e somem: a pele esticou)
    if (fe < 0.55) for (const s of [-1, 1]) this._sobrancelha(g, s, s * xO + dxO(s), yO + dyO(s) + dyF(s) + 0.28 * this.tamOlho * (tt > 0 ? kO(s) : 1) * kF(s) + (e.sobAlt || 0), fe > 0 ? { ...e, sobInt: (e.sobInt || 0) - 0.3 * fe } : e);
    // boca (barba cheia vem ANTES: a boca é desenhada por cima, no meio da barba)
    const barbaCheia = this.cfg.barba === 'cheia' || (this.cfg.barba && this.cfg.barba.tipo === 'cheia');
    if (barbaCheia) this._barbaCheia(g, crianca ? -0.44 : -0.47);
    this._boca(g, ge, crianca ? -0.44 : -0.47, e);
    if (this.cfg.barba && !barbaCheia) this._barba(g);
    if (Math.max(e.rachado || 0, fe) > 0.05) this._rachaduras(g, xO, yO, Math.max(e.rachado || 0, fe));
    if ((e.lagrima || 0) > 0.05) for (const s of [-1, 1]) { g.strokeStyle = `rgba(150,215,255,${0.85 * e.lagrima})`; g.lineWidth = 0.035; g.beginPath(); g.moveTo(s * (xO + 0.02), yO - 0.17); g.quadraticCurveTo(s * (xO + 0.07), yO - 0.36, s * (xO + 0.03), yO - 0.5); g.stroke(); }
    if ((e.suor || 0) > 0.05) { g.fillStyle = `rgba(170,225,255,${0.9 * e.suor})`; g.strokeStyle = this.linha; g.lineWidth = 0.012; g.beginPath(); g.moveTo(0.62, 0.42); g.quadraticCurveTo(0.7, 0.3, 0.66, 0.24); g.quadraticCurveTo(0.58, 0.26, 0.62, 0.42); g.fill(); g.stroke(); }
    this.tex.needsUpdate = true; this.texE.needsUpdate = true;
    return true;
  }
  _elipse(g, a, b, rx, ry, cor) { g.fillStyle = cor; for (const p of [a, b]) { g.beginPath(); g.ellipse(p[0], p[1], rx, ry, 0, 0, Math.PI * 2); g.fill(); } }
  _sardas(g, yO) { const r = sorteio(this.semente); g.fillStyle = 'rgba(150,80,50,0.45)'; for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1; g.beginPath(); g.arc(s * (0.35 + r() * 0.25), yO - 0.22 - r() * 0.12, 0.012 + r() * 0.008, 0, Math.PI * 2); g.fill(); } }
  _rugas(g, yO) { g.strokeStyle = 'rgba(60,30,30,0.55)'; g.lineWidth = 0.014; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.56, yO + 0.02); g.lineTo(s * 0.64, yO + 0.06); g.moveTo(s * 0.56, yO - 0.04); g.lineTo(s * 0.65, yO - 0.06); g.stroke(); g.beginPath(); g.arc(s * 0.2, -0.3, 0.16, s > 0 ? -0.3 : Math.PI - 0.9, s > 0 ? 0.9 : Math.PI + 0.3); g.stroke(); } g.beginPath(); g.moveTo(-0.22, 0.56); g.quadraticCurveTo(0, 0.6, 0.22, 0.56); g.moveTo(-0.18, 0.64); g.quadraticCurveTo(0, 0.67, 0.18, 0.64); g.stroke(); }
  // barba cheia: costeletas → bochechas → queixo, bigode por cima da boca, borda de pelo e uma
  // "pele de lábio" no meio para a boca fechada continuar legível em cima do preto
  _barbaCheia(g, cy) {
    const b = this.cfg.barba, cor = (b && b.cor) || '#1d1613';
    const r = sorteio(this.semente + 21);
    const forma = () => {
      g.beginPath();
      g.moveTo(-0.9, 0.16); g.lineTo(-0.74, 0.16);
      g.quadraticCurveTo(-0.7, -0.1, -0.47, cy + 0.11);
      g.quadraticCurveTo(-0.3, cy + 0.18, 0, cy + 0.165);
      g.quadraticCurveTo(0.3, cy + 0.18, 0.47, cy + 0.11);
      g.quadraticCurveTo(0.7, -0.1, 0.74, 0.16); g.lineTo(0.9, 0.16);
      g.lineTo(0.96, -0.2); g.quadraticCurveTo(0.94, -0.78, 0.46, -1.0);
      g.quadraticCurveTo(0, -1.12, -0.46, -1.0); g.quadraticCurveTo(-0.94, -0.78, -0.96, -0.2); g.closePath();
    };
    g.save();
    forma(); g.fillStyle = cor; g.fill();
    // pelo: fios curtos na borda de cima (bochecha e bigode) e um brilho frio leve
    const clr = '#' + new THREE.Color(cor).multiplyScalar(2.1).getHexString();
    g.strokeStyle = cor; g.lineWidth = 0.014;
    for (let i = 0; i < 90; i++) {
      const u = r(); let x, y;
      if (u < 0.36) { const k = r(); x = -0.74 + k * 0.27; y = 0.16 - k * (0.16 - (cy + 0.11)) * (0.6 + 0.4 * k); }
      else if (u < 0.72) { const k = r(); x = 0.47 + k * 0.27; y = (cy + 0.11) + k * (0.16 - (cy + 0.11)) * (0.6 + 0.4 * k); }
      else { x = (r() - 0.5) * 0.9; y = cy + 0.165 + 0.012 * Math.cos(x * 3); }
      g.beginPath(); g.moveTo(x, y - 0.01); g.lineTo(x + (r() - 0.5) * 0.02, y + 0.02 + r() * 0.02); g.stroke();
    }
    forma(); g.clip();
    g.strokeStyle = clr; g.globalAlpha = 0.22; g.lineWidth = 0.01;
    for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 1.8, y = -0.25 - r() * 0.7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 0.02, y - 0.04, x + (r() - 0.5) * 0.03, y - 0.08); g.stroke(); }
    g.globalAlpha = 1; g.restore();
    // lábio: a boca fica no meio da barba (sem isso a boca fechada some no preto)
    const lab = '#' + this.pele.clone().multiplyScalar(0.82).lerp(new THREE.Color('#b8606a'), 0.25).getHexString();
    g.fillStyle = lab; g.beginPath(); g.ellipse(0, cy - 0.006, 0.21, 0.068, 0, 0, Math.PI * 2); g.fill();
  }
  _barba(g) { const r = sorteio(this.semente + 3); g.fillStyle = 'rgba(40,30,30,0.35)'; for (let i = 0; i < 260; i++) { const a = Math.PI * (1.1 + r() * 0.8), d = 0.55 + r() * 0.35; g.fillRect(Math.cos(a) * d, Math.sin(a) * d * 0.95 - 0.08, 0.012, 0.012); } }

  _olho(g, ge, s, cx, cy, e) {
    const k = this.tamOlho * (this.estilo === 'adulto' || this.estilo === 'idoso' ? 0.82 : this.estilo === 'mulher' ? 0.9 : 1) * (e._kOlho || 1) * (1 + 0.42 * clamp(e.olhoGrande || 0, 0, 1.5));
    let abre = clamp((e.abre ?? 0.86) * (1 - (e.piscar || 0)), 0, 1.25);
    if ((e.assimetria || 0) > 0 && s > 0) abre *= 1 - 0.25 * e.assimetria;
    const rx = 0.155 * k * (1 + Math.max(0, abre - 1) * 0.35), ry = 0.19 * k * (1 + Math.max(0, abre - 1) * 0.6);
    const L = this.linha;
    const modo = e.modoOlho || 'normal';
    if (abre < 0.07 && modo === 'normal') { // fechado: arco
      g.strokeStyle = L; g.lineWidth = 0.034 * k; g.beginPath();
      g.moveTo(cx - rx * 0.95, cy - ry * 0.05); g.quadraticCurveTo(cx, cy - ry * 0.55, cx + rx * 0.95, cy - ry * 0.05); g.stroke();
      if (this.estilo === 'menina' || this.estilo === 'mulher') { g.lineWidth = 0.02; g.beginPath(); g.moveTo(cx + s * rx * 0.85, cy - ry * 0.12); g.lineTo(cx + s * rx * 1.15, cy - ry * 0.02); g.stroke(); }
      return;
    }
    // forma do olho (amêndoa arredondada)
    const forma = (gg) => { gg.beginPath(); gg.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); };
    g.save(); forma(g); g.clip();
    if (modo === 'vazio' || modo === 'possuido') {
      g.fillStyle = '#050208'; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
      if (modo === 'vazio') { g.restore(); g.save(); g.fillStyle = 'rgba(20,6,26,0.55)'; g.beginPath(); for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2, rr = 1.32 + 0.12 * Math.sin(a * 7 + this.semente) + 0.06 * Math.sin(a * 13); g.lineTo(cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr); } g.fill(); g.fillStyle = '#040106'; g.beginPath(); for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2, rr = 1.06 + 0.07 * Math.sin(a * 9 + this.semente * 2); g.lineTo(cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr); } g.fill(); g.beginPath(); g.rect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4); g.clip(); }
      g.fillStyle = '#f4f0ff'; g.beginPath(); g.arc(cx + (e.olhoX || 0) * rx * 0.3, cy + (e.olhoY || 0) * ry * 0.3, 0.016 * k, 0, Math.PI * 2); g.fill();
      ge.fillStyle = '#fff'; ge.beginPath(); ge.arc(cx + (e.olhoX || 0) * rx * 0.3, cy + (e.olhoY || 0) * ry * 0.3, 0.02 * k, 0, Math.PI * 2); ge.fill();
    } else {
      // esclera com sombra da pálpebra
      const e0 = this.esclera || '#fbf8f3', e1 = this.esclera ? '#' + new THREE.Color(this.esclera).multiplyScalar(0.96).getHexString() : '#f1ece6', e2 = this.esclera ? '#' + new THREE.Color(this.esclera).multiplyScalar(0.78).getHexString() : '#c9c2cf';
      const gr = g.createLinearGradient(0, cy + ry, 0, cy - ry); gr.addColorStop(0, e0); gr.addColorStop(0.7, e1); gr.addColorStop(1, e2);
      g.fillStyle = gr; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
      ge.fillStyle = 'rgba(255,255,255,0.05)'; ge.beginPath(); ge.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ge.fill();
      const ox = clamp(e.olhoX || 0, -1, 1) * rx * 0.42, oy = clamp(e.olhoY || 0, -1, 1) * ry * 0.35;
      const ri = (modo === 'brilho' ? 0.13 : 0.112) * k * (abre > 1.05 ? 0.9 : 1), ix = cx + ox, iy = cy + oy - ry * 0.04;
      const corI = modo === 'brilho' ? '#ffe14a' : this.corIris;
      const gi = g.createRadialGradient(ix, iy + ri * 0.3, ri * 0.1, ix, iy, ri);
      const ci = new THREE.Color(corI); const cc = '#' + ci.clone().multiplyScalar(1.35).getHexString(), ce = '#' + ci.clone().multiplyScalar(0.55).getHexString();
      gi.addColorStop(0, cc); gi.addColorStop(0.75, corI); gi.addColorStop(1, ce);
      g.fillStyle = gi; g.beginPath(); g.arc(ix, iy, ri, 0, Math.PI * 2); g.fill();
      g.strokeStyle = ce; g.lineWidth = 0.012 * k; g.stroke();
      if (modo === 'brilho') { // pupila em fenda + emissivo
        g.fillStyle = '#120600'; g.beginPath(); g.ellipse(ix, iy, ri * 0.18, ri * 0.85, 0, 0, Math.PI * 2); g.fill();
        ge.fillStyle = '#ffd23a'; ge.beginPath(); ge.arc(ix, iy, ri, 0, Math.PI * 2); ge.fill(); ge.fillStyle = '#000'; ge.beginPath(); ge.ellipse(ix, iy, ri * 0.18, ri * 0.85, 0, 0, Math.PI * 2); ge.fill();
      } else {
        const rp = 0.052 * k * (e.pupila ?? 1);
        g.fillStyle = '#0d0710'; g.beginPath(); g.arc(ix, iy, rp, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ix + ri * 0.38, iy + ri * 0.4, 0.032 * k, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(ix - ri * 0.35, iy - ri * 0.38, 0.014 * k, 0, Math.PI * 2); g.fill();
        ge.fillStyle = 'rgba(255,255,255,0.45)'; ge.beginPath(); ge.arc(ix + ri * 0.38, iy + ri * 0.4, 0.032 * k, 0, Math.PI * 2); ge.fill();
        if (modo === 'reflexo') { // olho de bicho no escuro: a íris devolve a luz que bate — com brilhoOlhos alto, acende
          const gr2 = g.createRadialGradient(ix, iy, 0, ix, iy, ri * 1.05); gr2.addColorStop(0, '#f6fff2'); gr2.addColorStop(0.5, '#c4f7cf'); gr2.addColorStop(1, 'rgba(150,230,170,0.0)');
          g.fillStyle = gr2; g.beginPath(); g.arc(ix, iy, ri * 1.05, 0, Math.PI * 2); g.fill();
          ge.fillStyle = '#eafff0'; ge.beginPath(); ge.arc(ix, iy, ri * 0.92, 0, Math.PI * 2); ge.fill();
        }
      }
    }
    // pálpebra superior (cor da pele) e inferior (aperta)
    const pal = '#' + this.pele.clone().multiplyScalar(0.93).getHexString();
    // borda da pálpebra: abre=1 → no topo do olho; abre=0 → embaixo (fechado)
    const yl = cy + ry * (2 * Math.min(1, abre) - 1) + ry * 0.04;
    if (abre < 1.0) { g.fillStyle = pal; g.beginPath(); g.moveTo(cx - rx * 1.1, cy + ry * 1.1); g.lineTo(cx + rx * 1.1, cy + ry * 1.1); g.lineTo(cx + rx * 1.1, yl); g.quadraticCurveTo(cx, yl - ry * 0.18, cx - rx * 1.1, yl); g.closePath(); g.fill(); }
    const ap = clamp(e.aperta || 0, 0, 1);
    const yb = cy - ry + ap * ry * 0.9;
    if (ap > 0.02) { g.fillStyle = pal; g.beginPath(); g.moveTo(cx - rx * 1.1, cy - ry * 1.1); g.lineTo(cx + rx * 1.1, cy - ry * 1.1); g.lineTo(cx + rx * 1.1, yb); g.quadraticCurveTo(cx, yb + ry * 0.15, cx - rx * 1.1, yb); g.closePath(); g.fill(); }
    g.restore();
    // contorno + linha da pálpebra (traço grosso em cima, fino embaixo)
    g.strokeStyle = this.linha; g.lineWidth = 0.016 * k; forma(g); g.stroke();
    const lidY = abre < 1 ? yl : cy + ry;
    g.lineWidth = (this.estilo === 'menina' || this.estilo === 'mulher' ? 0.042 : 0.032) * k;
    g.beginPath();
    if (abre < 1) { const a = Math.max(-1, Math.min(1, (lidY - cy) / ry)); const dx = rx * Math.sqrt(Math.max(0, 1 - a * a)); g.moveTo(cx - dx, lidY); g.quadraticCurveTo(cx, lidY - ry * 0.16, cx + dx, lidY); }
    else g.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.08, Math.PI * 0.92);
    g.stroke();
    if ((this.estilo === 'menina' || this.estilo === 'mulher') && abre > 0.3) { // cílios no canto externo
      g.lineWidth = 0.022 * k; g.beginPath(); const ex = cx + s * rx * 0.92, ey = Math.min(lidY, cy + ry * 0.55);
      g.moveTo(ex, ey); g.lineTo(ex + s * 0.07 * k, ey + 0.035 * k); g.moveTo(ex - s * 0.03 * k, ey + 0.03 * k); g.lineTo(ex + s * 0.035 * k, ey + 0.085 * k); g.stroke();
    }
    if (this.estilo === 'idoso' || this.estilo === 'adulto') { g.lineWidth = 0.012; g.strokeStyle = 'rgba(40,20,30,0.5)'; g.beginPath(); g.moveTo(cx - rx * 0.8, cy - ry * 1.15); g.quadraticCurveTo(cx, cy - ry * 1.3, cx + rx * 0.8, cy - ry * 1.15); g.stroke(); }
  }

  _sobrancelha(g, s, cx, cy, e) {
    const k = this.tamOlho, gros = (this.cfg.sobrancelha && this.cfg.sobrancelha.grossa) ? 1.35 : 1;
    const cor = (this.cfg.sobrancelha && this.cfg.sobrancelha.cor) || '#3a2418';
    const xi = cx - s * 0.11 * k, xe = cx + s * 0.16 * k;
    const yi = cy + (e.sobInt || 0) * 0.6, ye = cy + (e.sobExt || 0) * 0.6 - 0.015;
    const xm = (xi + xe) / 2, ym = Math.max(yi, ye) + 0.04;
    const esp = 0.045 * gros * k;
    g.fillStyle = cor; g.beginPath();
    g.moveTo(xi, yi + esp * 0.5); g.quadraticCurveTo(xm, ym + esp * 0.6, xe, ye + esp * 0.12);
    g.quadraticCurveTo(xm, ym - esp * 0.6, xi, yi - esp * 0.5); g.closePath(); g.fill();
  }

  _boca(g, ge, cy, e) {
    const L = this.linha;
    let abre = e.bAbre || 0, larg = e.bLarg ?? 0.55, red = e.bRed || 0, sorri = e.bSorri || 0;
    if (e.boca) { // visema (grito abre muito mais a boca: a fala gritada tem que parecer gritada)
      const f = FORMAS[e.boca.forma] || FORMAS.C, gr = clamp(e.grito || 0);
      abre = Math.max(abre * (0.4 + 0.45 * gr), e.boca.abre * (0.55 + 0.5 * gr)); larg = lerp(larg, f.larg * 0.62, 0.7 - 0.35 * gr); red = lerp(red, f.red, 0.8 - 0.4 * gr);
    }
    if ((e.fera || 0) > 0.04) return this._bocaFera(g, ge, cy, e, clamp(e.fera, 0, 1.3));
    if (e.modoBoca === 'sorrisao') return this._sorrisao(g, ge, cy, e);
    if ((e.berro || 0) > 0.02) return this._bocaBerro(g, cy, e, abre);
    const w = 0.13 + 0.13 * larg * (1 - 0.45 * red), h = 0.02 + 0.2 * abre * (1 + (e.grito || 0) * 0.6);
    const sy = sorri * 0.06;
    if (h < 0.035) { // fechada: linha curva
      g.strokeStyle = L; g.lineWidth = 0.024; g.beginPath();
      g.moveTo(-w, cy + sy); g.quadraticCurveTo(0, cy - sy * 1.2 - 0.004, w, cy + sy); g.stroke();
      if (this.cfg.boca && this.cfg.boca.batom) { g.strokeStyle = this.cfg.boca.batom; g.lineWidth = 0.014; g.stroke(); }
      return;
    }
    g.save();
    g.beginPath();
    g.moveTo(-w, cy + sy); g.bezierCurveTo(-w * 0.6, cy + h * 0.55 + sy * 0.3, w * 0.6, cy + h * 0.55 + sy * 0.3, w, cy + sy);
    g.bezierCurveTo(w * 0.7, cy - h * 1.15, -w * 0.7, cy - h * 1.15, -w, cy + sy); g.closePath();
    g.fillStyle = '#2a0b12'; g.fill(); g.clip();
    g.fillStyle = '#c4505f'; g.beginPath(); g.ellipse(0, cy - h * 0.85, w * 0.62, h * 0.45, 0, 0, Math.PI * 2); g.fill();
    if (abre > 0.18 || e.dentes > 0.5 || (e.boca && FORMAS[e.boca.forma] && FORMAS[e.boca.forma].dente)) { g.fillStyle = '#f7f3ee'; g.fillRect(-w, cy + h * 0.55 - 0.05, w * 2, 0.05); }
    g.restore();
    g.strokeStyle = L; g.lineWidth = 0.022; g.beginPath();
    g.moveTo(-w, cy + sy); g.bezierCurveTo(-w * 0.6, cy + h * 0.55 + sy * 0.3, w * 0.6, cy + h * 0.55 + sy * 0.3, w, cy + sy);
    g.bezierCurveTo(w * 0.7, cy - h * 1.15, -w * 0.7, cy - h * 1.15, -w, cy + sy); g.closePath(); g.stroke();
  }
  // sorriso largo de monstro/possuído: arco de orelha a orelha cheio de dentes
  _sorrisao(g, ge, cy, e) {
    const tt = clamp(e.torto || 0, 0, 1.5);
    if (tt > 0) { g.save(); g.translate(0.04 * tt, cy); g.rotate(-0.32 * tt); g.translate(0, -cy); g.scale(1 + 0.12 * tt, 1); }
    this._sorrisaoDesenho(g, ge, cy, e);
    if (tt > 0) g.restore();
  }
  // boca do BERRO grotesco: do nariz ao queixo, larga, cheia de dentes em cima, língua embaixo, campainha no meio;
  // o tamanho pulsa com o volume da voz (e.boca.abre) e cresce com e.berro (0..1)
  _bocaBerro(g, cy, e, abreVoz) {
    const b = clamp(e.berro || 0, 0, 1.3), v = e.boca ? clamp(e.boca.abre, 0, 1) : 0.8;
    const k = b * (0.78 + 0.22 * v);
    const yT = cy + 0.3 * k, yB = Math.max(-0.68, cy - 0.06 - 0.5 * k), w = 0.17 + 0.37 * k, yM = (yT + yB) / 2; // o fundo da boca para no queixo (-0,68 ≈ -44°): antes ia até a borda do decalque e a língua aparecia FORA da cabeça, em cima da gola ("a boca passando pela pele")
    const L = this.linha;
    const forma = () => {
      g.beginPath();
      g.moveTo(-w * 0.78, yT);
      g.quadraticCurveTo(0, yT - 0.05 * k, w * 0.78, yT);                       // lábio de cima (curva leve)
      g.bezierCurveTo(w * 1.08, yT - 0.02, w * 1.12, yM + 0.06, w * 0.98, yM - 0.08); // canto direito
      g.bezierCurveTo(w * 0.86, yB + 0.05, w * 0.42, yB - 0.01, 0, yB);              // fundo arredondado
      g.bezierCurveTo(-w * 0.42, yB - 0.01, -w * 0.86, yB + 0.05, -w * 0.98, yM - 0.08);
      g.bezierCurveTo(-w * 1.12, yM + 0.06, -w * 1.08, yT - 0.02, -w * 0.78, yT);
      g.closePath();
    };
    g.save(); forma();
    const gr = g.createLinearGradient(0, yT, 0, yB); gr.addColorStop(0, '#1c040b'); gr.addColorStop(0.55, '#3d0814'); gr.addColorStop(1, '#6b1424');
    g.fillStyle = gr; g.fill(); g.clip();
    // garganta (mais escura no meio)
    g.fillStyle = 'rgba(10,0,4,0.7)'; g.beginPath(); g.ellipse(0, yM + 0.02, w * 0.36, (yT - yB) * 0.26, 0, 0, Math.PI * 2); g.fill();
    // campainha
    g.fillStyle = '#d4566c'; g.strokeStyle = '#7a1828'; g.lineWidth = 0.012;
    const uy = yT - 0.07 * k; g.beginPath(); g.moveTo(-0.035 * k, uy + 0.03); g.quadraticCurveTo(-0.05 * k, uy - 0.11 * k, 0, uy - 0.14 * k); g.quadraticCurveTo(0.05 * k, uy - 0.11 * k, 0.035 * k, uy + 0.03); g.closePath(); g.fill(); g.stroke();
    // língua
    const ly = yB + 0.15 * k; g.fillStyle = '#e0607a'; g.beginPath(); g.ellipse(0, ly, w * 0.62, 0.16 * k, 0, Math.PI, 0, true); g.lineTo(w * 0.62, yB - 0.1); g.lineTo(-w * 0.62, yB - 0.1); g.closePath(); g.fill();
    g.strokeStyle = '#a63650'; g.lineWidth = 0.014; g.beginPath(); g.moveTo(0, ly + 0.1 * k); g.lineTo(0, ly - 0.06 * k); g.stroke();
    // dentes de cima (faixa branca com divisões) e uns de baixo
    const dt = 0.085 * k; g.fillStyle = '#fbf8f1'; g.beginPath(); g.moveTo(-w * 1.1, yT + 0.06); g.lineTo(w * 1.1, yT + 0.06); g.lineTo(w * 1.1, yT - dt); g.quadraticCurveTo(0, yT - dt - 0.05 * k, -w * 1.1, yT - dt); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(120,110,120,0.75)'; g.lineWidth = 0.008;
    for (let i = -4; i <= 4; i++) { const x = i * w * 0.2; g.beginPath(); g.moveTo(x, yT + 0.02); g.lineTo(x, yT - dt - 0.04 * k * (1 - Math.abs(i) / 5)); g.stroke(); }
    g.fillStyle = '#f3efe6'; for (const i of [-2, -1, 1, 2]) { const x = i * w * 0.24; g.beginPath(); g.moveTo(x - w * 0.09, yB - 0.02); g.lineTo(x + w * 0.09, yB - 0.02); g.lineTo(x + w * 0.07, yB + 0.06 * k); g.lineTo(x - w * 0.07, yB + 0.06 * k); g.closePath(); g.fill(); }
    g.restore();
    // contorno grosso + vincos de esforço nos cantos
    g.strokeStyle = L; g.lineWidth = 0.032; forma(); g.stroke();
    g.lineWidth = 0.018;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * w * 1.08, yT + 0.02); g.quadraticCurveTo(s * w * 1.24, yM + 0.02, s * w * 1.1, yM - 0.12); g.stroke(); g.beginPath(); g.moveTo(s * w * 0.9, yT + 0.09); g.lineTo(s * w * 1.02, yT + 0.16); g.stroke(); }
  }
  _sorrisaoDesenho(g, ge, cy, e) {
    const w = 0.42 + 0.2 * (e.bLarg || 0.8), h = 0.06 + 0.22 * Math.max(e.bAbre || 0, e.boca ? e.boca.abre * 0.6 : 0);
    const y0 = cy + 0.1;
    g.save(); g.beginPath(); g.moveTo(-w, y0 + 0.06); g.quadraticCurveTo(0, y0 - 0.22 - h, w, y0 + 0.06); g.quadraticCurveTo(0, y0 - 0.12 + h * 0.2, -w, y0 + 0.06); g.closePath();
    g.fillStyle = '#18040a'; g.fill(); g.clip();
    g.fillStyle = '#f2ecdc';
    const n = 13;
    for (let i = 0; i < n; i++) { const x = -w + (i + 0.5) * (2 * w / n), yt = y0 - 0.06 + Math.abs(x) * 0.05; g.beginPath(); g.moveTo(x - w / n, yt + 0.06); g.lineTo(x + w / n, yt + 0.06); g.lineTo(x, yt - 0.05); g.closePath(); g.fill(); }
    for (let i = 0; i < n - 1; i++) { const x = -w + (i + 1) * (2 * w / n), yb = y0 - 0.2 - h + Math.abs(x) * 0.25; g.beginPath(); g.moveTo(x - w / n, yb - 0.02); g.lineTo(x + w / n, yb - 0.02); g.lineTo(x, yb + 0.07); g.closePath(); g.fill(); }
    g.restore();
    g.strokeStyle = this.linha; g.lineWidth = 0.022; g.beginPath(); g.moveTo(-w, y0 + 0.06); g.quadraticCurveTo(0, y0 - 0.22 - h, w, y0 + 0.06); g.quadraticCurveTo(0, y0 - 0.12 + h * 0.2, -w, y0 + 0.06); g.closePath(); g.stroke();
  }
  // FERA: a boca rasga de orelha a orelha — duas fileiras de dentes pontudos, gengiva, garganta preta,
  // baba, rasgos subindo dos cantos pras orelhas. A mandíbula cai com o volume da voz (o berro) e com a fera (0..1).
  _bocaFera(g, ge, cy, e, fe) {
    const tt = clamp(e.torto || 0, 0, 1.5) * clamp(1 - fe * 0.75, 0, 1);
    const v = e.boca ? clamp(e.boca.abre, 0, 1) : 0;
    const ab = clamp(Math.max((e.bAbre || 0) * 0.6, v * 1.15), 0, 1.1);   // o berro (envelope da voz) escancara a mandíbula
    const k = clamp(fe, 0, 1.2);
    const w = 0.58 + 0.4 * k, yT = cy + 0.14 + 0.09 * k * ab, yC = yT + 0.08 * k;
    const yB = Math.max(-0.86, cy - 0.05 - (0.12 + 0.42 * k) * (0.3 + 0.7 * ab));
    const kd = 1 - 0.38 * ab;   // dente menor com a boca escancarada: a garganta preta aparece entre as fileiras
    const L = this.linha;
    g.save();
    if (tt > 0) { g.translate(0.04 * tt, cy); g.rotate(-0.32 * tt); g.translate(0, -cy); }
    const forma = () => { g.beginPath(); g.moveTo(-w, yC); g.bezierCurveTo(-w * 0.55, yT + 0.02, w * 0.55, yT + 0.02, w, yC);
      g.bezierCurveTo(w * 0.92, yB * 0.4 + yC * 0.6, w * 0.5, yB, 0, yB); g.bezierCurveTo(-w * 0.5, yB, -w * 0.92, yB * 0.4 + yC * 0.6, -w, yC); g.closePath(); };
    forma(); const gr = g.createLinearGradient(0, yT, 0, yB); gr.addColorStop(0, '#120206'); gr.addColorStop(0.6, '#2c0610'); gr.addColorStop(1, '#4a0b18'); g.fillStyle = gr; g.fill();
    g.save(); forma(); g.clip();
    g.fillStyle = 'rgba(0,0,0,0.78)'; g.beginPath(); g.ellipse(0, (yT + yB) / 2, w * 0.33, Math.max(0.02, (yT - yB) * 0.28), 0, 0, Math.PI * 2); g.fill();
    const topY = (x) => { const u = (x + w) / (2 * w); return lerp(yC, yT + 0.02, 1 - Math.pow(2 * u - 1, 2)); };
    const botY = (x) => { const u = Math.abs(x) / w; return lerp(yB, yC, Math.pow(u, 2.2)); };
    g.fillStyle = '#6a1020'; g.beginPath(); for (let i = 0; i <= 24; i++) { const x = -w + (i / 24) * 2 * w; g.lineTo(x, topY(x)); } for (let i = 24; i >= 0; i--) { const x = -w + (i / 24) * 2 * w; g.lineTo(x, topY(x) - 0.055); } g.closePath(); g.fill();
    const n = Math.round(12 + 10 * k);
    g.fillStyle = '#f4efe2'; g.strokeStyle = 'rgba(70,45,45,0.65)'; g.lineWidth = 0.006;
    for (let i = 0; i < n; i++) { const x0 = -w + (i / n) * 2 * w, x1 = -w + ((i + 1) / n) * 2 * w, xm = (x0 + x1) / 2, y0 = topY(xm) - 0.03;
      const len = kd * (0.07 + 0.09 * k) * (0.65 + 0.55 * (1 - Math.abs(xm) / w)) * (i % 2 ? 0.72 : 1); g.beginPath(); g.moveTo(x0, y0 + 0.012); g.lineTo(x1, y0 + 0.012); g.lineTo(xm, y0 - len); g.closePath(); g.fill(); g.stroke(); }
    for (let i = 0; i < n - 2; i++) { const x0 = -w * 0.86 + (i / (n - 2)) * 1.72 * w, x1 = -w * 0.86 + ((i + 1) / (n - 2)) * 1.72 * w, xm = (x0 + x1) / 2, y0 = botY(xm) + 0.012;
      const len = kd * (0.06 + 0.075 * k) * (i % 2 ? 0.7 : 1); g.beginPath(); g.moveTo(x0, y0 - 0.012); g.lineTo(x1, y0 - 0.012); g.lineTo(xm, y0 + len); g.closePath(); g.fill(); g.stroke(); }
    if (ab > 0.3) { g.strokeStyle = 'rgba(230,220,235,0.55)'; g.lineWidth = 0.009; for (const x of [-0.45 * w, 0.12 * w, 0.58 * w]) { const ya = topY(x) - 0.09, yb = botY(x) + 0.07; g.beginPath(); g.moveTo(x, ya); g.quadraticCurveTo(x + 0.025, (ya + yb) / 2 - 0.05, x - 0.01, yb); g.stroke(); } }
    g.restore();
    g.strokeStyle = L; g.lineWidth = 0.03; forma(); g.stroke();
    g.lineWidth = 0.018; for (const s of [-1, 1]) { let x = s * w, y = yC; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += s * (0.035 + 0.025 * k); y += 0.022 + (j % 2 ? -0.028 : 0.036); g.lineTo(x, y); } g.stroke(); }
    g.restore();
  }
  // veias escuras saindo dos olhos (fera)
  _veias(g, xO, yO, k) {
    const r = sorteio(this.semente + 33); g.strokeStyle = `rgba(55,10,45,${0.72 * clamp(k, 0, 1)})`; g.lineWidth = 0.012;
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      let a = (s > 0 ? 0 : Math.PI) + (r() - 0.5) * 2.2; let x = s * xO + Math.cos(a) * 0.21, y = yO + Math.sin(a) * 0.24; g.beginPath(); g.moveTo(x, y);
      const Lv = (0.12 + r() * 0.22) * clamp(k, 0, 1.2); for (let j = 0; j < 4; j++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * Lv / 4; y += Math.sin(a) * Lv / 4; g.lineTo(x, y); } g.stroke();
    }
  }
  _rachaduras(g, xO, yO, k) {
    const r = sorteio(this.semente + 9); g.strokeStyle = `rgba(30,10,40,${0.75 * k})`; g.lineWidth = 0.01;
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      let a = r() * Math.PI * 2, x = s * xO + Math.cos(a) * 0.17, y = yO + Math.sin(a) * 0.2;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 3; j++) { x += Math.cos(a) * 0.05 + (r() - 0.5) * 0.04; y += Math.sin(a) * 0.05 + (r() - 0.5) * 0.04; g.lineTo(x, y); }
      g.stroke();
    }
  }
}
