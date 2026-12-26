// construções próprias deste episódio: torre do relógio, confeitaria, mini casas (bairro e frota), torrão de terra, quarto do Duca, sala da casa azul
import * as THREE from 'three';
import { M } from '/motor/cenarios.js';
import { malha, caixa, cilindro, esfera, toro, cone, tubo, novaId } from '/motor/geo.js';
import { basico, canvas, texDe, texPlaca } from '/motor/toon.js';
import { Lote, mat, sorteio, CASA, escurece } from './pecas.js';
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const grad = (c1, c2, op = {}) => basico({ cor: c1, ...op });

// ---------- torrão: a terra que sobe grudada embaixo da casa (com raiz e cano)
export function torrao(L, r, w = 8.4, d = 7, cz = -3.25, heroi = true) {
  const mt = [mat('#6b4a2f', { var: 0.4, grao: 9, rug: 1 }), mat('#573a24', { var: 0.4, grao: 9, rug: 1 }), mat('#7d5a3a', { var: 0.35, grao: 9, rug: 1 })], mr = mat('#8a6a45', { rug: 1 }), mc = M.t('#8f9aa3', { rug: 0.4, metal: 0.6 });
  L.add(B(w, 0.35, d), mt[0], [0, -0.3, cz]); L.add(B(4.4, 0.3, 2.3), mt[1], [CASA.PX, -0.28, 1.1]);
  const n = heroi ? 70 : 16; for (let i = 0; i < n; i++) { const k = r(), q = Math.sqrt(1 - k * 0.92), x = (r() - 0.5) * w * q, z = cz + (r() - 0.5) * d * q, s = (heroi ? 0.9 : 1.9) + r() * 0.9; L.add(B(s, s * 0.8, s), mt[i % 3], [x, -0.4 - k * 2.3, z], [r() * 0.5, r() * 3, r() * 0.5]); }
  if (heroi) { for (let i = 0; i < 11; i++) { const x = (r() - 0.5) * w * 0.6, z = cz + (r() - 0.5) * d * 0.6, y = -1.9 - r() * 0.6; L.add(tubo([[x, y + 0.7, z], [x + (r() - 0.5) * 0.7, y - 0.2, z + (r() - 0.5) * 0.7], [x + (r() - 0.5) * 1.3, y - 1.0 - r(), z + (r() - 0.5) * 1.3]], 0.045, 8, 5), mr); }
    for (const [x, z] of [[2.4, -1.4], [-2.2, -4.5]]) { L.add(cilindro(0.11, 0.11, 1.8, 10), mc, [x, -2.6, z]); L.add(cilindro(0.16, 0.16, 0.12, 10), mc, [x, -3.4, z]); } }
}
// ---------- mini casa: bairro no chão e frota no céu (geometria leve, junta por material)
export function miniCasa(L, mats, r, x, y, z, rot, chao) {
  const w = 6.5 + r() * 2, d = 5.5 + r() * 1.5, h = 2.8 + r() * 0.6 + (r() < 0.3 ? 2.4 : 0), p = mats.par[Math.floor(r() * mats.par.length)], t = mats.tel[Math.floor(r() * mats.tel.length)], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(chao ? 0 : (r() - 0.5) * 0.2, rot, chao ? 0 : (r() - 0.5) * 0.2)), o = new THREE.Vector3(x, y, z);
  const e = new THREE.Euler().setFromQuaternion(q), ad = (g, m, a, b, c, rr) => { const v = new THREE.Vector3(a, b, c).applyQuaternion(q).add(o); if (rr) { const q2 = q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rr))), e2 = new THREE.Euler().setFromQuaternion(q2); L.add(g, m, v.toArray(), [e2.x, e2.y, e2.z]); } else L.add(g, m, v.toArray(), [e.x, e.y, e.z]); };
  ad(B(w, h, d), p, 0, h / 2, 0); const al = 1.9, me = d / 2 + 0.45, an = Math.atan2(al, me), cp = Math.hypot(al, me);
  for (const s of [-1, 1]) ad(B(w + 0.8, 0.14, cp), t, 0, h + al / 2, s * me / 2, [s * an, 0, 0]);
  for (const s of [-1, 1]) ad(B(0.12, al * 0.62, d * 0.55), p, s * (w / 2 - 0.1), h + al * 0.3, 0);
  for (const s of [-1, 1]) { ad(B(1.25, 1.1, 0.06), r() < 0.85 ? mats.luz : mats.esc, s * w * 0.27, 1.7, d / 2 + 0.02); ad(B(1.25, 1.1, 0.06), r() < 0.7 ? mats.luz : mats.esc, s * w * 0.27, 1.7, -d / 2 - 0.02); if (h > 4) ad(B(1.1, 1.0, 0.06), r() < 0.8 ? mats.luz : mats.esc, s * w * 0.27, 4.1, d / 2 + 0.02); }
  for (const s of [-1, 1]) ad(B(0.06, 1.1, 1.2), r() < 0.7 ? mats.luz : mats.esc, s * (w / 2 + 0.02), 1.7, 0);
  ad(B(0.95, 2.0, 0.08), mats.por, 0, 1.0, d / 2 + 0.03);
  if (!chao) { ad(B(w * 0.98, 0.8, d * 0.98), mats.ter, 0, -0.4, 0); ad(B(w * 0.7, 0.9, d * 0.7), mats.ter, 0.2, -1.2, 0.1, [0, 0.3, 0]); ad(B(w * 0.38, 0.9, d * 0.38), mats.ter, -0.2, -2.0, 0, [0, 0.8, 0]); }
}
export function matsMini(noite) {
  const c = (a) => mat(noite ? escurece(a, 0.75) : a, { var: 0.1, rep: [2, 1] }), jl = basico({ cor: noite ? '#ffc66e' : '#5b6d80' }); if (noite) jl.color.multiplyScalar(1.7); else jl.color.multiplyScalar(0.9);
  return { par: ['#e6c98d', '#d98f73', '#cfd3a0', '#e9dcc3', '#e0a596', '#dcc48a', '#f0b56b'].map(c), tel: ['#a5452f', '#7a3f3a', '#8f5a3c', '#6e4a3c'].map(c), por: c('#6e3f2a'), ter: mat('#5e4129', { var: 0.35, rug: 1 }), luz: jl, esc: basico({ cor: noite ? '#1c2338' : '#46566a' }) };
}
// ---------- torre do relógio da praça
export function torre(cen, noite) {
  const g = new THREE.Group(), L = new Lote(), mP = mat('#e8dcc4', { piso: 'ladrilho', rep: [3, 9] }), mB = mat('#f6f0e2', { rug: 0.55, var: 0.05 }), mT = mat('#a5452f', { var: 0.25 }), mE = M.t('#2a2c36', { rug: 0.4, metal: 0.5 }), mO = M.t('#d9b04e', { rug: 0.3, metal: 0.8 });
  L.add(B(4.6, 0.5, 4.6), mB, [0, 0.2, 0]); L.add(B(4.0, 0.5, 4.0), mB, [0, 0.65, 0]); L.add(B(3.2, 9.4, 3.2), mP, [0, 5.4, 0]); for (const a of [-1, 1]) for (const b of [-1, 1]) L.add(B(0.42, 9.4, 0.42), mB, [a * 1.55, 5.4, b * 1.55]);
  for (const y of [1.2, 5.0, 9.8]) L.add(B(3.7, 0.28, 3.7), mB, [0, y, 0]); L.add(B(3.5, 3.4, 3.5), mP, [0, 11.6, 0]); for (const a of [-1, 1]) for (const b of [-1, 1]) L.add(B(0.46, 3.5, 0.46), mB, [a * 1.7, 11.6, b * 1.7]); L.add(B(4.2, 0.35, 4.2), mB, [0, 13.4, 0]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) L.add(B(0.3, 1.9, 0.3), mB, [a * 1.4, 14.5, b * 1.4]); L.add(B(3.6, 0.25, 3.6), mB, [0, 15.5, 0]); L.add(new THREE.ConeGeometry(2.9, 3.0, 4), mT, [0, 17.1, 0], [0, Math.PI / 4, 0]); L.add(esfera(0.2, 12, 8), mO, [0, 18.7, 0]);
  L.add(caixa(1.2, 2.2, 0.12, 0.04), mE, [0, 2.0, -1.66]); for (const y of [6.3, 8.2]) for (const [x, z, ry] of [[0, -1.63, 0], [0, 1.63, 0], [1.63, 0, 1.57], [-1.63, 0, 1.57]]) L.add(B(0.8, 1.2, 0.1), mE, [x, y, z], [0, ry, 0]);
  L.fechar(g); const sino = new THREE.Group(); sino.position.set(0, 15.2, 0); const s1 = malha(cilindro(0.28, 0.72, 0.95, 20), mO); s1.position.y = -0.65; sino.add(s1); const s2 = malha(esfera(0.3, 16, 10), mO); s2.position.y = -0.2; sino.add(s2); const s3 = malha(esfera(0.14, 12, 8), mE); s3.position.y = -1.18; sino.add(s3); g.add(sino);
  const c = canvas(1024, 1024), q = c.getContext('2d'); q.fillStyle = '#fff4d8'; q.beginPath(); q.arc(512, 512, 505, 0, 7); q.fill(); q.strokeStyle = '#c99b3f'; q.lineWidth = 26; q.beginPath(); q.arc(512, 512, 490, 0, 7); q.stroke(); q.fillStyle = '#1c1a22'; for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, l = i % 5 ? 16 : 38; q.save(); q.translate(512, 512); q.rotate(a); q.fillRect(i % 5 ? -3 : -7, -462, i % 5 ? 6 : 14, l); q.restore(); }
  q.font = '900 118px Montserrat'; q.textAlign = 'center'; q.textBaseline = 'middle'; for (let i = 1; i <= 12; i++) { const a = i * Math.PI / 6; q.fillText(i, 512 + Math.sin(a) * 356, 516 - Math.cos(a) * 356); }
  const mf = basico({ mapa: texDe(c) }); mf.color.multiplyScalar(noite ? 1.1 : 0.92); const pont = [], mk = M.t('#17141c', { rug: 0.5 });
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.rotation.y = i * Math.PI / 2 + Math.PI; f.position.set(0, 11.6, 0); const a = malha(toro(1.42, 0.12, 12, 48), mO); a.position.z = 1.78; f.add(a); const d = malha(new THREE.CircleGeometry(1.42, 48), mf, { sombra: false }); d.position.z = 1.775; f.add(d);
    const hm = new THREE.Group(), hh = new THREE.Group(), m = malha(caixa(0.09, 1.2, 0.03, 0.01), mk), h = malha(caixa(0.13, 0.82, 0.03, 0.01), mk); m.position.y = 0.46; h.position.y = 0.3; hm.add(m); hh.add(h); hm.position.z = 1.86; hh.position.z = 1.82; const p = malha(cilindro(0.1, 0.1, 0.14, 16), mO); p.rotation.x = Math.PI / 2; p.position.z = 1.84; f.add(hm, hh, p); pont.push([hm, hh]); g.add(f); }
  cen.add(g, 'torre'); cen.animados.push((t, e) => { const m = e.minutos ?? 420; for (const [hm, hh] of pont) { hm.rotation.z = -m * Math.PI / 30; hh.rotation.z = -m * Math.PI / 360; } sino.rotation.x = Math.sin(t * 5.2) * 0.42 * (e.sino ?? 0); }); return g;
}
// ---------- confeitaria com bolo gigante no telhado
export function confeitaria(noite) {
  const g = new THREE.Group(), L = new Lote(), mP = mat('#f7b7c9', { tabuas: true, n: 8, rep: [3, 1.5] }), mB = mat('#fff7ee', { rug: 0.5, var: 0.04 }), mC = mat('#8a4a34', { var: 0.15 }), mR = mat('#e8486f', { rug: 0.5, var: 0.05 }), mPed = mat('#c9b9ae', { piso: 'ladrilho', rep: [6, 1] });
  L.add(B(8.2, 0.6, 6.7), mPed, [0, 0.15, -3.25]); L.add(B(8, 3.4, 6.3), mP, [0, 2.0, -3.3]); L.add(B(8.4, 0.35, 6.8), mB, [0, 3.8, -3.25]);
  const v = basico({ cor: '#ffe3a8' }); v.color.multiplyScalar(noite ? 1.5 : 0.95); for (const x of [-2.4, 2.4]) { L.add(B(2.6, 1.9, 0.08), v, [x, 1.75, -0.12]); for (const s of [-1, 1]) L.add(caixa(0.12, 2.1, 0.16, 0.02), mB, [x + s * 1.35, 1.75, -0.06]); L.add(caixa(2.8, 0.14, 0.4, 0.02), mB, [x, 0.75, 0.05]); L.add(caixa(2.8, 0.12, 0.16, 0.02), mB, [x, 2.75, -0.06]);
    for (let i = 0; i < 3; i++) { L.add(cilindro(0.28, 0.28, 0.24, 18), [mC, mR, mB][i], [x - 0.8 + i * 0.8, 0.98, 0.08]); L.add(cilindro(0.29, 0.29, 0.07, 18), mB, [x - 0.8 + i * 0.8, 1.13, 0.08]); L.add(esfera(0.07, 10, 8), mR, [x - 0.8 + i * 0.8, 1.22, 0.08]); } }
  L.add(caixa(1.2, 2.2, 0.1, 0.02), mC, [0, 1.4, -0.1]); L.add(B(0.8, 1.2, 0.06), v, [0, 1.75, -0.03]); for (let i = 0; i < 14; i++) L.add(B(0.6, 0.07, 1.5), i % 2 ? mB : mR, [-3.9 + i * 0.6, 3.05, 0.6], [0.42, 0, 0]);
  const pl = malha(caixa(5.2, 1.0, 0.16, 0.05), M.t('#ffffff', { mapa: texPlaca('CONFEITARIA', { w: 1024, h: 196, fundo: '#fff7ee', cor: '#d5355f', corBorda: '#d5355f', ocupa: 0.7 }), unico: true, rug: 0.5 })); pl.position.set(0, 4.45, -0.1); g.add(pl);
  const y0 = 3.95; for (const [ra, h, y, m] of [[2.1, 1.1, 0.55, mC], [1.5, 1.0, 1.65, mR], [0.95, 0.9, 2.6, mC]]) { L.add(cilindro(ra, ra, h, 28), m, [0, y0 + y, -3.4]); L.add(cilindro(ra + 0.06, ra + 0.06, 0.26, 28), mB, [0, y0 + y + h / 2 - 0.05, -3.4]); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; L.add(esfera(0.17, 10, 8), mB, [Math.sin(a) * ra, y0 + y + h / 2 - 0.22 - (i % 2) * 0.12, -3.4 + Math.cos(a) * ra]); } }
  L.add(esfera(0.42, 18, 12), mR, [0, y0 + 3.4, -3.4]); L.add(cilindro(0.03, 0.03, 0.5, 6), mat('#3f7d3b'), [0.08, y0 + 3.9, -3.4], [0, 0, -0.3]);
  L.fechar(g); return g;
}
// ---------- quarto do Duca (dentro da janela grande da minha casa): x 0..3.85, z -0.2..-4.2
export function quarto({ g, L, F, mB, mPi, noite }) {
  const Y = CASA.PI0, mW = mat('#5f8f94', { var: 0.05, rep: [2, 2] }), mV = mat('#d8262f', { rug: 0.8, var: 0.12 }), mBr = mat('#f4efe6', { rug: 0.9, var: 0.06 }), mM = mat('#9a6a42', { tabuas: true, n: 5, rug: 0.5 }), mA = M.t('#ffc93c', { rug: 0.5 }), mE = M.t('#22252e', { rug: 0.4 });
  L.add(B(0.1, 3, 4.1), mW, [0.02, Y + 1.5, -2.2]); L.add(B(3.8, 3, 0.1), mW, [1.95, Y + 1.5, -4.25]); L.add(B(0.05, 3, 4.1), mW, [3.8, Y + 1.5, -2.2]); L.add(B(3.8, 0.08, 4.1), mBr, [1.95, Y + 2.96, -2.2]); for (const [a, w] of [[0.44, 0.85], [3.4, 0.8]]) L.add(B(w, 3, 0.04), mW, [a, Y + 1.5, -0.19]); L.add(B(2.1, 1.0, 0.04), mW, [1.9, Y + 0.5, -0.19]); L.add(B(2.1, 0.6, 0.04), mW, [1.9, Y + 2.65, -0.19]); L.add(B(2.2, 0.06, 0.42), mat('#c9bba4', { var: 0.05 }), [1.9, Y + 1.0, -0.2]);
  // cama encostada na parede do fundo
  L.add(caixa(2.3, 0.3, 1.25, 0.04), mM, [2.5, Y + 0.24, -3.45]); L.add(caixa(0.12, 1.05, 1.3, 0.04), mM, [3.68, Y + 0.55, -3.45]); L.add(caixa(0.1, 0.6, 1.3, 0.04), mM, [1.32, Y + 0.32, -3.45]); L.add(caixa(2.2, 0.24, 1.15, 0.08), mBr, [2.5, Y + 0.5, -3.45]); L.add(caixa(0.45, 0.17, 0.8, 0.08), mBr, [3.36, Y + 0.68, -3.45], [0, 0, 0.12]);
  const cob = malha(caixa(1.55, 0.2, 1.26, 0.09), mV); cob.position.set(2.15, Y + 0.66, -3.45); g.add(cob); F.cobertor = cob; L.add(caixa(0.3, 0.215, 1.28, 0.08), mBr, [2.8, Y + 0.665, -3.45]);
  // criado, luminária, prateleira, pôster, tapete, bola, escrivaninha
  L.add(caixa(0.5, 0.52, 0.5, 0.04), mM, [3.45, Y + 0.28, -2.45]); L.add(cilindro(0.1, 0.14, 0.05, 16), mE, [3.45, Y + 0.57, -2.45]); L.add(cilindro(0.02, 0.02, 0.3, 8), mE, [3.45, Y + 0.72, -2.45]); L.add(cilindro(0.09, 0.19, 0.22, 18), mA, [3.45, Y + 0.93, -2.45]);
  L.add(caixa(0.28, 0.06, 1.7, 0.02), mM, [0.2, Y + 1.9, -2.6]); const co = ['#d8262f', '#2f7f86', '#ffc93c', '#7a62c9', '#f4efe6'].map((c) => M.t(c, { rug: 0.7 })); for (let i = 0; i < 9; i++) L.add(caixa(0.2, 0.3 + (i % 3) * 0.05, 0.08, 0.01), co[i % 5], [0.2, Y + 2.08 + (i % 3) * 0.025, -3.3 + i * 0.1]); L.add(esfera(0.13, 16, 12), co[2], [0.2, Y + 2.06, -2.0]);
  const po = malha(caixa(0.95, 1.2, 0.03, 0.01), M.t('#ffffff', { mapa: texPlaca('FOGUETE', { w: 512, h: 640, fundo: '#23305c', cor: '#ffc93c', corBorda: '#ffc93c', ocupa: 0.6 }), unico: true, rug: 0.7 })); po.position.set(1.0, Y + 1.75, -4.18); g.add(po);
  L.add(caixa(2.2, 0.02, 1.6, 0.01), mat('#ffc93c', { piso: 'carpete' }), [1.6, Y + 0.035, -1.8]); L.add(caixa(1.7, 0.02, 1.15, 0.01), mat('#2f7f86', { piso: 'carpete' }), [1.6, Y + 0.045, -1.8]);
  const lam = new THREE.Group(); lam.position.set(1.9, Y + 2.92, -2.2); const f1 = malha(cilindro(0.012, 0.012, 0.6, 6), mE); f1.position.y = -0.3; lam.add(f1); const f2 = malha(cilindro(0.08, 0.24, 0.2, 18), mV); f2.position.y = -0.66; lam.add(f2); const f3m = basico({ cor: '#ffe9b8' }); f3m.color.multiplyScalar(noite ? 2 : 0.8); const f3 = malha(esfera(0.08, 12, 10), f3m, { sombra: false }); f3.position.y = -0.76; lam.add(f3); g.add(lam); F.lampada = lam;
  // folhas da janela (abrem pra fora) e cortina
  F.folhas = []; for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(1.9 + s * 1.0, Y + 1.65, 0.1); const m = malha(caixa(0.98, 1.28, 0.05, 0.015), mat('#2f7f86', { tabuas: true, n: 9, rug: 0.5 })); m.position.x = -s * 0.49; p.add(m); g.add(p); F.folhas.push([p, s]); }
  F.cortina = []; const mC = mat('#ffc93c', { var: 0.08, rug: 0.95 }); for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(1.9 + s * 1.1, Y + 1.62, -0.36); const Lc = new Lote(); for (let i = 0; i < 9; i++) Lc.add(cilindro(0.075, 0.085, 1.65, 8), mC, [-s * (0.06 + i * 0.125), 0, (i % 2) * 0.05]); Lc.fechar(p); g.add(p); F.cortina.push(p); } L.add(cilindro(0.025, 0.025, 2.7, 10), mM, [1.9, Y + 2.48, -0.36], [0, 0, Math.PI / 2]);
}
// ---------- sala da casa azul: escura, móveis cobertos, correntes que somem no chão
export function elo(L, m, x, y, z, k, rot) { L.add(toro(0.075 * k, 0.022 * k, 8, 16), m, [x, y, z], rot, [1, 1.45, 1]); }
export function correnteGrupo(pts, n, mats, k = 1) { // corrente por curva: devolve grupo e função que reposiciona os elos
  const g = new THREE.Group(), es = []; for (let i = 0; i < n; i++) { const o = malha(toro(0.075 * k, 0.022 * k, 8, 18), mats); o.scale.set(1, 1.5, 1); g.add(o); es.push(o); }
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), qr = new THREE.Quaternion(); const por = (p) => { const c = new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)), false, 'catmullrom', 0.5); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; es[i].position.copy(c.getPointAt(u)); const d = c.getTangentAt(u); q.setFromUnitVectors(up, d); qr.setFromAxisAngle(d, i % 2 ? Math.PI / 2 : 0); es[i].quaternion.copy(qr.multiply(q)); } }; por(pts); return { g, por };
}
export function salaAzul({ g, L, F, mD, noite }) {
  const Y = CASA.PI0, mW = mat('#7d7f86', { var: 0.08, rep: [3, 2] }), mR = mat('#5a4a40', { tabuas: true, n: 4, rep: [4, 1] }), mP = mat('#5e432f', { tabuas: true, n: 7, rep: [3, 3], rug: 0.35 }), mT = mat('#4a3a5c', { var: 0.1 }), mS = mat('#9a4c3f', { var: 0.12 }), mE = M.t('#8b8f98', { rug: 0.35, metal: 0.75 }), mBr = mat('#d9d3c4', { var: 0.1 });
  L.add(B(7.7, 0.06, 6.2), mP, [0, Y - 0.005, -3.25]); L.add(B(7.7, 3, 0.05), mW, [0, Y + 1.5, -6.28]); for (const s of [-1, 1]) L.add(B(0.05, 3, 6.2), mW, [s * 3.8, Y + 1.5, -3.25]); L.add(B(7.7, 0.08, 6.2), mBr, [0, Y + 2.96, -3.25]); L.add(B(7.7, 0.9, 0.07), mR, [0, Y + 0.45, -6.24]); for (const s of [-1, 1]) L.add(B(0.07, 0.9, 6.2), mR, [s * 3.78, Y + 0.45, -3.25]);
  // sofá, poltrona de balanço, mesa, estante com retratos e volante de caminhão na parede
  L.add(caixa(2.3, 0.45, 0.95, 0.1), mS, [2.3, Y + 0.25, -5.6]); L.add(caixa(2.3, 0.65, 0.28, 0.1), mS, [2.3, Y + 0.7, -6.0]); for (const s of [-1, 1]) L.add(caixa(0.26, 0.62, 0.95, 0.09), mS, [2.3 + s * 1.15, Y + 0.36, -5.6]);
  L.add(caixa(1.2, 0.07, 0.7, 0.02), mD, [2.2, Y + 0.5, -4.2]); for (const a of [-1, 1]) for (const b of [-1, 1]) L.add(B(0.07, 0.48, 0.07), mD, [2.2 + a * 0.5, Y + 0.24, -4.2 + b * 0.27]);
  L.add(caixa(1.9, 2.1, 0.4, 0.03), mD, [-2.6, Y + 1.05, -6.0]); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) L.add(caixa(0.4, 0.34, 0.05, 0.01), [mBr, mT, mS][(i + j) % 3], [-3.2 + i * 0.42, Y + 0.5 + j * 0.6, -5.78], [0.12, 0, 0]);
  L.add(toro(0.42, 0.045, 10, 32), M.t('#1c1c20', { rug: 0.5 }), [0.3, Y + 1.9, -6.2]); L.add(cilindro(0.12, 0.12, 0.06, 16), mE, [0.3, Y + 1.9, -6.18], [Math.PI / 2, 0, 0]); for (const a of [0, 2.1, 4.2]) L.add(B(0.05, 0.4, 0.03), mE, [0.3 + Math.sin(a) * 0.21, Y + 1.9 + Math.cos(a) * 0.21, -6.19], [0, 0, -a]);
  L.add(caixa(3.0, 0.02, 2.0, 0.01), mat('#5a4334', { piso: 'carpete' }), [0.3, Y + 0.035, -3.2]);
  // 4 correntes: argola na parede, caem, arrastam no chão e somem num buraco
  F.cor = []; const mb = M.t('#0a0a0c', { rug: 1 }); for (const [sx, z] of [[-1, -1.2], [1, -1.2], [-1, -5.0], [1, -3.4]]) { const x = sx * 3.66, xh = sx * 1.9; L.add(toro(0.13, 0.035, 10, 20), mE, [x, Y + 1.35, z], [0, 0, 0]); L.add(caixa(0.08, 0.36, 0.36, 0.02), mE, [sx * 3.74, Y + 1.35, z]); L.add(cilindro(0.17, 0.17, 0.02, 20), mb, [xh, Y + 0.03, z + 0.5]); L.add(toro(0.19, 0.04, 8, 20), mE, [xh, Y + 0.035, z + 0.5], [Math.PI / 2, 0, 0]);
    const f = (k) => [[x, Y + 1.25, z], [x - sx * 0.12, Y + 0.6 + k * 0.35, z + 0.05], [x - sx * (0.45 - k * 0.1), Y + 0.06 + k * 0.55, z + 0.12 + (1 - k) * 0.25], [xh + sx * 0.55, Y + 0.06 + k * 0.35, z + 0.5 - (1 - k) * 0.4], [xh, Y + 0.06, z + 0.5], [xh, Y - 0.3, z + 0.5]]; const c = correnteGrupo(f(0), 26, mE, 1.15); g.add(c.g); F.cor.push((k) => c.por(f(k))); }
  { const raio = new THREE.Mesh(B(0.01, 0.01, 0.01), mb); raio.visible = false; g.add(raio); }
}
export function mato(L, r, noite) { // casa azul: mato no telhado e em volta (esconde o pé da casa)
  const m = ['#4d8a3c', '#6aa043', '#3c6f35'].map((c) => mat(c, { var: 0.35, rug: 1 })), yt = CASA.PI0 + CASA.ALT; const tufo = (x, y, z, k) => { for (let i = 0; i < 6; i++) L.add(new THREE.ConeGeometry(0.05 * k, (0.35 + r() * 0.5) * k, 4), m[Math.floor(r() * 3)], [x + (r() - 0.5) * 0.25 * k, y + 0.2 * k, z + (r() - 0.5) * 0.25 * k], [(r() - 0.5) * 0.8, r() * 3, (r() - 0.5) * 0.8]); };
  for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 8.2, k = r(), s = i % 4 ? 1 : -1; tufo(x, yt + 2.3 * (1 - k) + 0.05, -3.25 + s * 3.8 * k, 1.0 + r() * 0.9); }
  for (let i = 0; i < 90; i++) { const l = i % 3, x = l === 0 ? (r() - 0.5) * 8.6 : (l === 1 ? -1 : 1) * (4.2 + r() * 0.5), z = l === 0 ? 0.35 + r() * 0.5 : -r() * 6.6; if (l === 0 && Math.abs(x - CASA.PX) < 2.3) continue; tufo(x, -0.05, z, 1.4 + r()); }
  for (let i = 0; i < 9; i++) { const x = (i % 2 ? 1 : -1) * (3.62 + r() * 0.3); for (let j = 0; j < 15; j++) L.add(caixa(0.17, 0.17, 0.07, 0.05, 1), m[j % 3], [x + (r() - 0.5) * 0.26, 0.35 + j * 0.2, 0.08 + r() * 0.05], [0, 0, r() * 2]); } // trepadeira
}
