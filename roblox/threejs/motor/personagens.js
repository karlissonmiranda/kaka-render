// personagens.js — gente por código: esqueleto rígido (sem skinning: nada de pescoço esticando), proporção cartoon,
// cabelo, roupa e adereços procedurais, poses com limites de articulação, IK de dois ossos, olhar, ciclos (andar, correr, rastejar),
// respiração, tremor e o rosto desenhado (rostos.js).
import * as THREE from 'three';
import { malha, mesmaId, novaId, esfera, capsula, cilindro, toro, caixa, torno, tubo, CAMADA } from './geo.js';
import { toon, canvas, texDe, RAMPAS } from './toon.js';
import { Rosto, EXPRESSOES, misturaExpr } from './rostos.js';
import { clamp, lerp, RAD, fbm1, ruido1, easeDe, inv, sorteio, hashStr } from './util.js';

// ---------- proporções (metros) ----------
export const CORPOS = {
  crianca:     { R: 0.168, pescoco: 0.035, tronco: 0.33, largTronco: 0.29, profTronco: 0.2, largOmbro: 0.31, braco: 0.18, antebraco: 0.165, mao: 1.15, largQuadril: 0.15, coxa: 0.25, canela: 0.24, tornozelo: 0.05, rBraco: 0.036, rPerna: 0.046, pe: 0.155 },
  adolescente: { R: 0.165, pescoco: 0.05, tronco: 0.44, largTronco: 0.35, profTronco: 0.23, largOmbro: 0.39, braco: 0.25, antebraco: 0.23, mao: 1.25, largQuadril: 0.19, coxa: 0.36, canela: 0.35, tornozelo: 0.06, rBraco: 0.042, rPerna: 0.056, pe: 0.21 },
  adulto:      { R: 0.17, pescoco: 0.06, tronco: 0.52, largTronco: 0.42, profTronco: 0.27, largOmbro: 0.46, braco: 0.29, antebraco: 0.26, mao: 1.4, largQuadril: 0.22, coxa: 0.41, canela: 0.39, tornozelo: 0.065, rBraco: 0.05, rPerna: 0.066, pe: 0.24 },
  idoso:       { R: 0.17, pescoco: 0.05, tronco: 0.5, largTronco: 0.44, profTronco: 0.3, largOmbro: 0.44, braco: 0.28, antebraco: 0.25, mao: 1.35, largQuadril: 0.23, coxa: 0.39, canela: 0.37, tornozelo: 0.06, rBraco: 0.05, rPerna: 0.064, pe: 0.23 },
  esguio:      { R: 0.13, pescoco: 0.12, tronco: 0.62, largTronco: 0.3, profTronco: 0.18, largOmbro: 0.4, braco: 0.52, antebraco: 0.5, mao: 2.1, largQuadril: 0.17, coxa: 0.62, canela: 0.6, tornozelo: 0.06, rBraco: 0.03, rPerna: 0.04, pe: 0.26 },
};
const LIMITES = { // graus [min,max] por eixo x,y,z (lado esquerdo; o direito espelha y e z)
  pescoco: [[-40, 40], [-60, 60], [-30, 30]], cabeca: [[-35, 30], [-50, 50], [-30, 30]],
  coluna: [[-30, 50], [-35, 35], [-25, 25]], peito: [[-25, 40], [-30, 30], [-20, 20]],
  braco: [[-185, 70], [-95, 95], [-35, 175]], antebraco: [[-155, 2], [-60, 60], [-10, 10]], mao: [[-70, 70], [-60, 60], [-40, 40]],
  coxa: [[-135, 45], [-45, 45], [-25, 75]], canela: [[0, 155], [-10, 10], [-5, 5]], pe: [[-45, 50], [-20, 20], [-15, 15]], ombro: [[-15, 15], [-20, 20], [-15, 25]],
};

// ---------- poses (graus, lado E; o D é espelhado salvo quando definido) ----------
const P = (o) => o;
export const POSES = {
  em_pe: P({ bracoE: [4, 0, 7], antebracoE: [-10, 0, 0], dedos: 0.35 }),
  em_pe_tenso: P({ coluna: [6, 0, 0], ombroE: [0, 0, 10], bracoE: [-8, 0, 3], antebracoE: [-38, 0, 0], coxaE: [-10, 0, 3], canelaE: [18, 0, 0], peE: [-8, 0, 0], dedos: 0.8, desce: 0.03 }),
  sentado: P({ coxaE: [-88, 0, 5], canelaE: [82, 0, 0], peE: [6, 0, 0], bracoE: [-22, 0, 9], antebracoE: [-42, 0, 0], maoE: [0, 0, 0], dedos: 0.3, coluna: [-4, 0, 0] }),
  sentado_tenso: P({ coxaE: [-90, 0, 3], canelaE: [86, 0, 0], coluna: [6, 0, 0], peito: [4, 0, 0], ombroE: [0, 0, 12], bracoE: [-30, 0, 4], antebracoE: [-55, 0, 0], dedos: 0.85 }),
  sentado_encolhido: P({ coxaE: [-128, 0, 6], canelaE: [138, 0, 0], peE: [20, 0, 0], coluna: [22, 0, 0], peito: [14, 0, 0], pescoco: [10, 0, 0], bracoE: [-62, 0, -6], antebracoE: [-95, 30, 0], dedos: 0.9 }),
  sentado_largado: P({ coxaE: [-80, 0, 9], canelaE: [70, 0, 0], coluna: [-12, 0, 0], peito: [-6, 0, 0], pescoco: [8, 0, 6], bracoE: [-8, 0, 12], antebracoE: [-20, 0, 0], dedos: 0.2 }),
  agachado: P({ coxaE: [-112, 0, 12], canelaE: [132, 0, 0], peE: [-18, 0, 0], coluna: [26, 0, 0], peito: [10, 0, 0], pescoco: [-14, 0, 0], bracoE: [-40, 0, 10], antebracoE: [-70, 0, 0], dedos: 0.7, desce: 'agachado' }),
  deitado: P({ bracoE: [0, 0, 12], antebracoE: [-6, 0, 0], dedos: 0.3, deitado: true }),
  maos_na_boca: P({ bracoE: [-35, 0, -10], antebracoE: [-145, 0, 0], maoE: [-10, 0, 0], dedos: 0.1 }),
  abraco_proprio: P({ bracoE: [-48, 25, -20], antebracoE: [-110, 0, 0], dedos: 0.7, coluna: [8, 0, 0] }),
  bracos_abertos: P({ bracoE: [-20, 0, 70], antebracoE: [-15, 0, 0], dedos: 0.1 }),
  aponta: P({ bracoD: [-88, 6, -4], antebracoD: [-4, 0, 0], bracoE: [4, 0, 7], antebracoE: [-12, 0, 0], dedos: 0.35, apontaD: true }),
  shh: P({ bracoD: [-30, 20, -20], antebracoD: [-140, 0, 0], apontaD: true, bracoE: [4, 0, 7], antebracoE: [-12, 0, 0], dedos: 0.4 }),
  rastejando: P({ rastejar: true, dedos: 0.05 }),
  andando: P({ ciclo: 'andar', dedos: 0.4 }),
  correndo: P({ ciclo: 'correr', dedos: 0.7 }),
  dirigindo: P({ coxaE: [-80, 0, 6], canelaE: [70, 0, 0], peE: [10, 0, 0], bracoE: [-60, 0, 8], antebracoE: [-45, 0, 0], dedos: 0.8, coluna: [-6, 0, 0] }),
  olhando_tras: P({ coluna: [0, 25, 0], peito: [0, 30, 0], bracoE: [4, 0, 7], antebracoE: [-12, 0, 0], dedos: 0.4 }),
};
function espelha(pose) {
  const r = { ...pose };
  for (const k of Object.keys(pose)) {
    if (k.endsWith('E') && Array.isArray(pose[k])) { const d = k.slice(0, -1) + 'D'; if (!(d in pose)) { const [x, y, z] = pose[k]; r[d] = [x, -y, -z]; } }
  }
  return r;
}

// ---------- roupas e cabelo ----------
function texBolinhas(base, cor2) {
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, W, H); g.fillStyle = cor2;
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((i + (j % 2) * 0.5) * W / 6 + 10, j * H / 6 + 21, 11, 0, 7); g.fill(); }
  return texDe(c, [3, 3]);
}
function texTronco(op) {
  const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d');
  const base = op.cor || '#5a6fd0';
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  const esc = '#' + new THREE.Color(base).multiplyScalar(0.72).getHexString();
  const linha = '#' + new THREE.Color(base).multiplyScalar(0.45).getHexString();
  if (op.estampa === 'listras') { g.fillStyle = op.cor2 || '#c8404a'; const n = op.nListras || 14; for (let i = 0; i < n; i += 2) g.fillRect(0, (i / n) * H, W, H / n); }
  if (op.estampa === 'xadrez') { g.fillStyle = op.cor2 || '#2a2a50'; g.globalAlpha = 0.45; for (let i = 0; i < 10; i++) { g.fillRect(i * W / 10, 0, W / 30, H); g.fillRect(0, i * H / 10, W, H / 30); } g.globalAlpha = 1; }
  if (op.estampa === 'camuflado') manchasCamuflado(g, W, H, op);
  // frente em u=0.5 (torno começa nas costas)
  g.strokeStyle = linha; g.lineWidth = 4; g.lineCap = 'round';
  if (op.tipo === 'moletom') { // bolso canguru + cordões
    g.beginPath(); g.moveTo(W * 0.4, H * 0.62); g.lineTo(W * 0.6, H * 0.62); g.lineTo(W * 0.64, H * 0.82); g.lineTo(W * 0.36, H * 0.82); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(W * 0.475, H * 0.05); g.lineTo(W * 0.47, H * 0.2); g.moveTo(W * 0.525, H * 0.05); g.lineTo(W * 0.53, H * 0.2); g.lineWidth = 6;
    if (op.cordao) { g.save(); g.strokeStyle = op.cordao; g.lineWidth = 9; g.stroke(); g.fillStyle = op.cordao; for (const x of [0.47, 0.53]) { g.beginPath(); g.arc(W * x, H * 0.205, 7, 0, 7); g.fill(); } g.restore(); g.strokeStyle = linha; } else g.stroke();
  }
  if (op.tipo === 'jaqueta' || op.tipo === 'uniforme') { g.beginPath(); g.moveTo(W * 0.5, 0); g.lineTo(W * 0.5, H); g.stroke(); for (let i = 0; i < 4; i++) { g.fillStyle = linha; g.beginPath(); g.arc(W * 0.515, H * (0.2 + i * 0.18), 5, 0, 7); g.fill(); } }
  if (op.tipo === 'uniforme') { g.beginPath(); g.rect(W * 0.38, H * 0.25, W * 0.07, H * 0.06); g.rect(W * 0.55, H * 0.25, W * 0.07, H * 0.06); g.stroke(); }
  if (op.tipo === 'avental') { g.fillStyle = op.cor2 || '#1d1d24'; g.beginPath(); g.moveTo(W * 0.38, H * 0.0); g.lineTo(W * 0.62, H * 0.0); g.lineTo(W * 0.66, H); g.lineTo(W * 0.34, H); g.closePath(); g.fill(); }
  // uniforme escolar: faixa no peito (cor da escola) e brasão redondo com as iniciais no lado esquerdo do peito
  if (op.faixa) { g.fillStyle = op.faixa; g.fillRect(0, H * 0.36, W, H * 0.055); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, H * 0.36 + H * 0.055, W, H * 0.008); }
  if (op.logo) {
    const cx = W * 0.44, cy = H * 0.26, r = W * 0.036;
    g.fillStyle = op.corLogo || '#1f4fa0'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#f4f1e8'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#f4f1e8'; g.font = `800 ${Math.round(r * 0.78)}px Montserrat`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(op.logo).slice(0, 3), cx, cy + 1);
    g.textBaseline = 'alphabetic';
  }
  if (op.cracha) { g.fillStyle = '#f4f1e8'; g.fillRect(W * 0.555, H * 0.3, W * 0.08, H * 0.05); g.fillStyle = '#222'; g.font = '700 18px Montserrat'; g.textAlign = 'center'; g.fillText(op.cracha.slice(0, 6), W * 0.595, H * 0.338); }
  // dobras desenhadas nas laterais (o "traço de lápis" do estilo)
  g.strokeStyle = esc; g.lineWidth = 3; g.globalAlpha = 0.8;
  for (const u of [0.22, 0.78]) { g.beginPath(); g.moveTo(W * u, H * 0.55); g.quadraticCurveTo(W * (u + 0.03), H * 0.7, W * (u - 0.01), H * 0.86); g.stroke(); }
  g.beginPath(); g.moveTo(W * 0.44, H * 0.9); g.quadraticCurveTo(W * 0.5, H * 0.86, W * 0.56, H * 0.9); g.stroke();
  g.globalAlpha = 1;
  return texDe(c);
}
// camuflado: manchas orgânicas em 3 tons por cima da cor base — roupa.cores = [c2, c3, c4]
function manchasCamuflado(g, W, H, op = {}) {
  const r = sorteio(op.semente || 77), cores = op.cores || ['#3d4a2c', '#6b6a44', '#2a2a22'];
  for (let k = 0; k < cores.length; k++) {
    g.fillStyle = cores[k];
    const n = [26, 20, 14][k] || 16;
    for (let i = 0; i < n; i++) {
      const cx = r() * W, cy = r() * H, rx = W * (0.05 + r() * 0.07), ry = H * (0.03 + r() * 0.05), rot = r() * Math.PI;
      for (const dx of [-W, 0, W]) { // emenda horizontal (a manga e o tronco dão a volta)
        g.beginPath();
        for (let j = 0; j <= 14; j++) { const a = (j / 14) * Math.PI * 2, rr = 1 + 0.32 * Math.sin(a * 3 + i) + 0.18 * Math.sin(a * 5 + k * 2); const x = Math.cos(a) * rx * rr, y = Math.sin(a) * ry * rr; g.lineTo(cx + dx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)); }
        g.closePath(); g.fill();
      }
    }
  }
}
function texCamuflado(base, op = {}) {
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, W, H); manchasCamuflado(g, W, H, op);
  return texDe(c, op.rep || [1, 1]);
}
// cabelo: calota com recorte alfa (franja serrilhada) + fios desenhados; u=0.25 é a frente da esfera
function texCabelo(cor, estilo, semente) {
  const W = 1024, H = 512, c = canvas(W, H), g = c.getContext('2d');
  const r = sorteio(semente);
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lim = (u) => { // ângulo theta (0..1 = 0..180°) onde o cabelo termina; transições suaves (sem degrau na franja)
    const df = Math.min(Math.abs(u - 0.25), Math.abs(u - 1.25), Math.abs(u + 0.75)); // distância até a frente
    const wf = ss(0.2, 0.1, df); // peso da franja
    let base;
    if (estilo === 'coque' || estilo === 'rabo' || estilo === 'liso') base = 0.29 + df * 0.6 + ss(0.3, 0.45, df) * (df - 0.3) * 0.8;
    else if (estilo === 'chanel') base = 0.36 * wf + (0.5 + df * 0.45) * (1 - wf);
    else if (estilo === 'careca') base = 0.0;
    else if (estilo === 'grisalho') base = ss(0.14, 0.22, df) * (0.5 + Math.max(0, df - 0.18) * 0.5);
    else if (estilo === 'social') base = 0.245 + df * 0.6 + ss(0.24, 0.36, df) * (df - 0.24) * 0.55; // adulto: testa livre, sem franja
    else base = 0.3 + df * 0.58 + ss(0.26, 0.36, df) * (df - 0.26) * 0.5; // curto
    if (estilo === 'curto' || estilo === 'espetado') base += wf * (0.03 + 0.03 * Math.abs(Math.sin(u * Math.PI * 2 * 22 + 0.5))); // franja em pontas
    return Math.min(0.78, base);
  };
  const corC = new THREE.Color(cor), esc = '#' + corC.clone().multiplyScalar(0.62).getHexString(), clr = '#' + corC.clone().multiplyScalar(1.25).getHexString();
  g.clearRect(0, 0, W, H);
  g.fillStyle = cor; g.beginPath(); g.moveTo(0, 0);
  for (let i = 0; i <= 512; i++) { const u = i / 512; g.lineTo(u * W, lim(u) * H); }
  g.lineTo(W, 0); g.closePath(); g.fill();
  // fios
  g.save(); g.clip();
  g.strokeStyle = esc; g.lineWidth = 3; g.globalAlpha = 0.75;
  for (let i = 0; i < 70; i++) { const u = r(); const y1 = lim(u) * H; g.beginPath(); g.moveTo(u * W + (r() - 0.5) * 30, y1 * (0.2 + r() * 0.3)); g.quadraticCurveTo(u * W + (r() - 0.5) * 20, y1 * 0.7, u * W + (r() - 0.5) * 10, y1 - 4); g.stroke(); }
  g.strokeStyle = clr; g.lineWidth = 2; g.globalAlpha = 0.5;
  for (let i = 0; i < 30; i++) { const u = r(); g.beginPath(); g.moveTo(u * W, H * 0.06); g.quadraticCurveTo(u * W + 10, H * 0.14, u * W + 4, H * 0.22); g.stroke(); }
  g.restore(); g.globalAlpha = 1;
  const t = texDe(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export class Personagem {
  constructor(id, cfg, U) {
    this.id = id; this.cfg = cfg; this.U = U;
    const tipoCorpo = cfg.corpo || 'adulto';
    this.d = { ...CORPOS[tipoCorpo] || CORPOS.adulto, ...(cfg.dim || {}) };
    if (cfg.altura) { const k = cfg.altura; for (const n of ['tronco', 'braco', 'antebraco', 'coxa', 'canela', 'pescoco']) this.d[n] *= k; }
    this.semLimites = !!cfg.semLimites;
    this.raiz = new THREE.Group(); this.raiz.name = 'pers_' + id;
    this.J = {}; this.malhas = [];
    this.semente = hashStr(cfg.semente || id); // cfg.semente: a CÓPIA idêntica de outro personagem (mesmo cabelo, mesma barba)
    this._montar();
    this.pose = {}; this.ultimo = null;
    this.estadoExpr = { ...EXPRESSOES.neutro };
  }
  _mat(cor, op = {}) { return toon({ cor, rampa: op.rampa || 'padrao', borda: op.borda ?? 0.22, bordaCor: op.bordaCor || '#9db0ff', unico: true, ...op }); }
  _m(geo, mat, pai, pos = [0, 0, 0], op = {}) {
    const m = malha(geo, mat, { personagem: true, id: op.id, sombra: op.sombra, semTraco: op.semTraco });
    m.position.set(...pos); if (op.rot) m.rotation.set(...op.rot); if (op.esc) m.scale.set(...op.esc);
    pai.add(m); this.malhas.push(m); return m;
  }
  _j(nome, pai, pos) { const j = new THREE.Object3D(); j.name = nome; j.position.set(...pos); j.rotation.order = 'YXZ'; pai.add(j); this.J[nome] = j; j.userData.repouso = j.position.clone(); return j; }

  _montar() {
    const d = this.d, c = this.cfg, roupa = c.roupa || {};
    const est = c.estado || 'normal';
    let pele = c.pele || '#e7b08e';
    if (est === 'fantasma') pele = '#e2dff2';
    if (est === 'sombra') pele = '#0b0910';
    this.corPele = pele;
    const mPele = this._mat(pele, { rampa: 'pele', borda: est === 'fantasma' ? 0.55 : 0.28, bordaCor: est === 'fantasma' ? '#b9c8ff' : '#ffb79a' });
    if (est === 'sombra') { mPele.color.set('#07060b'); mPele.userData.borda.value = 0.6; mPele.userData.bordaCor.value.set('#3b3f7a'); }
    this.mPele = mPele;
    const corTorso = roupa.cor || '#5b6ed1', corCalca = roupa.calca || '#2d3f78', corSapato = roupa.sapato || '#f0eee8';
    const mRoupa = this._mat(est === 'sombra' ? '#08070c' : corTorso, { mapa: est === 'sombra' ? null : texTronco({ ...roupa, cor: corTorso }) });
    const camu = roupa.estampa === 'camuflado' && est !== 'sombra'; // manga e calça camufladas também
    const corManga = roupa.manga && roupa.manga !== 'curta' ? roupa.manga : corTorso; // manga: 'curta' é tipo, não cor
    const mManga = camu ? this._mat(corManga, { mapa: texCamuflado(corManga, { ...roupa, semente: (roupa.semente || 77) + 3, rep: [1, 2] }) }) : this._mat(est === 'sombra' ? '#08070c' : corManga);
    const mCalca = roupa.calcaEstampa === 'bolinhas' && est !== 'sombra' ? this._mat(corCalca, { mapa: texBolinhas(corCalca, roupa.calcaCor2 || '#e0242f') }) : camu ? this._mat(corCalca, { mapa: texCamuflado(corCalca, { ...roupa, semente: (roupa.semente || 77) + 5, rep: [1, 2] }) }) : this._mat(est === 'sombra' ? '#08070c' : corCalca);
    // calcaEstampa 'bolinhas': calça/bermuda de bolinhas (calcaCor2 = cor das bolinhas)
    const mSapato = this._mat(est === 'sombra' ? '#08070c' : corSapato, { borda: 0.1 });
    const mSola = this._mat(est === 'sombra' ? '#050408' : (roupa.sola || '#d8d4cc'), { borda: 0.05 });
    if (est === 'sombra') for (const m of [mRoupa, mManga, mCalca, mSapato]) { m.userData.borda.value = 0.5; m.userData.bordaCor.value.set('#343a70'); }
    const idPele = novaId(), idTorso = novaId(), idCalca = novaId();

    const alturaQuadril = d.coxa + d.canela + d.tornozelo;
    this.alturaQuadril = alturaQuadril;
    const Q = this._j('quadril', this.raiz, [0, alturaQuadril, 0]);
    const Co = this._j('coluna', Q, [0, d.tronco * 0.08, 0]);
    const Pe = this._j('peito', Co, [0, d.tronco * 0.42, 0]);
    const Pc = this._j('pescoco', Pe, [0, d.tronco * 0.5, 0]);
    const Cb = this._j('cabeca', Pc, [0, d.pescoco, 0]);
    // tronco: peito (roupa) + bacia (calça)
    const w = d.largTronco / 2, kz = d.profTronco / d.largTronco;
    const longo = roupa.tipo === 'moletom' || roupa.tipo === 'jaqueta' || roupa.tipo === 'vestido';
    const perfilPeito = [[0.82 * w, -0.5 - (longo ? 0.12 : 0)], [0.9 * w, -0.32], [0.97 * w, -0.1], [1.0 * w, 0.12], [0.97 * w, 0.3], [0.82 * w, 0.43], [0.5 * w, 0.5], [0.28 * w, 0.51]].map(([r, y]) => [r, y * d.tronco]);
    const gPeito = new THREE.LatheGeometry(perfilPeito.map(([r, y]) => new THREE.Vector2(r, y)), 32, Math.PI);
    gPeito.scale(1, 1, kz); gPeito.computeVertexNormals();
    this._m(gPeito, mRoupa, Pe, [0, 0, 0], { id: idTorso });
    const perfilBacia = [[0.25 * w, -0.17], [0.75 * w, -0.14], [0.9 * w, -0.04], [0.92 * w, 0.1], [0.88 * w, 0.2]].map(([r, y]) => [r, y * d.tronco]);
    const gBacia = new THREE.LatheGeometry(perfilBacia.map(([r, y]) => new THREE.Vector2(r, y)), 28, Math.PI); gBacia.scale(1, 1, kz * 1.05); gBacia.computeVertexNormals();
    this._m(gBacia, mCalca, Q, [0, 0, 0], { id: idCalca });
    if (roupa.tipo === 'vestido') { const gS = new THREE.LatheGeometry([[0.95 * w, 0.15], [1.25 * w, -0.25], [1.4 * w, -0.55]].map(([r, y]) => new THREE.Vector2(r, y * d.tronco)), 28, Math.PI); gS.scale(1, 1, kz); gS.computeVertexNormals(); this._m(gS, mRoupa, Q, [0, 0, 0], { id: idTorso }); }
    if (roupa.capuz || roupa.tipo === 'moletom') { // capuz caído em volta do pescoço
      const gC = toro(w * 0.62, w * 0.2, 12, 28).clone(); gC.rotateX(Math.PI / 2); gC.scale(1, 1, kz * 1.25);
      this._capuz = this._m(gC, mRoupa, Pe, [0, d.tronco * 0.47, -d.profTronco * 0.08], { id: idTorso }); // (some no POV: agachado, o anel do capuz entrava na lente)
    }
    if (roupa.gola) { const gG = toro(w * 0.4, w * 0.08, 10, 24).clone(); gG.rotateX(Math.PI / 2); this._m(gG, this._mat(roupa.gola), Pe, [0, d.tronco * 0.5, 0]); }
    // pescoço e cabeça
    this._m(cilindro(d.R * 0.3, d.R * 0.33, d.pescoco + d.R * 0.4, 14), mPele, Pc, [0, (d.pescoco + d.R * 0.4) / 2 - d.R * 0.1, 0], { id: idPele });
    const R = d.R;
    const cab = this._m(esfera(R, 48, 32), mPele, Cb, [0, R * 0.92, 0], { id: idPele });
    cab.scale.set(1, 1.02, 0.97);
    this.centroCabeca = new THREE.Vector3(0, R * 0.92, 0);
    // nariz e orelhas
    this._m(esfera(R * 0.09, 12, 10), mPele, Cb, [0, R * 0.8, R * 0.95], { id: idPele, esc: [1, 0.85, 0.9] });
    for (const s of [-1, 1]) this._m(esfera(R * 0.2, 12, 10), mPele, Cb, [s * R * 0.97, R * 0.86, -R * 0.04], { id: idPele, esc: [0.45, 1, 0.75] });
    // rosto (decalque)
    this.rosto = new Rosto({ ...(c.rosto || {}), pele, olhos: { estilo: c.estiloOlho || (d === CORPOS.adulto ? 'adulto' : 'menina'), ...(c.olhos || {}) }, nome: c.semente || this.id });
    if (!c.estiloOlho && !(c.olhos && c.olhos.estilo)) this.rosto.estilo = (c.corpo === 'crianca' || c.corpo === 'adolescente') ? (c.genero === 'm' ? 'menino' : 'menina') : (c.corpo === 'idoso' ? 'idoso' : 'adulto');
    // mapeamento angular (o rosto é "pintado" na esfera): canvas [-1,1] = ±65° em azimute e elevação.
    // De frente fica igual ao desenho; de 3/4 e de perfil os olhos contornam a cabeça em vez de esticar.
    const gD = new THREE.SphereGeometry(R * 1.008, 72, 54, Math.PI / 2 - 1.3, 2.6, 0.32, 2.35);
    const pos = gD.attributes.position, uv = gD.attributes.uv, AMAX = 65 * Math.PI / 180;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const az = Math.atan2(x, z), el = Math.asin(Math.max(-1, Math.min(1, y / (R * 1.008)))); uv.setXY(i, 0.5 + az / (2 * AMAX), 0.5 + el / (2 * AMAX)); }
    gD.scale(1, 1.0, 0.97); // sem esticar em y (a borda de baixo do decalque saía da cabeça e aparecia em cima do pescoço/gola)
    const mRosto = new THREE.MeshToonMaterial({ map: this.rosto.tex, transparent: true, gradientMap: RAMPAS.pele, emissive: new THREE.Color('#ffffff'), emissiveMap: this.rosto.texE, emissiveIntensity: c.brilhoOlhos ?? (c.estado === 'sombra' || c.estado === 'monstro' ? 2.2 : 0.22), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.decalRosto = this._m(gD, mRosto, Cb, [0, R * 0.92, 0], { semTraco: true, sombra: false });
    this.decalRosto.renderOrder = 2;
    // cabelo
    this._cabelo(Cb, R, c.cabelo || {});
    // FERA (a cabeça que muda de jeito): com cfg.fera definido, nascem calombos no crânio (topo, nuca,
    // têmpora, lado do queixo — nunca na frente do rosto) que crescem com o canal `fera` (0..1) e a pele puxa pro cinza.
    // O rosto desenhado vira a boca rasgada até as orelhas e os olhos pretos (rostos.js). Sem cfg.fera nada disso existe.
    if (c.fera !== undefined) {
      const mF = this._mat(pele, { rampa: 'pele', borda: 0.3, bordaCor: '#ffb79a' });
      const g = new THREE.Group(); g.position.set(0, R * 0.92, 0); Cb.add(g);
      const BOSSAS = [[0.42, 0.78, -0.2, 0.46, 0.0], [-0.5, 0.5, -0.55, 0.52, 0.12], [0.86, 0.22, -0.05, 0.33, 0.22], [0.02, 0.9, -0.48, 0.42, 0.06],
        [-0.82, 0.32, -0.12, 0.36, 0.3], [0.62, -0.38, -0.25, 0.3, 0.4], [-0.3, 0.86, 0.02, 0.3, 0.18]];
      const bossas = BOSSAS.map(([x, y, z, r, atraso]) => { const m = this._m(esfera(R * r, 18, 14), mF, g, [x * R, y * R, z * R], { id: idPele }); m.visible = false; return { m, atraso }; });
      this._fera = { bossas, mF, base: new THREE.Color(pele), cinza: new THREE.Color('#857a86') };
    }
    // ombros, braços, mãos
    for (const s of ['E', 'D']) {
      const sx = s === 'E' ? 1 : -1;
      const O = this._j('ombro' + s, Pe, [sx * (d.largOmbro / 2 - d.rBraco * 0.6), d.tronco * 0.38, 0]);
      const B = this._j('braco' + s, O, [0, 0, 0]);
      const A = this._j('antebraco' + s, B, [0, -d.braco, 0]);
      const M = this._j('mao' + s, A, [0, -d.antebraco, 0]);
      const idB = novaId();
      const curta = roupa.manga === 'curta';
      this._m(esfera(d.rBraco * 1.12, 16, 12), mRoupa, O, [0, 0, 0], { id: idTorso });
      this._m(capsula(d.rBraco, d.braco, 6, 14), curta ? mPele : mManga, B, [0, -d.braco / 2, 0], { id: curta ? idPele : idB });
      if (curta) this._m(cilindro(d.rBraco * 1.18, d.rBraco * 1.12, d.braco * 0.45, 14), mManga, B, [0, -d.braco * 0.2, 0], { id: idB });
      // antebraço que afina até o pulso (a cápsula reta parecia cano no close de POV)
      { const mA = curta ? mPele : mManga, idA = curta ? idPele : idB, rC = d.rBraco * 0.92, rP = d.rBraco * 0.62;
        this._m(cilindro(rP, rC, d.antebraco, 14), mA, A, [0, -d.antebraco / 2, 0], { id: idA });
        this._m(esfera(rC, 14, 10), mA, A, [0, 0, 0], { id: idA }); this._m(esfera(rP, 12, 8), mA, A, [0, -d.antebraco, 0], { id: idA }); }
      if (!curta) this._m(toro(d.rBraco * 0.92, d.rBraco * 0.22, 8, 16).clone().rotateX(Math.PI / 2), mManga, A, [0, -d.antebraco * 0.92, 0], { id: idB });
      this._mao(M, s, mPele, d);
      // pernas
      const C = this._j('coxa' + s, Q, [sx * d.largQuadril / 2, -d.tronco * 0.06, 0]);
      const Ca = this._j('canela' + s, C, [0, -d.coxa, 0]);
      const Pp = this._j('pe' + s, Ca, [0, -d.canela, 0]);
      const idP = novaId();
      const curtaP = roupa.calcaTipo === 'shorts' || roupa.calcaTipo === 'saia';
      this._m(capsula(d.rPerna, d.coxa, 6, 14), mCalca, C, [0, -d.coxa / 2, 0], { id: idP });
      this._m(capsula(d.rPerna * 0.84, d.canela, 6, 14), curtaP ? mPele : mCalca, Ca, [0, -d.canela / 2, 0], { id: curtaP ? idPele : idP });
      const ids = novaId();
      const gS = caixa(d.pe * 0.55, d.tornozelo * 1.15, d.pe, d.tornozelo * 0.45, 3);
      const mSapatoL = roupa['sapato' + s] && est !== 'sombra' ? this._mat(roupa['sapato' + s], { borda: 0.1, rampa: roupa['sapato' + s] === pele ? 'pele' : 'padrao' }) : mSapato;   // sapatoD/sapatoE: um pé diferente (descalço = cor da pele)
      const mSolaL = roupa['sola' + s] && est !== 'sombra' ? this._mat(roupa['sola' + s], { borda: 0.05 }) : mSola;
      this._m(gS, mSapatoL, Pp, [0, -d.tornozelo * 0.42, d.pe * 0.28], { id: ids });
      this._m(caixa(d.pe * 0.58, d.tornozelo * 0.32, d.pe * 1.02, d.tornozelo * 0.14, 2), mSolaL, Pp, [0, -d.tornozelo * 0.92, d.pe * 0.28], { id: ids });
    }
    // adereços
    for (const a of c.adereco || c.acessorios || []) this._adereco(a, R);
    this.raiz.traverse((o) => { if (o.isMesh) o.userData.dono = this.id; });
  }

  _mao(M, s, mPele, d) {
    const k = d.mao * (d.rBraco / 0.036) * 0.75, sx = s === 'E' ? 1 : -1;
    const id = novaId();
    const palma = this._m(esfera(0.03 * k, 16, 12), mPele, M, [0, -0.028 * k, 0], { id, esc: [0.5, 1.0, 1.06] }); // v2: palma mais chata (era luva)
    const dedos = [];
    const zs = [0.0185, 0.0062, -0.0062, -0.0185].map((z) => z * k);
    const comp = [0.04, 0.046, 0.043, 0.034].map((z) => z * k); // v2: dedos ~ do comprimento da palma
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Object3D(); b.position.set(0, -0.055 * k, zs[i]); b.rotation.order = 'YXZ'; M.add(b);
      this._m(capsula(0.0082 * k, comp[i] * 0.55, 4, 8), mPele, b, [0, -comp[i] * 0.3, 0], { id });
      const p2 = new THREE.Object3D(); p2.position.set(0, -comp[i] * 0.62, 0); p2.rotation.order = 'YXZ'; b.add(p2);
      this._m(capsula(0.0075 * k, comp[i] * 0.45, 4, 8), mPele, p2, [0, -comp[i] * 0.25, 0], { id });
      dedos.push({ b, p2 });
      if (this.cfg.garras !== undefined) {
        const gG = new THREE.ConeGeometry(0.0072 * k, 0.07 * k, 6); gG.translate(0, -0.035 * k, 0); gG.rotateY(Math.PI / 6);
        const garra = this._m(gG, this._mat(this.cfg.garrasCor || '#efe9da', { borda: 0.35, bordaCor: this.cfg.garrasBorda || '#ffffff' }), p2,   // garrasCor/garrasBorda: de dia a garra branca de contorno branco brilhava como lâmpada
        [0, -comp[i] * 0.45, 0], { id: novaId() });
        garra.rotation.x = 0.18; garra.scale.set(1, 0.001, 1); garra.visible = false;
        (this.J['garras' + s] = this.J['garras' + s] || []).push(garra);
      }
    }
    const pb = new THREE.Object3D(); pb.position.set(-sx * 0.006 * k, -0.02 * k, 0.024 * k); pb.rotation.order = 'YXZ'; M.add(pb);
    this._m(capsula(0.009 * k, 0.03 * k, 4, 8), mPele, pb, [0, -0.017 * k, 0], { id }); // polegar mais longo
    this.J['dedos' + s] = dedos; this.J['polegar' + s] = pb;
    this.J['mao' + s].userData.k = k;
  }

  _cabelo(Cb, R, cab) {
    const estilo = cab.estilo || 'curto', cor = cab.cor || '#3b2416';
    const est = this.cfg.estado;
    if (est === 'sombra' && !cab.forcar) return;
    const id = novaId();
    const corH = est === 'fantasma' ? '#' + new THREE.Color(cor).lerp(new THREE.Color('#c9c4dc'), 0.35).getHexString() : cor;
    const mSolido = this._mat(corH, { borda: 0.18 });
    if (estilo !== 'careca') {
      const t = texCabelo(corH, estilo, this.semente);
      const mCap = toon({ cor: '#ffffff', mapa: t, alphaTest: 0.5, lados: true, borda: 0.18, unico: true });
      const k = estilo === 'cacheado' ? 1.12 : estilo === 'chanel' ? 1.065 : 1.055;
      const cap = this._m(esfera(R * k, 56, 36), mCap, Cb, [0, R * 0.92, 0], { id });
      cap.scale.set(1, 1.02, 0.98);
      cap.rotation.y = 0; // u=0.25 → +Z (frente)
    }
    const C = (geo, pos, esc, rot) => this._m(geo, mSolido, Cb, pos, { id, esc, rot });
    if (estilo === 'coque') { C(esfera(R * 0.42, 20, 16), [0, R * 1.9, -R * 0.35]); const pr = toro(R * 0.3, R * 0.07, 8, 20).clone(); pr.rotateX(Math.PI / 2 - 0.5); this._m(pr, this._mat(cab.prendedor || '#d23c4f'), Cb, [0, R * 1.72, -R * 0.3], { id: novaId() }); }
    if (estilo === 'rabo') { C(esfera(R * 0.22, 12, 10), [0, R * 1.35, -R * 1.0]); C(capsula(R * 0.2, R * 0.8, 6, 12), [0, R * 0.75, -R * 1.15], [1, 1, 0.8], [0.25, 0, 0]); }
    if (estilo === 'chanel') { // volume lateral até o queixo, corte reto
      const g = new THREE.SphereGeometry(R * 1.11, 40, 24, Math.PI / 2 + 0.55, Math.PI * 2 - 1.1, 0.0, 1.95);
      this._m(g, this._mat(corH, { lados: true, borda: 0.18 }), Cb, [0, R * 0.95, -R * 0.02], { id, esc: [1, 1.04, 1.0] });
      C(caixa(R * 1.3, R * 0.2, R * 0.25, R * 0.08), [0, R * 1.42, R * 0.86], [1, 1, 1], [-0.25, 0, 0]);
    }
    if (estilo === 'liso') { const g = new THREE.SphereGeometry(R * 1.1, 36, 24, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0.15, 2.3); this._m(g, this._mat(corH, { lados: true }), Cb, [0, R * 0.9, -R * 0.05], { id, esc: [1, 1.25, 1] }); }
    if (estilo === 'curto' || estilo === 'espetado' || estilo === 'social') {
      const r = sorteio(this.semente + 2); const n = estilo === 'espetado' ? 9 : estilo === 'social' ? 3 : 4;
      for (let i = 0; i < n; i++) { const a = (r() - 0.5) * 1.6, b = 0.25 + r() * 0.5; const p = [Math.sin(a) * R * 0.6, R * (1.75 + r() * 0.1), Math.cos(a) * R * 0.3 - R * 0.2]; C(new THREE.ConeGeometry(R * 0.11, R * (estilo === 'espetado' ? 0.45 : 0.22), 6), p, [1, 1, 1], [-b, 0, a * 0.6]); }
    }
    if (estilo === 'cacheado') { const r = sorteio(this.semente + 5); for (let i = 0; i < 26; i++) { const th = r() * 1.3, ph = r() * Math.PI * 2; C(esfera(R * (0.22 + r() * 0.1), 10, 8), [Math.sin(th) * Math.cos(ph) * R * 1.05, R * 0.95 + Math.cos(th) * R * 1.05, Math.sin(th) * Math.sin(ph) * R * 1.05 - R * 0.08]); } }
    if (estilo === 'grisalho' || cab.bigode) { if (cab.bigode) C(caixa(R * 0.42, R * 0.09, R * 0.1, R * 0.04), [0, R * 0.62, R * 0.95], [1, 1, 1], [0.1, 0, 0]); }
  }

  _adereco(a, R) {
    const nome = typeof a === 'string' ? a : a.tipo, op = typeof a === 'string' ? {} : a;
    const Cb = this.J.cabeca, Pe = this.J.peito, d = this.d;
    if (nome === 'bone_motorista' || nome === 'quepe') {
      const m = this._mat(op.cor || '#1f2a4a'), id = novaId();
      this._m(cilindro(R * 1.08, R * 1.02, R * 0.42, 28), m, Cb, [0, R * 1.62, -R * 0.02], { id, rot: [-0.12, 0, 0] });
      this._m(cilindro(R * 1.14, R * 1.14, R * 0.05, 28), m, Cb, [0, R * 1.86, -R * 0.06], { id, rot: [-0.12, 0, 0] });
      const aba = new THREE.CylinderGeometry(R * 0.75, R * 0.75, R * 0.04, 24, 1, false, -Math.PI / 2, Math.PI); aba.scale(1, 1, 0.75);
      this._m(aba, this._mat('#11141f'), Cb, [0, R * 1.42, R * 0.62], { id: novaId(), rot: [0.18, 0, 0] });
      this._m(caixa(R * 0.25, R * 0.12, R * 0.04, R * 0.02), this._mat('#e1b84a'), Cb, [0, R * 1.62, R * 1.05], { rot: [-0.12, 0, 0] });
    }
    if (nome === 'bone') { // op.cobre: até onde a copa desce (rad a partir do topo; 1.45 = quase até os olhos, 1.0 = deixa testa e sobrancelhas livres)
      const m = this._mat(op.cor || '#2f7a5c'), id = novaId(), cobre = op.cobre ?? 1.45;
      const g = new THREE.SphereGeometry(R * 1.07, 32, 16, 0, Math.PI * 2, 0, cobre); this._m(g, m, Cb, [0, R * 0.98, 0], { id });
      const yA = R * 0.98 + R * 1.07 * Math.cos(cobre), zA = R * 1.07 * Math.sin(cobre);
      const aba = new THREE.CylinderGeometry(R * 0.7, R * 0.7, R * 0.05, 24, 1, false, -Math.PI / 2, Math.PI); aba.scale(1, 1, 0.9);
      this._m(aba, m, Cb, [0, yA + R * 0.02, zA * 0.8], { id: novaId(), rot: [cobre < 1.3 ? -0.1 : 0.12, 0, 0] });
      if (op.faixa) this._m(new THREE.TorusGeometry(R * 1.07 * Math.sin(cobre), R * 0.04, 6, 32), this._mat(op.faixa), Cb, [0, yA, 0], { rot: [Math.PI / 2, 0, 0] });
    }
    if (nome === 'touca') { const m = this._mat(op.cor || '#7a2f3a'); const g = new THREE.SphereGeometry(R * 1.09, 32, 16, 0, Math.PI * 2, 0, 1.5); this._m(g, m, Cb, [0, R * 0.96, 0]); this._m(toro(R * 1.03, R * 0.12, 10, 32).clone().rotateX(Math.PI / 2), m, Cb, [0, R * 1.0, 0]); }
    if (nome === 'oculos') { const m = this._mat('#18141c', { borda: 0 }), id = novaId(); for (const s of [-1, 1]) this._m(toro(R * 0.2, R * 0.025, 6, 20), m, Cb, [s * R * 0.33, R * 0.92, R * 1.0], { id }); this._m(caixa(R * 0.22, R * 0.03, R * 0.03, 0), m, Cb, [0, R * 0.95, R * 1.02], { id }); }
    if (nome === 'abafador' || nome === 'fone_grande') { const m = this._mat(op.cor || '#e1803a'), id = novaId(); for (const s of [-1, 1]) this._m(cilindro(R * 0.3, R * 0.3, R * 0.2, 20), m, Cb, [s * R * 1.02, R * 0.88, 0], { id, rot: [0, 0, Math.PI / 2] }); this._m(new THREE.TorusGeometry(R * 1.05, R * 0.06, 8, 32, Math.PI), m, Cb, [0, R * 0.9, 0], { id, rot: [0, 0, 0] }); }
    if (nome === 'mochila') { const m = this._mat(op.cor || '#3e6a4f'); this._m(caixa(d.largTronco * 0.8, d.tronco * 0.7, d.profTronco * 0.6, 0.04), m, Pe, [0, d.tronco * 0.05, -d.profTronco * 0.62]); }
    if (nome === 'headset' || nome === 'fone_atendimento') { // fone de drive-thru: concha na orelha direita, arco fino e haste do microfone até a boca
      const m = this._mat(op.cor || '#1b1a22', { borda: 0.25 }), id = novaId(), s = -1;
      this._m(cilindro(R * 0.27, R * 0.27, R * 0.16, 18), m, Cb, [s * R * 1.03, R * 0.86, -R * 0.02], { id, rot: [0, 0, Math.PI / 2] });
      this._m(new THREE.TorusGeometry(R * 1.06, R * 0.035, 6, 28, Math.PI), m, Cb, [0, R * 0.9, -R * 0.02], { id });
      const haste = tubo([[s * R * 1.08, R * 0.8, R * 0.08], [s * R * 0.98, R * 0.62, R * 0.55], [s * R * 0.55, R * 0.5, R * 0.98]], R * 0.03, 16, 6);
      this._m(haste, m, Cb, [0, 0, 0], { id });
      this._m(esfera(R * 0.07, 10, 8), this._mat(op.corMic || '#2c2a36'), Cb, [s * R * 0.5, R * 0.5, R * 1.0], { id });
    }
    if (nome === 'argolas' || nome === 'brincos') { // argolas douradas penduradas nas orelhas
      const m = this._mat(op.cor || '#e9b949', { borda: 0.45, bordaCor: '#fff2b0' }), id = novaId();
      for (const s of [-1, 1]) this._m(new THREE.TorusGeometry(R * 0.13, R * 0.022, 6, 20), m, Cb, [s * R * 1.0, R * 0.6, R * 0.02], { id, rot: [0, Math.PI / 2, 0] });
    }
    // mancha: sangue/sujeira enrolado num membro — { tipo: 'mancha', junta: 'canelaD', cor, de: 0.2, ate: 0.8 } (fração do osso)
    if (nome === 'mancha' && (op.junta || !op.lado)) {   // com `lado` e sem `junta` é a mancha do ombro, abaixo
      const J = this.J[op.junta || 'canelaD']; const base = (op.junta || 'canelaD').replace(/[ED]$/, '');
      const comp = d[base] || d.canela, rr = (base.startsWith('coxa') || base.startsWith('canela') ? d.rPerna : d.rBraco) * (base.startsWith('canela') ? 0.84 : 1) * 1.08;
      const a = op.de ?? 0.25, b = op.ate ?? 0.75;
      const g = new THREE.CylinderGeometry(rr, rr, comp * (b - a), 16, 1, true, op.ang0 ?? -1.2, op.angL ?? 3.4);
      const mt = this._mat(op.cor || '#a3192b', { borda: 0.15, bordaCor: '#ff8a8a', lados: true });
      this._m(g, mt, J, [0, -comp * (a + b) / 2, 0], { id: novaId() });
      // gotas escorrendo
      for (let i = 0; i < 3; i++) this._m(new THREE.CapsuleGeometry(rr * 0.12, comp * 0.12, 3, 6), mt, J, [Math.sin(i * 1.9) * rr * 0.95, -comp * (b + 0.04 + i * 0.03), Math.cos(i * 1.9) * rr * 0.95], { id: novaId() });
    }
    if (nome === 'avental') { /* desenhado na textura (tipo avental) */ }
    // capacete militar: casco que desce até a testa, aba, jugular no queixo e óculos de proteção na frente
    if (nome === 'capacete') {
      this._capIni = this.malhas.length;   // as malhas do capacete ficam guardadas: o canal `capacete` < 0,5 esconde
      const m = this._mat(op.cor || '#4d5a3a', { borda: 0.2, bordaCor: '#c6d0a0', mapa: op.camuflado ? texCamuflado(op.cor || '#4d5a3a', { cores: op.cores, semente: 91 }) : null }), id = novaId();
      const cobre = op.cobre ?? 1.22;
      const g = new THREE.SphereGeometry(R * 1.17, 36, 18, 0, Math.PI * 2, 0, cobre); this._m(g, m, Cb, [0, R * 1.0, -R * 0.03], { id, esc: [1, 0.96, 1.04] });
      const yA = R * 1.0 + R * 1.17 * 0.96 * Math.cos(cobre), rA = R * 1.17 * Math.sin(cobre);
      const aba = new THREE.TorusGeometry(rA * 1.01, R * 0.055, 8, 40); aba.rotateX(Math.PI / 2); aba.scale(1, 1, 1.04);
      this._m(aba, m, Cb, [0, yA, -R * 0.03], { id });
      // jugular: das têmporas por baixo do queixo
      const mJ = this._mat('#2a2a22', { borda: 0.1 });
      this._m(tubo([[R * 0.98, yA - R * 0.02, -R * 0.05], [R * 0.9, R * 0.42, R * 0.18], [R * 0.45, R * 0.05, R * 0.62], [0, -R * 0.03, R * 0.72], [-R * 0.45, R * 0.05, R * 0.62], [-R * 0.9, R * 0.42, R * 0.18], [-R * 0.98, yA - R * 0.02, -R * 0.05]], R * 0.022, 40, 6), mJ, Cb, [0, 0, 0], { id: novaId() });
      if (op.oculos !== false) { // óculos de proteção em cima da aba (faixa + duas lentes)
        const mO = this._mat('#1d1f1a', { borda: 0.15 }), mL = this._mat('#6f8a8c', { borda: 0.5, bordaCor: '#e8fff4' }), idO = novaId();
        const faixa = new THREE.TorusGeometry(rA * 1.035, R * 0.05, 6, 40, Math.PI * 0.9); faixa.rotateX(Math.PI / 2); faixa.rotateY(-Math.PI * 0.05);
        this._m(faixa, mO, Cb, [0, yA + R * 0.13, -R * 0.03], { id: idO, rot: [0, Math.PI / 2 - Math.PI * 0.4, 0] });
        for (const s of [-1, 1]) this._m(cilindro(R * 0.2, R * 0.2, R * 0.1, 18), mL, Cb, [s * R * 0.3, yA + R * 0.15, rA * 1.0], { id: idO, rot: [Math.PI / 2 - 0.25, 0, 0] });
      }
      this._capaceteMalhas = this.malhas.slice(this._capIni);
    }
    // mancha de sangue no ombro: escura, por cima
    // da manga no ombro/braço (op.lado 'E' = esquerdo do personagem). Cresce com o canal `mancha` (0..1; sem canal = inteira)
    if (nome === 'mancha' && op.lado && !op.junta) {
      const lado = op.lado || 'E', sx = lado === 'E' ? 1 : -1, cor = op.cor || '#7a1219', id = novaId(), ke = op.esc ?? 1;   // esc: maior pra ler de longe (o colete e o rádio tapam o ombro de frente)
      const mM = this._mat(cor, { borda: 0.25, bordaCor: '#c23a3a' });
      const O = this.J['ombro' + lado], B = this.J['braco' + lado], rb = d.rBraco;
      const partes = [];
      const m1 = this._m(esfera(rb * 1.2 * ke, 16, 12), mM, O, [sx * rb * (0.18 + (op.fora ?? 0)), rb * 0.15, rb * 0.12],   // fora: empurra pro lado de fora do ombro (sai de trás do rádio do colete)
        { id, esc: [0.9, 0.75, 0.95], sombra: false }); partes.push(m1);
      const m2 = this._m(esfera(rb * 1.09 * ke, 14, 10), mM, B, [0, -d.braco * 0.22, rb * 0.05], { id, esc: [1.0, 1.25, 1.0], sombra: false }); partes.push(m2);
      const m3 = this._m(esfera(rb * 0.55 * ke, 10, 8), mM, B, [sx * rb * 0.35, -d.braco * 0.5, rb * 0.62], { id, sombra: false }); partes.push(m3);   // escorrido
      this._mancha = { partes, esc0: partes.map((m) => m.scale.clone()) };
    }
    // colete tático: por cima do tronco, com porta-carregadores, rádio no ombro e a tarja de nome (op.nome)
    if (nome === 'colete') {
      const w = d.largTronco / 2, kz = d.profTronco / d.largTronco, T = d.tronco, id = novaId();
      const m = this._mat(op.cor || '#4a5537', { borda: 0.18, bordaCor: '#c6d0a0' });
      const perfil = [[0.99 * w, -0.3], [1.07 * w, -0.16], [1.1 * w, 0.02], [1.1 * w, 0.2], [1.02 * w, 0.33], [0.84 * w, 0.43], [0.6 * w, 0.48]].map(([r, y]) => new THREE.Vector2(r, y * T));
      const gV = new THREE.LatheGeometry(perfil, 32, Math.PI); gV.scale(1, 1, kz * 1.08); gV.computeVertexNormals();
      this._m(gV, m, Pe, [0, 0, 0], { id });
      const zF = d.profTronco / 2 * 1.13, mB = this._mat(op.cor2 || '#3e482e', { borda: 0.16, bordaCor: '#c6d0a0' });
      for (const x of [-0.11, 0, 0.11]) this._m(caixa(0.085, 0.13, 0.05, 0.012), mB, Pe, [x * (w / 0.21), -T * 0.12, zF + 0.012], { id: novaId() });
      for (const x of [-0.11, 0, 0.11]) this._m(caixa(0.09, 0.025, 0.055, 0.008), mB, Pe, [x * (w / 0.21), -T * 0.12 + 0.07, zF + 0.016], { id: novaId() });
      // rádio no ombro esquerdo (do personagem = +X) com antena
      const mR = this._mat('#1c1d1a', { borda: 0.2 });
      this._m(caixa(0.05, 0.09, 0.035, 0.008), mR, Pe, [w * 0.62, T * 0.28, zF - 0.01], { id: novaId() });
      this._m(cilindro(0.005, 0.005, 0.16, 6), mR, Pe, [w * 0.7, T * 0.28 + 0.12, zF - 0.02], { id: novaId() });
      // alças nos ombros
      for (const s of [-1, 1]) this._m(caixa(0.07, 0.03, d.profTronco * 1.05, 0.01), m, Pe, [s * w * 0.62, T * 0.46, 0], { id });
      if (op.nome) { // tarja de nome no peito direito (do personagem = -X)
        const c = canvas(256, 64), g = c.getContext('2d'); g.fillStyle = op.corTarja || '#3a4429'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#e9e4cf'; g.font = '800 44px Montserrat'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(op.nome).toUpperCase().slice(0, 8), 128, 34);
        const tj = this._m(new THREE.PlaneGeometry(0.11, 0.028), toon({ cor: '#ffffff', mapa: texDe(c), borda: 0, unico: true }), Pe, [-w * 0.45, T * 0.2, zF + 0.004], { semTraco: true, sombra: false });
        tj.rotation.y = -0.22;
      }
    }
  }

  // ---------- aplicação por quadro ----------
  // e: { pos(V3), gira(graus), pose (objeto já misturado), olharPara(V3|null), ik:{E:{alvo,peso},D:{...}}, ciclo:{tipo, fase}, treme, respira, expr(obj), piscar, boca, t }
  aplicar(e) {
    const J = this.J, d = this.d;
    // tomba [x, 0, z]: o corpo inteiro gira em volta dos pés — mergulho pro lado
    // (x ~60–75 no voo), de bruços no chão (x ~88, suba a trilha ~0,12 m senão o peito entra no chão), caindo de lado (z 90)
    const tb = e.tomba || null;
    this.raiz.position.copy(e.pos); this.raiz.rotation.set(tb ? (tb[0] || 0) * RAD : 0, (e.gira || 0) * RAD, tb ? (tb[2] || 0) * RAD : 0, 'YXZ');
    // mola (squash & stretch) no corpo INTEIRO, com volume constante: estica em Y, afina em X/Z. Nunca só no pescoço.
    { const s = clamp(e.estica || 0, -0.3, 0.35); const k = 1 / Math.sqrt(1 + s); this.raiz.scale.set(k, 1 + s, k); }
    const pose = espelha(e.pose || POSES.em_pe);
    // zera
    for (const n of Object.keys(J)) { const j = J[n]; if (j && j.isObject3D) { j.rotation.set(0, 0, 0); if (j.userData.repouso) j.position.copy(j.userData.repouso); } }
    const t = e.t || 0;
    // altura do quadril
    let hq = this.alturaQuadril;
    if (e.alturaQuadril !== undefined) hq = e.alturaQuadril;
    else if (pose.desce === 'agachado') hq = this.alturaQuadril * 0.55;
    else if (typeof pose.desce === 'number') hq -= pose.desce;
    J.quadril.position.y = hq;
    // rotações da pose com limites
    const set = (nome, rot) => {
      const j = J[nome]; if (!j || !rot) return;
      let [x, y, z] = rot;
      const base = nome.replace(/[ED]$/, ''); const lado = nome.endsWith('D') ? -1 : 1;
      const L = LIMITES[base];
      if (L && !this.semLimites) { x = clamp(x, L[0][0], L[0][1]); const ly = lado > 0 ? L[1] : [-L[1][1], -L[1][0]]; const lz = lado > 0 ? L[2] : [-L[2][1], -L[2][0]]; y = clamp(y, ly[0], ly[1]); z = clamp(z, lz[0], lz[1]); }
      j.rotation.set(x * RAD, y * RAD, z * RAD, 'YXZ');
    };
    const rot = {};
    for (const [n, v] of Object.entries(pose)) if (Array.isArray(v) && J[n]) rot[n] = v.slice();
    // ciclos
    if (e.ciclo && pose.ciclo) this._ciclo(rot, pose.ciclo, e.ciclo.fase || 0, e.ciclo.vel ?? 1);
    if (pose.rastejar) this._rastejar(rot, e.ciclo ? e.ciclo.fase : 0, e.ciclo ? (e.ciclo.vel ?? 1) : 0);
    if (pose.deitado) { J.quadril.rotation.x = -Math.PI / 2; J.quadril.position.y = d.profTronco * 0.5; }
    // respiração e tremor
    const resp = e.respira ?? 1;
    const fr = e.respiraRitmo || (e.treme > 0.3 ? 0.55 : 0.28);
    const r1 = Math.sin(t * Math.PI * 2 * fr) * resp;
    rot.peito = rot.peito || [0, 0, 0]; rot.peito[0] += r1 * 1.4;
    for (const s of ['E', 'D']) { const n = 'ombro' + s; rot[n] = rot[n] || [0, 0, 0]; rot[n][2] += (s === 'E' ? 1 : -1) * r1 * 1.2; }
    if (e.treme > 0) {
      const a = e.treme * 2.2;
      for (const n of ['coluna', 'peito', 'pescoco', 'cabeca', 'bracoE', 'bracoD', 'antebracoE', 'antebracoD', 'maoE', 'maoD']) {
        const s = hashStr(this.id + n) % 97;
        rot[n] = rot[n] || [0, 0, 0];
        rot[n][0] += fbm1(t * 13, s) * a; rot[n][1] += fbm1(t * 11, s + 3) * a * 0.6; rot[n][2] += fbm1(t * 12, s + 7) * a * 0.6;
      }
    }
    for (const [n, v] of Object.entries(rot)) set(n, v);
    // olhar (pescoço 35%, cabeça 65%, sobra vai para os olhos)
    let olhoX = 0, olhoY = 0;
    this.raiz.updateMatrixWorld(true);
    this.ultimoOlhar = null;
    if (e.olharPara) {
      const pai = J.pescoco.parent; const loc = pai.worldToLocal(e.olharPara.clone());
      const origem = J.pescoco.position.clone().add(new THREE.Vector3(0, d.pescoco + d.R * 0.9, 0));
      const v = loc.sub(origem);
      let yaw = Math.atan2(v.x, v.z) / RAD, pitch = -Math.atan2(v.y, Math.hypot(v.x, v.z)) / RAD;
      let pesoO = e.pesoOlhar ?? 1;
      const lim = this.semLimites ? 170 : 75, limP = this.semLimites ? 80 : 40;
      // pescoço seguro: alvo indo para trás da nuca solta o olhar devagar (sem estalar de +75° para −75°)
      // e a saturação é suave (tanh) — a cabeça desacelera chegando no limite em vez de bater nele
      if (!this.semLimites) pesoO *= 1 - clamp((Math.abs(yaw) - 115) / 40);
      const sat = (x, L) => L * Math.tanh(x / L);
      const yC = (this.semLimites ? clamp(yaw, -lim, lim) : sat(yaw, lim)) * pesoO, pC = (this.semLimites ? clamp(pitch, -limP, limP) : sat(pitch, limP)) * pesoO;
      this.ultimoOlhar = { yaw: yC, pitch: pC, pedido: yaw };
      J.pescoco.rotation.y += yC * 0.35 * RAD; J.pescoco.rotation.x += pC * 0.35 * RAD;
      J.cabeca.rotation.y += yC * 0.65 * RAD; J.cabeca.rotation.x += pC * 0.65 * RAD;
      // +x no canvas do rosto = lado esquerdo do personagem (+X); yaw > 0 = alvo à esquerda dele
      olhoX = clamp((yaw - yC) / 25, -1, 1); olhoY = clamp(-(pitch - pC) / 20, -1, 1);
      olhoX += clamp(yaw / 90, -0.35, 0.35); olhoY += clamp(-pitch / 60, -0.3, 0.3);
    }
    if (e.inclinaCabeca) J.cabeca.rotation.z += e.inclinaCabeca * RAD;
    // cabecaEsc: a cabeça inteira deformada (rosto, cabelo e capacete juntos) — nunca o pescoço
    if (e.cabecaEsc) J.cabeca.scale.set(e.cabecaEsc[0], e.cabecaEsc[1], e.cabecaEsc[2]); else J.cabeca.scale.set(1, 1, 1);
    this.raiz.updateMatrixWorld(true);
    // IK das mãos/pés
    for (const s of ['E', 'D']) {
      const ik = e.ik && e.ik[s];
      if (ik && ik.alvo) this._ikBraco(s, ik.alvo, ik.peso ?? 1, ik.cotovelo);
      const ikp = e.ikPe && e.ikPe[s];
      if (ikp && ikp.alvo) this._ikPerna(s, ikp.alvo, ikp.peso ?? 1);
    }
    // dedos
    const dd = pose.dedos ?? 0.35;
    for (const s of ['E', 'D']) {
      const curl = clamp((e.dedos && e.dedos[s] !== undefined) ? e.dedos[s] : dd);
      const sx = s === 'E' ? -1 : 1;
      const aponta = pose['aponta' + s];
      J['dedos' + s].forEach((f, i) => { const c = aponta && i === 0 ? 0.02 : curl; f.b.rotation.set(0, 0, sx * c * 80 * RAD); f.p2.rotation.set(0, 0, sx * c * 95 * RAD); });
      J['polegar' + s].rotation.set(curl * 30 * RAD, 0, sx * curl * 40 * RAD);
    }
    // garras (0 recolhidas → 1 para fora)
    for (const s of ['E', 'D']) for (const m of this.J['garras' + s] || []) { const k = clamp(e.garras ?? 0); m.visible = k > 0.01; m.scale.set(0.6 + 0.4 * k, Math.max(0.001, k), 0.6 + 0.4 * k); }
    // FERA: calombos crescendo no crânio (cada um com atraso, passando do ponto e assentando) + pele puxando pro cinza
    const fera = clamp((e.canais && Number.isFinite(e.canais.fera)) ? e.canais.fera : 0, 0, 1.3);
    if (this._fera) {
      for (const b of this._fera.bossas) { const k = clamp((fera - b.atraso) / (1 - b.atraso * 0.8), 0, 1.3); b.m.visible = k > 0.02; const s = Math.max(0.001, k); b.m.scale.set(s, s * 0.92, s); }
      const kc = 0.62 * clamp(fera, 0, 1); this.mPele.color.copy(this._fera.base).lerp(this._fera.cinza, kc); this._fera.mF.color.copy(this.mPele.color).multiplyScalar(0.92);
    }
    // mancha no ombro: canal `mancha` 0..1 (cresce de dentro pra fora; sem canal = inteira)
    if (this._mancha) { const k = (e.canais && Number.isFinite(e.canais.mancha)) ? clamp(e.canais.mancha, 0, 1.2) : 1; this._mancha.partes.forEach((m, i) => { const ki = clamp(k * 1.25 - i * 0.18, 0, 1.2); m.visible = ki > 0.03; m.scale.copy(this._mancha.esc0[i]).multiplyScalar(Math.max(0.001, 0.35 + 0.65 * ki)); }); }
    // capacete: canal `capacete` < 0,5 = sem capacete (ele voa como objeto da cena)
    if (this._capaceteMalhas) { const vis = !(e.canais && Number.isFinite(e.canais.capacete) && e.canais.capacete < 0.5); for (const m of this._capaceteMalhas) m.visible = vis; }
    // rosto
    const ex = { ...(e.expr || this.estadoExpr) };
    if (fera > 0) ex.fera = fera;
    ex.olhoX = (e.olhoX ?? olhoX); ex.olhoY = (e.olhoY ?? olhoY);
    ex.piscar = e.piscar || 0; ex.boca = e.boca || null;
    if (e.desenharRosto !== false) this.rosto.desenhar(ex);
    this.raiz.updateMatrixWorld(true);
  }

  _ciclo(rot, tipo, fase, vel) {
    const a = tipo === 'correr' ? 1.6 : 1.0;
    const s = Math.sin(fase), c = Math.cos(fase);
    const add = (n, v) => { rot[n] = rot[n] || [0, 0, 0]; rot[n] = rot[n].map((x, i) => x + v[i]); };
    add('coxaE', [-26 * a * s * vel, 0, 2]); add('coxaD', [26 * a * s * vel, 0, -2]);
    add('canelaE', [Math.max(0, -c) * 45 * a * vel + 6, 0, 0]); add('canelaD', [Math.max(0, c) * 45 * a * vel + 6, 0, 0]);
    add('peE', [8 * s * vel, 0, 0]); add('peD', [-8 * s * vel, 0, 0]);
    add('bracoE', [22 * a * s * vel, 0, 6]); add('bracoD', [-22 * a * s * vel, 0, -6]);
    add('antebracoE', [-18 - 14 * a * Math.max(0, s), 0, 0]); add('antebracoD', [-18 - 14 * a * Math.max(0, -s), 0, 0]);
    add('coluna', [tipo === 'correr' ? 12 : 3, 6 * s * vel, 0]); add('peito', [0, -8 * s * vel, 0]);
    this.J.quadril.position.y += Math.abs(Math.sin(fase)) * 0.025 * a * vel - 0.012 * vel;
  }
  _rastejar(rot, fase, vel) {
    const J = this.J, d = this.d;
    const incl = 62;
    J.quadril.rotation.x = incl * RAD;
    J.quadril.position.y = d.coxa + d.rPerna * 0.9;
    const s = Math.sin(fase) * vel, c = Math.cos(fase) * vel;
    rot.coxaE = [-incl - 4 - 14 * s, 0, 6]; rot.coxaD = [-incl - 4 + 14 * s, 0, -6];
    rot.canelaE = [92 + 6 * Math.max(0, c), 0, 0]; rot.canelaD = [92 + 6 * Math.max(0, -c), 0, 0];
    rot.peE = [40, 0, 0]; rot.peD = [40, 0, 0];
    rot.coluna = [-8, 4 * s, 0]; rot.peito = [-10, -4 * s, 0];
    rot.pescoco = [-34, 0, 0]; rot.cabeca = [-18, 0, 0];
    // braços apontando para o chão com passada (IK depois, se houver alvo; aqui aproximação por ângulo)
    rot.bracoE = [-incl + 6 - 22 * s, 0, 8]; rot.bracoD = [-incl + 6 + 22 * s, 0, -8];
    rot.antebracoE = [-14 - 18 * Math.max(0, s), 0, 0]; rot.antebracoD = [-14 - 18 * Math.max(0, -s), 0, 0];
    rot.maoE = [62, 0, 0]; rot.maoD = [62, 0, 0];
  }

  // IK analítico de dois ossos; alvo em coordenadas de mundo
  _ikBraco(s, alvo, peso = 1, dica) {
    const J = this.J, d = this.d;
    this._ik2(J['braco' + s], J['antebraco' + s], J['mao' + s], d.braco, d.antebraco + 0.04 * (J['mao' + s].userData.k || 1), alvo, peso, dica || new THREE.Vector3(s === 'E' ? 0.6 : -0.6, -0.8, -0.4));
  }
  _ikPerna(s, alvo, peso = 1) {
    const J = this.J, d = this.d;
    this._ik2(J['coxa' + s], J['canela' + s], J['pe' + s], d.coxa, d.canela + d.tornozelo, alvo, peso, new THREE.Vector3(0, 0.2, 1));
  }
  _ik2(j1, j2, j3, L1, L2, alvo, peso, dicaLocal) {
    j1.updateWorldMatrix(true, false);
    const S = new THREE.Vector3().setFromMatrixPosition(j1.matrixWorld);
    const T = alvo.clone();
    const ST = T.clone().sub(S); let dist = ST.length();
    dist = clamp(dist, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
    ST.normalize();
    const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
    const ang = Math.acos(cosA);
    // direção do cotovelo: dica no espaço do personagem
    const qR = new THREE.Quaternion(); this.raiz.getWorldQuaternion(qR);
    const dica = dicaLocal.clone().applyQuaternion(qR);
    const perp = dica.clone().sub(ST.clone().multiplyScalar(dica.dot(ST))).normalize();
    const E = S.clone().add(ST.clone().multiplyScalar(Math.cos(ang) * L1)).add(perp.multiplyScalar(Math.sin(ang) * L1));
    const W = S.clone().add(ST.clone().multiplyScalar(dist));
    // osso 1: -Y local aponta para E
    const pai1 = j1.parent; pai1.updateWorldMatrix(true, false);
    const qP1 = new THREE.Quaternion(); pai1.getWorldQuaternion(qP1);
    const dir1 = E.clone().sub(S).normalize().applyQuaternion(qP1.clone().invert());
    const q1 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir1);
    j1.quaternion.slerp(q1, peso); j1.updateWorldMatrix(true, false);
    const qW1 = new THREE.Quaternion(); j1.getWorldQuaternion(qW1);
    const dir2 = W.clone().sub(E).normalize().applyQuaternion(qW1.clone().invert());
    const q2 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir2);
    j2.quaternion.slerp(q2, peso); j2.updateWorldMatrix(true, true);
  }

  // pontos úteis em mundo
  ponto(nome) {
    const J = this.J, R = this.d.R;
    this.raiz.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    if (nome === 'cabeca' || nome === 'rosto') return J.cabeca.localToWorld(new THREE.Vector3(0, R * 0.92, 0));
    if (nome === 'olhos') return J.cabeca.localToWorld(new THREE.Vector3(0, R * 0.92, R * 0.95));
    if (nome === 'boca') return J.cabeca.localToWorld(new THREE.Vector3(0, R * 0.55, R * 0.97));
    if (nome === 'peito') return J.peito.localToWorld(new THREE.Vector3(0, this.d.tronco * 0.2, this.d.profTronco * 0.5));
    if (nome === 'maoE' || nome === 'maoD') return J[nome].localToWorld(new THREE.Vector3(0, -0.05 * (J[nome].userData.k || 1), 0));
    if (nome === 'pes') return v.setFromMatrixPosition(this.raiz.matrixWorld);
    if (J[nome]) return v.setFromMatrixPosition(J[nome].matrixWorld);
    return v.setFromMatrixPosition(this.raiz.matrixWorld);
  }
  raioCabeca() { return this.d.R; }
}
