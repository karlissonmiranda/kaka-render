// r6_extra.js — peças novas do boneco R6 (elenco do Duca): cabelos cacheados, jaqueta, polo, suspensório, saia, macacão, óculos redondo, tênis. Só entram quando o elenco pede.
import * as THREE from 'three';
import { caixa, cilindro, esfera, toro, novaId, fundir, colocar } from './geo.js';
import { canvas, texDe } from './toon.js';
import { sorteio } from './util.js';

const cubo = (u, k, r) => colocar(caixa(k * u, k * u, k * u, 0.36 * k * u, 3), [0, 0, 0], [r() * 0.9, r() * 0.9, r() * 0.9]);
export const CABELOS = new Set(['cachos', 'cachos_presos', 'chuquinhas', 'careca_lados', 'vovo', 'tigela', 'social']);
export function cabeloExtra(p, Cb, cab, sombra) {
  const u = p.u, w = p._hw / u, h = p._hh / u, d = p._hd / u, hc = p._hc / u, T = hc + h / 2, r = sorteio(p.semente + 3), L = [], id = novaId(), est = cab.estilo;
  const cor = sombra ? '#08070c' : cab.cor || '#4a2c1a', m = p._mat(cor, { borda: 0.12, rug: 0.8 });
  const j = (a) => (r() - 0.5) * a, bola = (x, y, z, k) => L.push(colocar(cubo(u, k, r), [x * u, y * u, z * u])), bl = (a, b, c, x, y, z, rot = [0, 0, 0], q = 0.1) => L.push(colocar(caixa(a * u, b * u, c * u, q * u), [x * u, y * u, z * u], rot));
  const capa = (baixo = 0.62) => { bl(w * 1.07, 0.24, d * 1.07, 0, T + 0.05, 0); bl(w * 1.07, h * baixo, 0.2, 0, T - h * baixo / 2, -d / 2 - 0.05); for (const s of [-1, 1]) bl(0.16, h * 0.42, d * 0.86, s * (w / 2 + 0.04), T - h * 0.18, -0.08); };
  if (est === 'cachos') { // volumoso: cúpula de cachos, laterais, nuca e franja solta
    capa(0.7);
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { const x = (a - 2) * 0.29, z = (b - 2) * 0.28; bola(x + j(0.08), T + 0.3 - (x * x + z * z) * 0.32 + j(0.1), z + j(0.08), 0.36 + r() * 0.1); }
    for (const s of [-1, 1]) for (let b = 0; b < 4; b++) for (let c = 0; c < 2 + (b < 2 ? 1 : 0); c++) bola(s * (w / 2 + 0.1) + j(0.05), T - 0.05 - c * 0.27 + j(0.06), -0.46 + b * 0.27 + j(0.05), 0.32 + r() * 0.07);
    for (let a = 0; a < 5; a++) for (let c = 0; c < 3; c++) bola((a - 2) * 0.28 + j(0.06), T - 0.02 - c * 0.28 + j(0.05), -d / 2 - 0.12 + j(0.04), 0.33 + r() * 0.08);
    for (const [x, y, k] of [[-0.52, 0.02, 0.3], [-0.27, 0.0, 0.33], [0.0, 0.05, 0.31], [0.27, -0.03, 0.34], [0.53, 0.0, 0.3]]) bola(x + j(0.03), T + y, d / 2 + 0.06, k);
  } else if (est === 'cachos_presos') { // coque cacheado alto e dois cachinhos soltos
    capa(0.62); for (let i = 0; i < 30; i++) { const a = i * 2.4, y = 1 - i / 14.5, q = Math.sqrt(Math.max(0, 1 - y * y)) * 0.36; bola(Math.cos(a) * q, T + 0.42 + y * 0.3, -0.26 + Math.sin(a) * q, 0.3 + r() * 0.05); }
    for (let a = 0; a < 5; a++) bola((a - 2) * 0.27, T + 0.08 + j(0.03), d / 2 - 0.02, 0.27); for (const s of [-1, 1]) for (let c = 0; c < 3; c++) bola(s * (w / 2 + 0.07), T - 0.34 - c * 0.2, d / 2 - 0.16 + j(0.05), 0.21 - c * 0.02);
  } else if (est === 'chuquinhas') { capa(0.62); for (let a = 0; a < 4; a++) bola((a - 1.5) * 0.3, T + 0.03, d / 2 + 0.03, 0.27);
    for (const s of [-1, 1]) for (let i = 0; i < 20; i++) { const a = i * 2.4, y = 1 - i / 9.5, q = Math.sqrt(Math.max(0, 1 - y * y)) * 0.27; bola(s * (w / 2 + 0.3) + Math.cos(a) * q, T + 0.22 + y * 0.25, -0.08 + Math.sin(a) * q, 0.27 + r() * 0.05); }
    const me = p._mat(sombra ? '#08070c' : cab.corLaco || '#ff5d8f', { rug: 0.5 }); for (const s of [-1, 1]) p._m(caixa(0.16 * u, 0.24 * u, 0.24 * u, 0.06 * u), me, Cb, [s * (w / 2 + 0.06) * u, (T + 0.08) * u, -0.08 * u], { id, rot: [0, 0, s * -0.5] });
  } else if (est === 'careca_lados') { for (const s of [-1, 1]) { bl(0.2, 0.34, d * 0.72, s * (w / 2 + 0.05), hc + 0.08, -0.16); for (let b = 0; b < 3; b++) bola(s * (w / 2 + 0.1), hc + 0.1 + j(0.08), -0.42 + b * 0.24, 0.26); } bl(w * 1.04, 0.36, 0.2, 0, hc + 0.05, -d / 2 - 0.04); for (let a = 0; a < 4; a++) bola((a - 1.5) * 0.3, hc + 0.05 + j(0.06), -d / 2 - 0.12, 0.27);
  } else if (est === 'vovo') { capa(0.7); for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const x = (a - 1.5) * 0.36, z = (b - 1.5) * 0.35; bola(x, T + 0.2 - (x * x + z * z) * 0.22 + j(0.05), z, 0.42); }
    for (const s of [-1, 1]) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) bola(s * (w / 2 + 0.1), T - 0.08 - c * 0.34, -0.38 + b * 0.33, 0.4); for (let a = 0; a < 4; a++) for (let c = 0; c < 2; c++) bola((a - 1.5) * 0.33, T - 0.1 - c * 0.34, -d / 2 - 0.1, 0.4); for (let a = 0; a < 4; a++) bola((a - 1.5) * 0.33, T + 0.05 + a * 0.02, d / 2 + 0.01, 0.31);
  } else if (est === 'tigela') { bl(w * 1.12, 0.34, d * 1.12, 0, T + 0.05, 0, [0, 0, 0], 0.15); bl(w * 1.12, h * 0.74, 0.22, 0, T - h * 0.36, -d / 2 - 0.05); for (const s of [-1, 1]) bl(0.17, h * 0.52, d * 1.0, s * (w / 2 + 0.05), T - h * 0.25, -0.03); for (let a = 0; a < 5; a++) bl(0.25, 0.27 + (a % 2) * 0.03, 0.14, (a - 2) * 0.245, T - 0.09, d / 2 + 0.05, [0.06, 0, (a - 2) * 0.03], 0.05);
  } else if (est === 'social') { capa(0.58); for (let a = 0; a < 5; a++) bl(0.3, 0.26 + a * 0.03, d * 1.02, (a - 2) * 0.25, T + 0.12 + a * 0.025, 0.02, [-0.06, 0, 0.1], 0.1); }
  p._m(fundir(L), m, Cb, [0, 0, 0], { id });
}

export function texFlores(cor, cores, sem = 5) { // florzinhas miúdas para vestido
  const c = canvas(512, 512), g = c.getContext('2d'), r = sorteio(sem); g.fillStyle = cor; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 46; i++) { const x = (i % 7) * 73 + 36 + (r() - 0.5) * 30 + (Math.floor(i / 7) % 2) * 30, y = Math.floor(i / 7) * 73 + 36 + (r() - 0.5) * 26, k = 11 + r() * 5, a0 = r() * 6; g.fillStyle = '#4f8a5b'; g.beginPath(); g.ellipse(x + 17, y + 13, 11, 5, 0.6, 0, 7); g.fill(); g.fillStyle = cores[i % cores.length]; for (let q = 0; q < 5; q++) { const a = a0 + q * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * k * 0.85, y + Math.sin(a) * k * 0.85, k * 0.62, 0, 7); g.fill(); } g.fillStyle = '#ffd75e'; g.beginPath(); g.arc(x, y, k * 0.42, 0, 7); g.fill(); }
  return texDe(c);
}
export function texXadrez(c1, c2, c3) { const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = c1; g.fillRect(0, 0, 512, 512); for (const [cor, larg, desl, al] of [[c2, 52, 0, 0.55], [c3, 10, 82, 0.8]]) { g.fillStyle = cor; g.globalAlpha = al; for (let i = 0; i < 4; i++) { g.fillRect(i * 128 + desl, 0, larg, 512); g.fillRect(0, i * 128 + desl, 512, larg); } } g.globalAlpha = 1; return texDe(c); }
export function texRiscas(c1, c2, n = 7) { const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = c1; g.fillRect(0, 0, 512, 512); g.fillStyle = c2; for (let i = 0; i < n; i++) g.fillRect(0, (i + 0.3) * 512 / n, 512, 512 / n * 0.42); return texDe(c); }
export function mapaTotal(t) { return !t ? null : t.tipo === 'flores' ? texFlores(t.cor, t.cores) : t.tipo === 'xadrez' ? texXadrez(t.cor, t.cor2, t.cor3) : texRiscas(t.cor, t.cor2, t.n); }

function saiaGeo(w, h, d, abre, r) { const g = caixa(w, h, d, r, 4).clone(), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + abre * Math.pow(Math.max(0, (h / 2 - P.getY(i)) / h), 1.2); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * (1 + (k - 1) * 1.7)); } g.computeVertexNormals(); return g; }

export function roupaExtra(p, roupa, sombra) {
  const u = p.u, J = p.J, Pe = J.peito, Q = J.quadril, z = p.d.profTronco / 2 / u, M = (c, op = {}) => p._mat(sombra ? '#08070c' : c, { borda: 0.06, ...op });
  const P = (pai, a, b, c, m, x, y, w, rot, q = 0.04) => p._m(caixa(a * u, b * u, c * u, q * u), m, pai, [x * u, y * u, w * u], { id, ...(rot ? { rot } : {}) }); let id = novaId();
  const lados = [['E', 1], ['D', -1]];
  if (roupa.jaqueta) { const q = roupa.jaqueta, mj = M(q.cor, { rug: 0.6 }), mb = M(q.cor2 || '#ffffff', { rug: 0.85 }), mr = M(q.cor, { rug: 0.9 }), mm = M('#e9edf2', { rug: 0.25, metal: 0.7 });
    P(Pe, 2.14, 1.86, 0.62, mj, 0, 0.05, -0.25, null, 0.08); for (const s of [-1, 1]) { P(Pe, 0.76, 1.86, 0.62, mj, s * 0.69, 0.05, 0.26, null, 0.08); P(Pe, 0.78, 0.24, 0.64, mb, s * 0.69, -0.95, 0.26, null, 0.06); P(Pe, 0.79, 0.05, 0.655, mr, s * 0.69, -0.95, 0.26, null, 0.02);
      P(Pe, 0.2, 0.5, 0.1, mb, s * 0.36, 0.8, z + 0.07, [0, 0, s * -0.34], 0.05); P(Pe, 0.34, 0.06, 0.05, mb, s * 0.76, -0.42, z + 0.07, [0, 0, s * 0.5], 0.02); P(Pe, 0.05, 1.8, 0.03, mb, s * 0.325, 0.02, z + 0.075, null, 0.01); }
    P(Pe, 2.16, 0.24, 0.64, mb, 0, -0.95, -0.25, null, 0.06); P(Pe, 2.17, 0.05, 0.655, mr, 0, -0.95, -0.25, null, 0.02); P(Pe, 1.0, 0.24, 0.24, mb, 0, 1.0, -0.4, null, 0.08);
    for (let i = 0; i < 4; i++) p._m(cilindro(0.05 * u, 0.05 * u, 0.04 * u, 14), mm, Pe, [0.42 * u, (0.45 - i * 0.38) * u, (z + 0.09) * u], { id, rot: [Math.PI / 2, 0, 0] });
    for (const [n] of lados) { P(J['antebraco' + n], 1.04, 0.2, 1.04, mj, 0, -0.62, 0, null, 0.06); P(J['antebraco' + n], 1.05, 0.05, 1.05, mb, 0, -0.62, 0, null, 0.02); }
  }
  if (roupa.polo) { const mg = M(roupa.polo.gola || '#ffffff', { rug: 0.8 }); for (const s of [-1, 1]) P(Pe, 0.5, 0.2, 0.12, mg, s * 0.24, 0.9, z + 0.05, [0.1, 0, s * -0.42], 0.05); P(Pe, 0.96, 0.18, 0.3, mg, 0, 1.0, -0.36, null, 0.06); P(Pe, 0.2, 0.6, 0.04, mg, 0, 0.56, z + 0.02, null, 0.015); const mb = M('#3a3a3a', { rug: 0.4 }); for (let i = 0; i < 2; i++) p._m(cilindro(0.04 * u, 0.04 * u, 0.04 * u, 12), mb, Pe, [0, (0.62 - i * 0.24) * u, (z + 0.05) * u], { id, rot: [Math.PI / 2, 0, 0] }); }
  if (roupa.cinto) { const mc = M(roupa.cinto, { rug: 0.5 }), mf = M('#d9b45a', { rug: 0.3, metal: 0.8 }); P(Q, 2.04, 0.17, 1.05, mc, 0, 0.02, 0, null, 0.04); P(Q, 0.26, 0.2, 0.05, mf, 0, 0.02, z + 0.04, null, 0.02); }
  if (roupa.suspensorio) { const ms = M(roupa.suspensorio, { rug: 0.75 }), mf = M('#d9b45a', { rug: 0.3, metal: 0.8 }); for (const s of [-1, 1]) { P(Pe, 0.2, 2.0, 0.06, ms, s * 0.6, 0, z + 0.03, null, 0.02); P(Pe, 0.2, 2.0, 0.06, ms, s * 0.5, 0, -z - 0.03, [0, 0, s * 0.12], 0.02); P(Pe, 0.2, 0.06, 1.1, ms, s * 0.6, 1.0, 0, null, 0.02); P(Pe, 0.26, 0.16, 0.08, mf, s * 0.6, -0.78, z + 0.05, null, 0.03); } }
  if (roupa.saia) { const q = roupa.saia, t = mapaTotal(q.total), m = t && !sombra ? p._mat('#ffffff', { mapa: t, borda: 0.06, rug: 0.85 }) : M(q.cor || '#3f6fb0'); p._m(saiaGeo(2.08 * u, (q.comp || 1.25) * u, 1.08 * u, q.abre ?? 0.16, 0.1 * u), m, Q, [0, (0.1 - (q.comp || 1.25) / 2) * u, 0], { id }); if (q.barra) p._m(saiaGeo(2.08 * u * (1 + (q.abre ?? 0.16)), 0.09 * u, 1.08 * u * (1 + (q.abre ?? 0.16) * 1.7), 0.01, 0.03 * u), M(q.barra), Q, [0, (0.13 - (q.comp || 1.25)) * u, 0], { id }); if (q.faixa) P(Q, 2.12, 0.18, 1.12, M(q.faixa), 0, 0.1, 0, null, 0.05); }
  if (roupa.macacao) { const m = M(roupa.macacao, { rug: 0.85 }), mb = M('#ffd75e', { rug: 0.4 }); P(Pe, 1.3, 1.02, 0.1, m, 0, -0.36, z + 0.03, null, 0.05); P(Pe, 2.06, 0.5, 1.06, m, 0, -0.78, 0, null, 0.05); P(Pe, 0.62, 0.44, 0.05, m, 0, -0.32, z + 0.1, null, 0.05); for (const s of [-1, 1]) { P(Pe, 0.24, 0.98, 0.08, m, s * 0.5, 0.55, z + 0.02, null, 0.03); P(Pe, 0.24, 0.08, 1.08, m, s * 0.5, 1.0, 0, null, 0.03); P(Pe, 0.24, 1.7, 0.08, m, s * 0.44, 0.15, -z - 0.02, [0, 0, s * 0.08], 0.03); p._m(cilindro(0.09 * u, 0.09 * u, 0.06 * u, 16), mb, Pe, [s * 0.5 * u, 0.06 * u, (z + 0.1) * u], { id, rot: [Math.PI / 2, 0, 0] }); } }
  if (roupa.colar) { const m = M(roupa.colar, { rug: 0.3 }); for (let i = 0; i < 9; i++) { const a = (i - 4) / 4; p._m(esfera(0.055 * u, 14, 10), m, Pe, [a * 0.46 * u, (0.72 + a * a * 0.24) * u, (z + 0.03) * u], { id }); } }
  if (roupa.golaRedonda) P(Pe, 0.86, 0.1, 0.06, M(roupa.golaRedonda), 0, 0.95, z + 0.02, null, 0.03);
  if (roupa.tenis) { const ms = M(roupa.tenis.sola || '#ffffff', { rug: 0.8 }), mc = M(roupa.tenis.cadarco || '#ffffff', { rug: 0.9 }), md = M(roupa.tenis.detalhe || '#d33a3a', { rug: 0.7 }), tz = -p.d.tornozelo / u; for (const [n, s] of lados) { const F = J['pe' + n]; P(F, 1.06, 0.1, 1.26, ms, 0, tz + 0.05, 0.08, null, 0.04); for (let i = 0; i < 3; i++) P(F, 0.5, 0.04, 0.06, mc, 0, tz + 0.29, 0.34 + i * 0.12, null, 0.015); P(F, 0.03, 0.1, 0.5, md, s * 0.515, tz + 0.18, 0.05, null, 0.01); } }
}
export function oculosRedondo(p, a, Cb, m) { const u = p.u, hd = p._hd / u, hw = p._hw / u, y = (p._hc / u + (a.y ?? 0.1)), R = a.raio || 0.21, X = a.x || 0.25, mm = m(a.cor || '#1d1d22', { rug: 0.35 }), ml = m('#cfe8ff', { transp: true, opac: 0.16, rug: 0.05 }), id = novaId(), k = [0, 0, 0];
  for (const s of [-1, 1]) { p._m(toro(R * u, 0.028 * u, 10, 36), mm, Cb, [s * X * u, y * u, (hd / 2 + 0.07) * u], { id }); { const l = p._m(cilindro(R * u, R * u, 0.01 * u, 30), ml, Cb, [s * X * u, y * u, (hd / 2 + 0.068) * u], { id, semTraco: true, sombra: false, rot: [Math.PI / 2, 0, 0] }); l.renderOrder = 20; l.material.depthWrite = false; } p._m(caixa(0.045 * u, 0.045 * u, hd * 0.62 * u, 0.015 * u), mm, Cb, [s * (hw / 2 + 0.03) * u, (y + 0.03) * u, hd * 0.24 * u], { id }); p._m(caixa((hw / 2 - X - R + 0.05) * u, 0.045 * u, 0.045 * u, 0.015 * u), mm, Cb, [s * (hw / 2 + X + R) / 2 * u, (y + 0.03) * u, (hd / 2 + 0.05) * u], { id }); }
  p._m(caixa((2 * X - 2 * R + 0.04) * u, 0.045 * u, 0.045 * u, 0.015 * u), mm, Cb, [0, (y + 0.03) * u, (hd / 2 + 0.08) * u], { id }); }
