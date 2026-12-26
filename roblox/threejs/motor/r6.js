// r6.js — boneco estilo Roblox (blocos) e monstro gigante, no MESMO esqueleto do personagens.js: poses, ações no tempo,
// IK das mãos, olhar em arco, andar/correr/rastejar e a checagem de pescoço funcionam igual aos outros personagens.
// Rosto: as peças em PNG de assets/rostos (olhos, bocas, sobrancelhas, extras e pelos) compostas num canvas a cada troca
// (as mesmas 119+ expressões do catálogo — references/rostos.md), com piscada, olhar e boca falando pela voz.
//   elenco: { lia: { corpo: 'r6', esc: 0.85, pele, cabelo: { estilo, cor }, roupa: { cor, calca, sapato, manga, estampa, cor2, texto },
//                   adereco: ['bone' | { tipo: 'bone', cor }, 'oculos', 'mochila', 'fone', 'touca', 'coroa'], barba: 'lenhador', corBarba,
//                   rotulo: 'LIA' } }
//           { monstro: { corpo: 'monstro', escala: 4, monstro: { cor, cor2, olhos, chifres, espinhos, garras } } }
import * as THREE from 'three';
import { Personagem } from './personagens.js';
import { caixa, cilindro, cone, esfera, novaId } from './geo.js';
import { CABELOS, cabeloExtra, roupaExtra, oculosRedondo, mapaTotal } from './r6_extra.js';
import { toon, basico, canvas, texDe, RAMPAS, matLuz, CINE } from './toon.js';
import { clamp, RAD, sorteio, hashStr } from './util.js';

// ---------------------------------------------------------------- acervo de rostos (PNG)
let ATLAS = null;
export async function carregarRostos(base = '/assets/rostos/') {
  if (ATLAS) return ATLAS;
  try {
    const json = await fetch(base + 'rostos.json').then((r) => r.json());
    const img = {};
    const pasta = base + 'web/';
    await Promise.all(['olhos', 'bocas', 'sobrancelhas', 'extras', 'pelos'].map((n) => new Promise((ok, erro) => {
      const i = new Image(); i.onload = () => ok(); i.onerror = () => erro(new Error('rosto ' + n)); i.src = pasta + n + '.png'; img[n] = i;
    })));
    ATLAS = { json, img };
  } catch (e) { console.error('acervo de rostos indisponível: ' + e.message); ATLAS = { json: null, img: {} }; }
  return ATLAS;
}
export const SINONIMOS = { // nomes do motor/POV → catálogo PNG
  neutro: 'normal', atento: 'em_alerta', terror: 'terror_paralisante', sussurro: 'sussurrando', alivio: 'aliviado', sorriso: 'feliz',
  sorriso_falso: 'sinistro', surpresa: 'surpreso', sono: 'com_sono', olhos_fechados: 'dormindo', vazio: 'olhar_vazio', possuido: 'sinistro',
  monstro: 'malvado', grito: 'grito', choro: 'choro', raiva: 'raiva', medo: 'medo', triste: 'triste', desconfiado: 'desconfiado',
};
const CAMADAS = ['olhos', 'bocas', 'sobrancelhas', 'extras', 'pelos'];
const OLHOS_SEM_PISCAR = new Set(['fechado', 'feliz_fechado', 'x', 'vazio', 'fundo', 'em_branco', 'piscando_esq', 'piscando_dir', 'coracoes']);

class RostoR6 {
  constructor(dono, cfg) {
    this.dono = dono; this.cfg = cfg;
    this.S = cfg.rostoS || 512; this.c = canvas(this.S, this.S); this.g = this.c.getContext('2d');
    this.tex = texDe(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.texE = this.tex; this._chave = null;
    this._tmp = canvas(this.S, this.S); this._tg = this._tmp.getContext('2d');
  }
  partes(nome) {
    const J = ATLAS && ATLAS.json;
    let base = typeof nome === 'object' && nome ? (nome.base || 'normal') : (nome || 'normal');
    if (J && !J.expressoes[base]) base = SINONIMOS[base] || 'normal';
    const p = (J && J.expressoes[base]) ? [...J.expressoes[base]] : ['normal', 'sorriso', 'nenhuma', 'nenhum'];
    if (typeof nome === 'object' && nome) { if (nome.olhos) p[0] = nome.olhos; if (nome.boca) p[1] = nome.boca; if (nome.sobr) p[2] = nome.sobr; if (nome.extra) p[3] = nome.extra; }
    return p;
  }
  _celula(camada, nome) {
    const J = ATLAS.json; const idx = J.camadas[camada] ? J.camadas[camada][nome] : undefined;
    if (idx === undefined || idx < 0) return null;
    const img = ATLAS.img[camada]; if (!img || !img.width) return null;
    const n = J.grades[camada]; const cel = img.width / n;
    return { img, sx: (idx % n) * cel, sy: Math.floor(idx / n) * cel, cel };
  }
  _desenhar(camada, nome, cor) {
    const c = this._celula(camada, nome); if (!c) return;
    if (!cor) { this.g.drawImage(c.img, c.sx, c.sy, c.cel, c.cel, 0, 0, this.S, this.S); return; }
    const t = this._tg; t.clearRect(0, 0, this.S, this.S); t.globalCompositeOperation = 'source-over';
    t.drawImage(c.img, c.sx, c.sy, c.cel, c.cel, 0, 0, this.S, this.S);
    t.globalCompositeOperation = 'source-atop'; t.globalAlpha = 0.85; t.fillStyle = cor; t.fillRect(0, 0, this.S, this.S); t.globalAlpha = 1;
    t.globalCompositeOperation = 'source-over'; this.g.drawImage(this._tmp, 0, 0);
  }
  desenhar(ex) {
    if (this.cfg.rostoFn) { if (!this._feito) { this._feito = true; this.g.clearRect(0, 0, this.S, this.S); this.cfg.rostoFn(this.g, this.S); this.tex.needsUpdate = true; } return; } // rosto desenhado à mão (foto de perfil, capa)
    const nome = this.dono._nomeExpr || 'normal';
    let [olhos, boca, sobr, extra] = this.partes(nome);
    if (ex.piscar > 0.5 && !OLHOS_SEM_PISCAR.has(olhos)) olhos = 'fechado';
    else if (olhos === 'normal' || olhos === 'redondo') { // o olhar (a sobra que o pescoço não fez) vira o olho de lado
      if (ex.olhoX > 0.6) olhos = 'olhando_dir'; else if (ex.olhoX < -0.6) olhos = 'olhando_esq';
      else if (ex.olhoY > 0.65) olhos = 'olhando_cima'; else if (ex.olhoY < -0.65) olhos = 'olhando_baixo';
    }
    const b = ex.boca;
    if (b && b.abre > 0.06) boca = ({ A: 'fala_a', E: 'fala_e', I: 'fala_e', O: 'fala_o', U: 'fala_o', M: 'fala_m', F: 'fala_m', C: 'fala_e' })[b.forma] || (b.abre > 0.5 ? 'fala_a' : 'fala_e');
    const pelos = this.cfg.barba || null, corPelo = this.cfg.corBarba || (this.cfg.cabelo && this.cfg.cabelo.cor) || '#3a2a20';
    const chave = [olhos, boca, sobr, extra, pelos].join('|');
    if (chave === this._chave) return;
    this._chave = chave;
    const g = this.g; g.clearRect(0, 0, this.S, this.S);
    if (!ATLAS || !ATLAS.json) { this._simples(olhos, boca); this.tex.needsUpdate = true; return; }
    const J = ATLAS.json, baixo = new Set(J.extras_baixo || []);
    if (extra && extra !== 'nenhum' && baixo.has(extra)) this._desenhar('extras', extra);
    this._desenhar('olhos', olhos);
    if (sobr && sobr !== 'nenhuma') this._desenhar('sobrancelhas', sobr);
    this._desenhar('bocas', boca);
    if (pelos) {
      const est = (J.estilos_pelo || {})[pelos] || pelos;
      for (const p of String(est).split('+')) this._desenhar('pelos', p, corPelo);
    }
    if (extra && extra !== 'nenhum' && !baixo.has(extra)) this._desenhar('extras', extra);
    this.tex.needsUpdate = true;
  }
  _simples(olhos, boca) { // sem o acervo: rosto mínimo desenhado
    const g = this.g, S = this.S; g.fillStyle = '#16120f';
    const fech = olhos === 'fechado' || olhos === 'feliz_fechado';
    for (const s of [-1, 1]) { g.beginPath(); if (fech) g.fillRect(S / 2 + s * S * 0.16 - S * 0.05, S * 0.42, S * 0.1, S * 0.02); else g.ellipse(S / 2 + s * S * 0.16, S * 0.42, S * 0.035, S * 0.06, 0, 0, Math.PI * 2); g.fill(); }
    g.lineWidth = S * 0.025; g.strokeStyle = '#16120f'; g.beginPath();
    if (/fala|o_grande|grito|^o$/.test(boca)) { g.ellipse(S / 2, S * 0.64, S * 0.06, S * 0.05, 0, 0, Math.PI * 2); g.fill(); } else { g.arc(S / 2, S * 0.56, S * 0.12, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); }
  }
}

// ---------------------------------------------------------------- texturas de roupa (canvas)
function texEstampa(roupa) {
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d');
  const cor = roupa.cor || '#d9534f', c2 = roupa.cor2 || '#ffffff';
  g.fillStyle = cor; g.fillRect(0, 0, W, H);
  const e = roupa.estampa;
  if (e === 'listras') { g.fillStyle = c2; for (let y = 18; y < H; y += 46) g.fillRect(0, y, W, 18); }
  else if (e === 'raio') { g.fillStyle = c2; g.beginPath(); g.moveTo(150, 30); g.lineTo(88, 136); g.lineTo(128, 136); g.lineTo(100, 228); g.lineTo(176, 110); g.lineTo(134, 110); g.lineTo(166, 30); g.closePath(); g.fill(); }
  else if (e === 'estrela') { g.fillStyle = c2; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 40 : 92, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(128 + Math.cos(a) * r, 132 + Math.sin(a) * r); } g.closePath(); g.fill(); }
  else if (e === 'faixa') { g.fillStyle = c2; g.save(); g.translate(128, 128); g.rotate(-0.7); g.fillRect(-200, -22, 400, 44); g.restore(); }
  else if (e === 'xadrez') { g.globalAlpha = 0.45; g.fillStyle = c2; for (let x = 0; x < W; x += 64) g.fillRect(x, 0, 26, H); for (let y = 0; y < H; y += 64) g.fillRect(0, y, W, 26); g.globalAlpha = 1; }
  else if (e === 'numero' || e === 'texto') {
    const t = String(roupa.texto || (e === 'numero' ? '7' : 'R')); g.fillStyle = c2; g.textAlign = 'center'; g.textBaseline = 'middle';
    let tam = 170; g.font = `900 ${tam}px Montserrat`; while (g.measureText(t).width > 220 && tam > 30) { tam -= 8; g.font = `900 ${tam}px Montserrat`; }
    g.fillText(t, 128, 136);
  }
  if (roupa.gola !== false) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.moveTo(92, 0); g.lineTo(128, 34); g.lineTo(164, 0); g.closePath(); g.fill(); }
  return texDe(c);
}
function texChapa(cor, semente = 7) { // pele de monstro: placas, rebites e manchas
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = sorteio(semente);
  const base = new THREE.Color(cor);
  g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) { const k = 0.8 + r() * 0.35; g.fillStyle = '#' + base.clone().multiplyScalar(k).getHexString(); g.globalAlpha = 0.35; g.fillRect(r() * S, r() * S, 8 + r() * 40, 8 + r() * 40); }
  g.globalAlpha = 1; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
  for (let y = 0; y <= S; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  for (let x = 0; x <= S; x += 85) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,0.25)'; for (let y = 8; y < S; y += 64) for (let x = 8; x < S; x += 21) { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); }
  return texDe(c, [1, 1]);
}

// ---------------------------------------------------------------- o boneco
export class R6 extends Personagem {
  _dims() {
    const u = 0.3 * (this.cfg.esc ?? this.cfg.escala ?? 1);
    const pk = this.cfg.pernas || 1, ck = this.cfg.cabecaK || 1, bk = this.cfg.bracos || 1;
    return { u, cabeca: [1.2 * ck, 1.15 * ck, 1.15 * ck], tronco: [2, 2, 1], braco: 0.95 * bk, antebraco: 0.72 * bk, coxa: 1.0 * pk, canela: 0.85 * pk, tornozelo: 0.15 };
  }
  _montar() {
    const c = this.cfg, roupa = c.roupa || {}, D = this._dims(), u = D.u;
    this.u = u; this._escala = u / 0.3;
    const sombra = c.estado === 'sombra';
    const pele = sombra ? '#0b0910' : (c.pele || '#f1c99b');
    this.corPele = pele;
    const [hw, hh, hd] = D.cabeca.map((k) => k * u), [tw, th, td] = D.tronco.map((k) => k * u);
    const R = (hh / 2 + 0.05 * u) / 0.92;
    this.d = { R, pescoco: 0.05 * u, tronco: th, largTronco: tw, profTronco: td, largOmbro: tw + u, braco: D.braco * u, antebraco: D.antebraco * u, mao: 1,
      largQuadril: tw / 2, coxa: D.coxa * u, canela: D.canela * u, tornozelo: D.tornozelo * u, rBraco: 0.5 * u, rPerna: 0.5 * u, pe: u };
    const d = this.d;
    const M = (cor, op = {}) => this._mat(sombra ? '#08070c' : cor, { borda: 0.16, bordaCor: sombra ? '#3b3f7a' : '#a9b8ff', ...op });
    const mPele = M(pele, { rampa: 'pele', bordaCor: '#ffc7a8' }); this.mPele = mPele;
    const mCamisa = roupa.estampa && !sombra ? this._mat(CINE.ativo ? '#ffffff' : roupa.cor || '#d9534f', { mapa: texEstampa(roupa), borda: 0.16 }) : M(roupa.cor || '#d9534f');
    const total = !sombra && mapaTotal(roupa.total), mCamisaLisa = total ? this._mat('#ffffff', { mapa: total, borda: 0.16 }) : M(roupa.cor || '#d9534f'); // total: estampa no corpo todo
    const mManga = roupa.corManga ? M(roupa.corManga) : mCamisaLisa;
    const mCalca = M(roupa.calca || '#2f4a8a'), mSapato = M(roupa.sapato || '#24222a', { borda: 0.08 });
    const idT = novaId(), idP = novaId();
    this.alturaQuadril = d.coxa + d.canela + d.tornozelo;
    const Q = this._j('quadril', this.raiz, [0, this.alturaQuadril, 0]);
    const Co = this._j('coluna', Q, [0, th * 0.08, 0]);
    const Pe = this._j('peito', Co, [0, th * 0.42, 0]);
    const Pc = this._j('pescoco', Pe, [0, th * 0.5, 0]);
    const Cb = this._j('cabeca', Pc, [0, d.pescoco, 0]);
    // tronco (bloco) + estampa só na frente
    this._m(caixa(tw, th, td, 0.05 * u), roupa.estampa || total ? mCamisaLisa : mCamisa, Pe, [0, 0, 0], { id: idT });
    if (roupa.estampa && !sombra) this._m(new THREE.PlaneGeometry(tw * 0.98, th * 0.98), mCamisa, Pe, [0, 0, td / 2 + 0.002], { id: idT });
    // cabeça (bloco arredondado) e rosto
    const hc = hh / 2 + 0.05 * u; this.centroCabeca = new THREE.Vector3(0, hc, 0); this._hc = hc; this._hd = hd; this._hw = hw; this._hh = hh;
    this._m(caixa(hw, hh, hd, 0.22 * u), mPele, Cb, [0, hc, 0], { id: idP });
    this._m(cilindro(0.32 * u, 0.36 * u, 0.2 * u, 16), mPele, Pc, [0, 0.02 * u, 0], { id: idP });
    if (!this._semRostoPNG) {
      this.rosto = new RostoR6(this, c);
      const mR = matLuz({ map: this.rosto.tex, transparent: true, gradientMap: RAMPAS.pele, emissive: new THREE.Color('#ffffff'), emissiveMap: this.rosto.tex,
        emissiveIntensity: c.brilhoOlhos ?? (sombra ? 2.2 : 0.12), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const dec = this._m(new THREE.PlaneGeometry(hw * 0.96, hh * 0.96), mR, Cb, [0, hc, hd / 2 + 0.003], { semTraco: true, sombra: false });
      dec.renderOrder = 2; this.decalRosto = dec;
    } else this.rosto = { desenhar() {} };
    this._cabeloR6(Cb, c.cabelo || {}, sombra);
    // braços: bloco de cima (manga), de baixo (manga longa ou pele) e a mão (pele)
    const manga = roupa.manga || 'curta';
    for (const s of ['E', 'D']) {
      const sx = s === 'E' ? 1 : -1;
      const O = this._j('ombro' + s, Pe, [sx * (tw / 2 + 0.5 * u), th * 0.5 - 0.15 * u, 0]);
      const B = this._j('braco' + s, O, [0, 0, 0]);
      const A = this._j('antebraco' + s, B, [0, -d.braco, 0]);
      const Mo = this._j('mao' + s, A, [0, -d.antebraco, 0]); Mo.userData.k = 1;
      const idB = novaId();
      this._m(caixa(u, 0.15 * u + d.braco, u, 0.06 * u), mManga, B, [0, (0.15 * u - d.braco) / 2, 0], { id: idB });
      this._m(caixa(0.98 * u, d.antebraco + 0.02 * u, 0.98 * u, 0.06 * u), manga === 'longa' ? mManga : mPele, A, [0, (0.02 * u - d.antebraco) / 2, 0], { id: idB });
      this._m(caixa(0.96 * u, 0.24 * u, 0.96 * u, 0.07 * u), mPele, Mo, [0, -0.09 * u, 0], { id: idB });
      this.J['dedos' + s] = [0, 1, 2, 3].map(() => { const b = new THREE.Object3D(), p2 = new THREE.Object3D(); b.add(p2); Mo.add(b); return { b, p2 }; });
      this.J['polegar' + s] = new THREE.Object3D(); Mo.add(this.J['polegar' + s]);
    }
    // pernas: coxa e canela (calça; bermuda = canela de pele) e o tênis
    const bermuda = roupa.calcaTipo === 'shorts' || roupa.calcaTipo === 'bermuda';
    for (const s of ['E', 'D']) {
      const sx = s === 'E' ? 1 : -1;
      const C1 = this._j('coxa' + s, Q, [sx * 0.5 * u, 0, 0]);
      const C2 = this._j('canela' + s, C1, [0, -d.coxa, 0]);
      const P = this._j('pe' + s, C2, [0, -d.canela, 0]);
      const idL = novaId();
      this._m(caixa(0.99 * u, d.coxa + 0.04 * u, 0.99 * u, 0.06 * u), mCalca, C1, [0, (0.04 * u - d.coxa) / 2, 0], { id: idL });
      this._m(caixa(0.97 * u, d.canela + 0.02 * u, 0.97 * u, 0.06 * u), bermuda ? mPele : mCalca, C2, [0, (0.02 * u - d.canela) / 2, 0], { id: idL });
      this._m(caixa(1.02 * u, 0.28 * u, 1.18 * u, 0.08 * u), mSapato, P, [0, -d.tornozelo + 0.14 * u, 0.07 * u], { id: idL });
    }
    roupaExtra(this, roupa, sombra);
    for (const a of [].concat(c.adereco || [])) this._aderecoR6(typeof a === 'string' ? { tipo: a } : a, Cb, Pe, sombra);
  }

  _cabeloR6(Cb, cab, sombra) {
    const est = cab.estilo || 'curto'; if (est === 'careca' || est === 'nenhum') return;
    if (CABELOS.has(est)) return cabeloExtra(this, Cb, cab, sombra);
    const u = this.u, hw = this._hw, hh = this._hh, hd = this._hd, hc = this._hc;
    const m = this._mat(sombra ? '#08070c' : (cab.cor || '#3a2418'), { borda: 0.12 }), id = novaId();
    const topo = hc + hh / 2;
    const B = (w, h, dd, x, y, z, rot) => this._m(caixa(w, h, dd, Math.min(w, h, dd) * 0.18), m, Cb, [x, y, z], { id, rot });
    B(hw * 1.08, 0.26 * u, hd * 1.08, 0, topo + 0.06 * u, 0);                                   // tampa
    B(hw * 1.08, hh * 0.62, 0.2 * u, 0, topo - hh * 0.28, -hd / 2 - 0.06 * u);                  // nuca
    for (const s of [-1, 1]) B(0.16 * u, hh * 0.42, hd * 0.9, s * (hw / 2 + 0.05 * u), topo - hh * 0.18, -0.04 * u); // lados (costeleta)
    if (est === 'franja' || est === 'longo' || est === 'chanel') B(hw * 1.04, 0.22 * u, 0.16 * u, 0, topo - 0.1 * u, hd / 2 + 0.04 * u, [0.12, 0, 0]);
    if (est === 'espetado') { const r = sorteio(this.semente); for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * hw * 0.9, z = (r() - 0.5) * hd * 0.8; const k = this._m(cone(0.22 * u, (0.45 + r() * 0.3) * u, 4), m, Cb, [x, topo + 0.32 * u, z], { id }); k.rotation.set((r() - 0.5) * 0.5, Math.PI / 4, (r() - 0.5) * 0.5); } }
    if (est === 'moicano') for (let i = 0; i < 4; i++) B(0.24 * u, 0.4 * u, 0.3 * u, 0, topo + 0.3 * u, (0.4 - i * 0.27) * hd);
    if (est === 'longo') { B(hw * 1.06, hh * 1.25, 0.22 * u, 0, topo - hh * 0.75, -hd / 2 - 0.08 * u); for (const s of [-1, 1]) B(0.2 * u, hh * 0.95, hd * 0.6, s * (hw / 2 + 0.07 * u), topo - hh * 0.55, -0.12 * u); }
    if (est === 'chanel') for (const s of [-1, 1]) B(0.2 * u, hh * 0.7, hd * 0.95, s * (hw / 2 + 0.07 * u), topo - hh * 0.38, 0);
    if (est === 'coque') this._m(caixa(0.55 * u, 0.45 * u, 0.55 * u, 0.12 * u), m, Cb, [0, topo + 0.3 * u, -hd * 0.22], { id });
    if (est === 'rabo') B(0.32 * u, 0.9 * u, 0.32 * u, 0, topo - 0.55 * u, -hd / 2 - 0.25 * u, [0.35, 0, 0]);
    if (est === 'cacheado') { const r = sorteio(this.semente + 3); for (let i = 0; i < 14; i++) this._m(caixa(0.36 * u, 0.36 * u, 0.36 * u, 0.1 * u), m, Cb, [(r() - 0.5) * hw * 1.05, topo + (r() * 0.25) * u, (r() - 0.5) * hd * 1.05], { id }); }
  }

  _aderecoR6(a, Cb, Pe, sombra) {
    const u = this.u, hw = this._hw, hh = this._hh, hd = this._hd, hc = this._hc, topo = hc + hh / 2;
    const m = (cor, op) => this._mat(sombra ? '#08070c' : cor, { borda: 0.12, ...(op || {}) }), id = novaId();
    if (a.tipo === 'bone') { const mm = m(a.cor || '#c0392b'); this._m(caixa(hw * 1.1, 0.34 * u, hd * 1.1, 0.12 * u), mm, Cb, [0, topo + 0.12 * u, 0], { id }); this._m(caixa(hw * 0.95, 0.07 * u, 0.55 * u, 0.03 * u), mm, Cb, [0, topo - 0.02 * u, hd / 2 + 0.25 * u], { id }); }
    if (a.tipo === 'touca') this._m(caixa(hw * 1.1, 0.5 * u, hd * 1.1, 0.2 * u), m(a.cor || '#2e86de'), Cb, [0, topo + 0.08 * u, 0], { id });
    if (a.tipo === 'coroa') { const mm = m(a.cor || '#f1c40f', { emissivo: '#5a4400' }); this._m(cilindro(0.48 * u, 0.48 * u, 0.3 * u, 8, true), mm, Cb, [0, topo + 0.25 * u, 0], { id }); for (let i = 0; i < 5; i++) { const ang = i / 5 * Math.PI * 2; this._m(cone(0.1 * u, 0.25 * u, 4), mm, Cb, [Math.sin(ang) * 0.45 * u, topo + 0.5 * u, Math.cos(ang) * 0.45 * u], { id }); } }
    if (a.tipo === 'oculos') { const mm = m(a.cor || '#141414'); this._m(caixa(hw * 0.9, 0.08 * u, 0.06 * u, 0.02 * u), mm, Cb, [0, hc + 0.12 * u, hd / 2 + 0.05 * u], { id }); for (const s of [-1, 1]) this._m(caixa(0.36 * u, 0.26 * u, 0.04 * u, 0.04 * u), m(a.lente || '#7fb3d5', { transp: true, opac: 0.55 }), Cb, [s * 0.24 * u, hc + 0.06 * u, hd / 2 + 0.06 * u], { id, semTraco: true }); }
    if (a.tipo === 'oculos_redondo') oculosRedondo(this, a, Cb, m);
    if (a.tipo === 'brinco') for (const s of [-1, 1]) this._m(esfera(0.07 * u, 14, 10), m(a.cor || '#ffd24a', { rug: 0.25, metal: 0.7 }), Cb, [s * (hw / 2 + 0.04 * u), hc - 0.2 * u, 0.12 * u], { id });
    if (a.tipo === 'barbona') { const mm = m(a.cor || '#8d857c', { rug: 0.95 }), r = sorteio(9); for (let i = 0; i < 26; i++) { const k = i / 26, w = 0.95 - k * 0.6, b = 0.26 * u; this._m(caixa(b, b * 1.25, b * 0.8, b * 0.3), mm, Cb, [(r() - 0.5) * w * hw * 0.95, hc - (0.42 + k * 0.95) * u, hd / 2 + (0.06 + r() * 0.1) * u], { id, rot: [0, 0, (r() - 0.5) * 0.4] }); } for (const s of [-1, 1]) this._m(caixa(0.14 * u, 0.7 * u, 0.4 * u, 0.06 * u), mm, Cb, [s * (hw / 2 + 0.03 * u), hc - 0.25 * u, hd * 0.22], { id }); }
    if (a.tipo === 'bigode') { const mm = m(a.cor || '#3b2a20', { rug: 0.9 }); for (const s of [-1, 1]) { this._m(caixa(0.32 * u, 0.15 * u, 0.12 * u, 0.055 * u), mm, Cb, [s * 0.13 * u, hc + (a.y ?? -0.13) * u, hd / 2 + 0.05 * u], { id, rot: [0, 0, s * -0.2] }); this._m(caixa(0.14 * u, 0.1 * u, 0.09 * u, 0.04 * u), mm, Cb, [s * 0.29 * u, hc + ((a.y ?? -0.13) - 0.055) * u, hd / 2 + 0.04 * u], { id, rot: [0, 0, s * -0.5] }); } }
    if (a.tipo === 'fone') { const mm = m(a.cor || '#222'); this._m(caixa(hw * 1.18, 0.12 * u, 0.16 * u, 0.04 * u), mm, Cb, [0, topo + 0.08 * u, 0], { id }); for (const s of [-1, 1]) this._m(caixa(0.18 * u, 0.42 * u, 0.42 * u, 0.08 * u), mm, Cb, [s * (hw / 2 + 0.1 * u), hc, 0], { id }); }
    if (a.tipo === 'mochila') this._m(caixa(1.5 * u, 1.6 * u, 0.6 * u, 0.15 * u), m(a.cor || '#16a085'), Pe, [0, -0.05 * u, -this.d.profTronco / 2 - 0.3 * u], { id });
  }

  // pontos úteis em mundo (cabeça, olhos, boca, mãos...)
  ponto(nome) {
    const J = this.J, u = this.u, hc = this._hc, hd = this._hd;
    this.raiz.updateMatrixWorld(true);
    if (nome === 'cabeca' || nome === 'rosto') return J.cabeca.localToWorld(new THREE.Vector3(0, hc, 0));
    if (nome === 'olhos' || nome === 'olho') return J.cabeca.localToWorld(new THREE.Vector3(0, hc + 0.1 * u, hd / 2));
    if (nome === 'boca') return J.cabeca.localToWorld(new THREE.Vector3(0, hc - 0.25 * u, hd / 2));
    if (nome === 'maoE' || nome === 'maoD') return J[nome].localToWorld(new THREE.Vector3(0, -0.12 * u, 0));
    return super.ponto(nome);
  }
  raioCabeca() { return 0.62 * this.u; }
  aplicar(e) { this._nomeExpr = e.exprNome || 'normal'; super.aplicar(e); }
}

// ---------------------------------------------------------------- monstro gigante (genérico, de blocos)
export class Monstro extends R6 {
  _dims() {
    const u = 0.3 * (this.cfg.escala ?? 4);
    return { u, cabeca: [1.7, 1.35, 1.5], tronco: [2.8, 2.5, 1.5], braco: 1.45, antebraco: 1.35, coxa: 1.15, canela: 1.05, tornozelo: 0.15 };
  }
  _montar() {
    this._semRostoPNG = true;
    const mc = this.cfg.monstro || {};
    const cor = mc.cor || '#3a2d4f', cor2 = mc.cor2 || '#5b4a73', corOlho = mc.olhos || '#ff3b30';
    this.cfg = { ...this.cfg, pele: cor, roupa: { cor: cor2, calca: cor, sapato: '#1b1622', manga: 'longa', ...(this.cfg.roupa || {}) }, cabelo: { estilo: 'careca' } };
    super._montar();
    const u = this.u, d = this.d, J = this.J;
    const tex = texChapa(cor, hashStr(this.id) % 97 + 1);
    const mPele = this._mat(cor, { mapa: tex, borda: 0.2, bordaCor: '#8b7bff' });
    for (const m of this.malhas) if (m.material === this.mPele) m.material = mPele;
    this.mPele = mPele;
    const mOsso = this._mat(mc.osso || '#e8dcc0', { borda: 0.3, bordaCor: '#fff6d8' }), id = novaId();
    const hc = this._hc, hw = this._hw, hh = this._hh, hd = this._hd, Cb = J.cabeca;
    // sobrancelha de pedra, olhos fundos acesos, mandíbula articulada com dentes
    this._m(caixa(hw * 1.04, 0.28 * u, 0.4 * u, 0.08 * u), this._mat(mc.cor2 || '#2a2038', { borda: 0.1 }), Cb, [0, hc + 0.2 * u, hd / 2 + 0.05 * u], { id, rot: [0.18, 0, 0] });
    this._olhos = [];
    const mOlho = basico({ cor: corOlho }); this._corOlho = new THREE.Color(corOlho); mOlho.color.copy(this._corOlho).multiplyScalar(3);
    for (const s of [-1, 1]) {
      this._m(caixa(0.42 * u, 0.26 * u, 0.12 * u, 0.04 * u), this._mat('#09070d', { borda: 0 }), Cb, [s * 0.38 * u, hc + 0.02 * u, hd / 2 + 0.005 * u], { id });
      const o = this._m(caixa(0.3 * u, 0.15 * u, 0.06 * u, 0.03 * u), mOlho, Cb, [s * 0.38 * u, hc + 0.02 * u, hd / 2 + 0.05 * u], { id, semTraco: true, sombra: false });
      this._olhos.push(o);
    }
    this._mOlho = mOlho;
    const Jaw = new THREE.Object3D(); Jaw.position.set(0, hc - hh * 0.32, -hd * 0.1); Cb.add(Jaw); this._mandibula = Jaw;
    this._m(caixa(hw * 0.92, 0.32 * u, hd * 0.95, 0.08 * u), mPele, Jaw, [0, -0.12 * u, hd * 0.1], { id });
    this._m(caixa(hw * 0.8, 0.12 * u, 0.5 * u, 0.02 * u), this._mat('#3a0610', { borda: 0 }), Cb, [0, hc - hh * 0.3, hd / 2 - 0.2 * u], { id, semTraco: true });
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * hw * 0.12;
      this._m(cone(0.07 * u, 0.2 * u, 4), mOsso, Cb, [x, hc - hh * 0.25, hd / 2 + 0.02 * u], { id, rot: [Math.PI, 0, 0] });
      this._m(cone(0.07 * u, 0.2 * u, 4), mOsso, Jaw, [x, 0.06 * u, hd * 0.55], { id });
    }
    if (mc.chifres !== false) for (const s of [-1, 1]) { const k = this._m(cone(0.18 * u, 0.9 * u, 6), mOsso, Cb, [s * hw * 0.42, hc + hh * 0.62, -0.05 * u], { id }); k.rotation.set(-0.35, 0, -s * 0.45); }
    if (mc.orelhas) for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * hw * 0.47, hc + 0.05 * u, -0.05 * u); g.rotation.set(0, -s * 0.5, -s * 0.35); Cb.add(g); this._m(caixa(0.62 * u, 0.85 * u, 0.2 * u, 0.09 * u), mPele, g, [s * 0.26 * u, 0.1 * u, 0], { id }); this._m(caixa(0.4 * u, 0.58 * u, 0.1 * u, 0.05 * u), this._mat(mc.cor2 || '#2a2038', { borda: 0.05 }), g, [s * 0.26 * u, 0.1 * u, 0.08 * u], { id }); }
    if (mc.trajes) { // gigante de história: suspensório, remendos costurados, cinto de corda com sapatos pendurados
      const Pe = J.peito, z = d.profTronco / 2, mS = this._mat('#3a2a1c', { borda: 0.05 }), mF = this._mat('#c9a35a', { borda: 0.05 }), mL = this._mat('#d9cdb0', { borda: 0 }), P = (g, m, x, y, w, rz = 0) => this._m(g, m, Pe, [x * u, y * u, w], { id, rot: [0, 0, rz] });
      for (const s of [-1, 1]) { P(caixa(0.3 * u, 2.5 * u, 0.09 * u, 0.03 * u), mS, s * 0.72, 0, z + 0.03 * u, -s * 0.07); P(caixa(0.3 * u, 2.5 * u, 0.09 * u, 0.03 * u), mS, s * 0.6, 0, -z - 0.03 * u, s * 0.12); P(cilindro(0.17 * u, 0.17 * u, 0.08 * u, 16), mF, s * 0.8, -0.72, z + 0.11 * u).rotation.set(Math.PI / 2, 0, 0); }
      for (const [x, y, w, h, c, rz] of [[0.05, 0.45, 0.62, 0.55, '#8c4a3a', 0.12], [-1.12, -0.35, 0.42, 0.5, '#4f6b52', -0.1], [1.12, 0.62, 0.4, 0.44, '#8a7440', 0.16]]) { P(caixa(w * u, h * u, 0.05 * u, 0.02 * u), this._mat(c, { borda: 0.05 }), x, y, z + 0.02 * u, rz); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) { const k = (i - 1.5) * w * 0.25, yy = q * h * 0.5, co = Math.cos(rz), se = Math.sin(rz); P(caixa(0.03 * u, 0.12 * u, 0.02 * u), mL, x + k * co - yy * se, y + k * se + yy * co, z + 0.055 * u, rz); } }
      for (const q of [-1, 1]) P(caixa(2.92 * u, 0.2 * u, 0.12 * u, 0.05 * u), mF, 0, -1.12, q * (z + 0.03 * u)); for (const s of [-1, 1]) this._m(caixa(0.12 * u, 0.2 * u, 1.6 * u, 0.05 * u), mF, Pe, [s * 1.42 * u, -1.12 * u, 0], { id });
      ['#c9443a', '#e8e2d2', '#3f6f9a', '#d8a23a', '#6a4a86'].forEach((c, i) => { const x = -1.05 + i * 0.52, m = this._mat(c, { borda: 0.05 }), y = -1.42 - (i % 2) * 0.1; P(caixa(0.025 * u, 0.3 * u, 0.025 * u), mL, x, y + 0.16, z + 0.12 * u); const g = new THREE.Group(); g.position.set(x * u, y * u, z + 0.14 * u); g.rotation.set(0.25, 0, (i % 2 ? 1 : -1) * 0.15); Pe.add(g); this._m(caixa(0.2 * u, 0.36 * u, 0.13 * u, 0.05 * u), m, g, [0, -0.12 * u, 0], { id }); this._m(caixa(0.18 * u, 0.15 * u, 0.2 * u, 0.04 * u), m, g, [0, 0.03 * u, 0.06 * u], { id }); this._m(caixa(0.22 * u, 0.4 * u, 0.04 * u, 0.015 * u), mL, g, [0, -0.12 * u, -0.08 * u], { id }); });
    }
    if (mc.espinhos !== false) for (let i = 0; i < 5; i++) { const k = this._m(cone(0.2 * u, (0.7 - i * 0.06) * u, 5), mOsso, J.peito, [0, d.tronco * (0.42 - i * 0.2), -d.profTronco / 2 - 0.15 * u], { id }); k.rotation.set(-1.25, 0, 0); }
    if (mc.garras !== false) for (const s of ['E', 'D']) for (let i = 0; i < 3; i++) { const g = this._m(cone(0.07 * u, 0.32 * u, 4), mOsso, J['mao' + s], [(i - 1) * 0.3 * u, -0.32 * u, 0.25 * u], { id }); g.rotation.set(Math.PI * 0.92, 0, 0); }
    this._halo = new THREE.PointLight(corOlho, 0, 6 * u / 1.2, 2); this._halo.position.set(0, hc, hd / 2 + 0.6 * u); Cb.add(this._halo);
  }
  ponto(nome) {
    if (nome === 'boca') return this.J.cabeca.localToWorld(new THREE.Vector3(0, this._hc - this._hh * 0.32, this._hd / 2));
    return super.ponto(nome);
  }
  raioCabeca() { return 0.85 * this.u; }
  aplicar(e) {
    super.aplicar(e);
    const n = String((typeof e.exprNome === 'object' && e.exprNome ? e.exprNome.base : e.exprNome) || 'normal');
    const ex = e.expr || {};
    const grita = /grito|furioso|raiva|rosnando|malvado|revoltado|monstro|possuido/.test(n);
    const fala = e.boca ? e.boca.abre : 0;
    const abre = clamp(Math.max(ex.bAbre || 0, fala * 0.9, grita ? 0.85 : 0.05) + (e.canais && Number.isFinite(e.canais.boca) ? e.canais.boca : 0));
    this._mandibula.rotation.x = abre * 38 * RAD;
    const apaga = /dormindo|fechado|desmaiado|sono/.test(n) || (e.canais && e.canais.olhos === 0);
    const k = apaga ? 0.02 : clamp((e.canais && Number.isFinite(e.canais.olhos)) ? e.canais.olhos : (grita ? 1.4 : 1), 0, 2);
    this._mOlho.color.copy(this._corOlho).multiplyScalar(0.2 + 2.8 * k);
    this._halo.intensity = 0.9 * k * this._escala;
    this.raiz.updateMatrixWorld(true);
  }
}
