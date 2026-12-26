// peças do episódio: lote por material, sapatos caprichados, casa com varanda e telhado que sai, árvores, poste.
import * as THREE from 'three';
import { M } from '/motor/cenarios.js';
import { malha, caixa, cilindro, esfera, toro, cone, fundir, novaId } from '/motor/geo.js';
import { basico, canvas, texDe, texRuido, texPiso, texPlaca } from '/motor/toon.js';
import { sorteio } from '/motor/util.js';
export const escurece = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
export class Lote {
  constructor() { this.por = new Map(); }
  add(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], esc = [1, 1, 1]) { const g = geo.clone(); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...esc))); if (!this.por.has(mat)) this.por.set(mat, []); this.por.get(mat).push(g); }
  fechar(grupo, op = {}) { for (const [mat, gs] of this.por) grupo.add(malha(fundir(gs), mat, { id: novaId(), ...op })); this.por.clear(); }
}
const esc = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
// tábuas horizontais da parede: textura de cor + relevo (sombra na emenda)
export function texTabuas(cor, rep = [1, 1], n = 8, sem = 5) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = sorteio(sem), h = S / n;
  for (let i = 0; i < n; i++) { g.fillStyle = esc(cor, 0.92 + r() * 0.14); g.fillRect(0, i * h, S, h); const gr = g.createLinearGradient(0, i * h, 0, (i + 1) * h); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(0.93, 'rgba(0,0,0,0.2)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = gr; g.fillRect(0, i * h, S, h);
    for (let k = 0; k < 9; k++) { g.strokeStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`; g.lineWidth = 1; const y = i * h + r() * h * 0.85; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S * 0.3, y + r() * 6 - 3, S * 0.7, y + r() * 6 - 3, S, y); g.stroke(); } }
  return texDe(c, rep);
}
const _mm = new Map();
export function mat(cor, op = {}) { const k = cor + JSON.stringify(op); if (!_mm.has(k)) _mm.set(k, _mat(cor, op)); return _mm.get(k); }
function _mat(cor, op) { const mapa = op.tabuas ? texTabuas(cor, op.rep, op.n, op.sem) : op.piso ? texPiso(op.piso, cor, { rep: op.rep }) : texRuido(cor, { rep: op.rep || [1, 1], var: op.var ?? 0.14, grao: op.grao }); return M.t('#ffffff', { mapa, unico: true, rug: op.rug ?? 0.7, relevo: op.relevo ?? !!(op.tabuas || op.piso), relevoK: op.relevoK ?? 1.5, borda: 0.05, metal: op.metal }); }

// ---------- sapatos (um par, bico para +Z). tipo: pai | mae | kaka | bota
export function par(tipo) {
  const g = new THREE.Group();
  const T = { pai: { c: '#5a3620', sola: '#1d1511', cad: '#2a1a10', rug: 0.32, w: 0.15, l: 0.36, h: 0.115 }, mae: { c: '#c9283c', sola: '#f3ede2', cad: '#ffffff', rug: 0.45, w: 0.125, l: 0.3, h: 0.1 }, kaka: { c: '#f4f4f1', sola: '#f07a12', cad: '#f07a12', rug: 0.5, w: 0.145, l: 0.33, h: 0.115, faixa: '#f07a12' }, bota: { c: '#3a3a2c', sola: '#14120e', cad: '#8a7a52', rug: 0.85, w: 0.175, l: 0.42, h: 0.13, cano: 0.24 } }[tipo];
  const mc = mat(T.c, { rug: T.rug, var: tipo === 'bota' ? 0.5 : 0.1, grao: tipo === 'bota' ? 9 : 4 }), ms = mat(T.sola, { rug: 0.85, var: 0.08 }), mk = M.t(T.cad, { rug: 0.8 }), mi = M.t('#17120f', { rug: 1 }), ml = mat('#4e3a22', { rug: 0.95, var: 0.35 });
  for (const s of [-1, 1]) {
    const p = new THREE.Group(), { w, l, h } = T, add = (geo, m, x, y, z, rx = 0, e) => { const o = malha(geo, m); o.position.set(x, y, z); o.rotation.x = rx; if (e) o.scale.set(...e); p.add(o); return o; };
    add(caixa(w * 1.08, 0.034, l * 1.02, 0.016), ms, 0, 0.017, 0); if (tipo === 'bota' || tipo === 'pai') add(caixa(w * 1.02, 0.03, l * 0.3, 0.01), ms, 0, 0.012, -l * 0.34);
    add(caixa(w, h * 0.72, l * 0.97, 0.036), mc, 0, 0.03 + h * 0.34, 0);                                  // corpo
    add(esfera(0.5, 24, 16), mc, 0, 0.034 + h * 0.36, l * 0.3, 0, [w * 1.02, h * 0.98, l * 0.44]);              // bico arredondado
    const ch = T.cano || h * 0.5; add(caixa(w * 0.92, ch, l * 0.52, 0.03), mc, 0, 0.03 + h * 0.62 + ch / 2, -l * 0.2);                 // cano
    add(caixa(w * 0.66, 0.012, l * 0.38, 0.005), mi, 0, 0.032 + h * 0.62 + ch, -l * 0.21);                                       // boca (escura)
    const gola = add(toro(0.5, 0.07, 10, 28), mc, 0, 0.03 + h * 0.62 + ch, -l * 0.2, Math.PI / 2, [w * 0.84, l * 0.47, 0.13]); gola.castShadow = false;
    add(caixa(w * 0.5, 0.014, l * 0.34, 0.006), mc, 0, 0.055 + h * 0.86, l * 0.12, 0.42);                                            // língua
    for (let i = 0; i < 4; i++) { const y = 0.066 + h * 0.98 - i * 0.017, z = l * (0.05 + i * 0.058); for (const q of [-1, 1]) { const o = add(caixa(w * 0.62, 0.009, 0.011, 0.004), mk, 0, y, z, 0.42); o.rotation.y = q * 0.32; } }
    for (const q of [-1, 1]) { const o = add(toro(0.021, 0.0045, 6, 14), mk, q * 0.024, 0.088 + h * 0.98, l * 0.035, 1.1); o.rotation.y = q * 0.5; }              // laço
    if (T.faixa) for (const q of [-1, 1]) for (let i = 0; i < 3; i++) add(caixa(0.004, h * 0.55, 0.017, 0.0015), mk, q * (w / 2 + 0.001), 0.04 + h * 0.36, -l * 0.02 + i * 0.032, 0.35);
    if (tipo === 'mae') add(caixa(w * 0.99, 0.016, l * 0.2, 0.006), ms, 0, 0.05, l * 0.4);
    if (tipo === 'bota') { const r = sorteio(s + 9); for (let i = 0; i < 26; i++) { const a = r() * 6.28, y = 0.012 + r() * r() * 0.12; const o = add(esfera(0.5, 8, 6), ml, Math.cos(a) * w * 0.52, y, Math.sin(a) * l * 0.5, 0, [0.03 + r() * 0.03, 0.02 + r() * 0.03, 0.03 + r() * 0.035]); o.rotation.y = a; } if (s > 0) p.rotation.z = 0; }
    p.position.x = s * (w * 0.62); p.rotation.y = s * 0.07; g.add(p);
  }
  return g;
}

// ---------- casa: frente em z=0 olhando para +Z, piso em y=0.3, 8 m de frente × 6,5 de fundo
const L8 = 8, FU = 6.5, PI0 = 0.3, ALT = 3.0, PX = -1.0, PW = 1.04, PH = 2.02;
const bx = (heroi) => (w, h, d, r, s) => heroi ? caixa(w, h, d, r, 1) : new THREE.BoxGeometry(w, h, d); // longe: bloco simples (leve)
export function telhado(cor, sem = 1, heroi = true) { const tl = bx(heroi); // origem no topo das paredes, centro da casa
  const g = new THREE.Group(), L = new Lote(), r = sorteio(sem), alt = 2.3, meia = FU / 2 + 0.55, ang = Math.atan2(alt, meia), comp = Math.hypot(alt, meia);
  const tons = [0.86, 1, 1.14].map((k) => mat(esc(cor, k), { rug: 0.75, var: 0.2 })), mV = mat('#e9e2d2', { tabuas: true, n: 10, rep: [1, 1] }), mM = mat('#7a5535', { tabuas: true, n: 3 }), mB = mat('#f3eee2', { rug: 0.6 });
  for (const s of [-1, 1]) {
    L.add(new THREE.BoxGeometry(L8 + 0.9, 0.09, comp), mM, [0, alt / 2 - 0.06, s * meia / 2], [s * ang, 0, 0]);
    const nl = 13, nc = 17, dl = comp / nl, dc = (L8 + 0.96) / nc;
    for (let i = 0; i < nl; i++) for (let j = 0; j < nc; j++) { const k = (i + 0.5) / nl, x = -(L8 + 0.96) / 2 + (j + 0.5 + (i % 2 ? 0.25 : -0.25)) * dc; L.add(tl(dc * 0.95, 0.075, dl * 1.3, 0.022, 1), tons[Math.floor(r() * 3)], [x, alt * (1 - k) + 0.05, s * meia * k], [s * (ang - 0.075), (r() - 0.5) * 0.03, 0]); }
    for (const x of [-1, 1]) L.add(new THREE.BoxGeometry(0.1, 0.24, comp + 0.05), mB, [x * (L8 / 2 + 0.5), alt / 2 - 0.02, s * meia / 2], [s * ang, 0, 0]);
    L.add(new THREE.BoxGeometry(L8 + 1.05, 0.16, 0.14), mB, [0, -0.04, s * (meia + 0.05)]);
  }
  for (let j = 0; j < 14; j++) L.add(caixa(0.7, 0.16, 0.34, 0.06, 1), tons[1], [-L8 / 2 - 0.2 + j * 0.65, alt + 0.1, 0]);
  const sh = new THREE.Shape([new THREE.Vector2(-FU / 2, 0), new THREE.Vector2(FU / 2, 0), new THREE.Vector2(0, alt * (FU / 2) / meia)]), tri = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false });
  for (const x of [-1, 1]) L.add(tri, mV, [x * (L8 / 2 - 0.07) - 0.07, 0, 0], [0, Math.PI / 2, 0]);
  const mT = mat('#9c5546', { piso: 'ladrilho', rep: [1, 2] }); L.add(caixa(0.8, 1.7, 0.7, 0.03), mT, [2.2, alt + 0.1, -1.1]); L.add(caixa(1.0, 0.16, 0.9, 0.04), mB, [2.2, alt + 1.0, -1.1]);
  L.fechar(g); return g;
}
export function casa(cen, op) { // op: nome, cor, telha, corPorta, interior, aberta, num, luz, vela(semente)
  const g = new THREE.Group(), L = new Lote(), id = op.nome, noite = op.noite, F = {}, heroi = op.heroi !== false, cx = bx(heroi);
  const mP = mat(op.cor, { tabuas: true, n: 8, rep: [3, 1.5], sem: op.sem % 3 }), mB = mat('#f4efe4', { rug: 0.55, var: 0.06 }), mD = mat('#8d6846', { tabuas: true, n: 7, rep: [1, 1], rug: 0.55 }), mPed = mat('#8b8780', { piso: 'ladrilho', rep: [6, 1] }), mI = mat(op.corInt || '#d9c8a8', { var: 0.06, rep: [2, 2] }), mPi = mat('#7b5233', { tabuas: true, n: 7, rep: [2, 3], rug: 0.4 }), mE = M.t('#23222a', { rug: 0.4, metal: 0.6 });
  const pa = (w, h, x, y, z, m = mP, d = 0.16) => L.add(new THREE.BoxGeometry(w, h, d), m, [x, y, z]);
  L.add(new THREE.BoxGeometry(L8 + 0.2, PI0 + 0.3, FU + 0.2), mPed, [0, PI0 / 2 - 0.15, -FU / 2]);
  // frente com vão da porta e das duas janelas
  const x0 = -L8 / 2, x1 = L8 / 2, pe = PX - PW / 2, pd = PX + PW / 2, J = [{ x: -2.75, w: 1.35 }, { x: 1.9, w: 2.0 }], jy = 1.0, jh = 1.3, yb = PI0, yt = PI0 + ALT;
  const col = (a, b) => pa(b - a, ALT, (a + b) / 2, PI0 + ALT / 2, -0.08), vao = (a, b) => { pa(b - a, jy, (a + b) / 2, yb + jy / 2, -0.08); pa(b - a, ALT - jy - jh, (a + b) / 2, yt - (ALT - jy - jh) / 2, -0.08); };
  col(x0, J[0].x - J[0].w / 2); vao(J[0].x - J[0].w / 2, J[0].x + J[0].w / 2); col(J[0].x + J[0].w / 2, pe); pa(PW, ALT - PH, PX, yt - (ALT - PH) / 2, -0.08); col(pd, J[1].x - J[1].w / 2); vao(J[1].x - J[1].w / 2, J[1].x + J[1].w / 2); col(J[1].x + J[1].w / 2, x1);
  pa(L8, ALT, 0, PI0 + ALT / 2, -FU + 0.08); for (const s of [-1, 1]) { L.add(new THREE.BoxGeometry(0.16, ALT, FU), mP, [s * (L8 / 2 - 0.08), PI0 + ALT / 2, -FU / 2]); for (const z of [0, -FU]) L.add(caixa(0.24, ALT + 0.04, 0.24, 0.02), mB, [s * (L8 / 2 - 0.06), PI0 + ALT / 2, z + (z ? 0.06 : -0.06)]); }
  L.add(new THREE.BoxGeometry(L8 + 0.16, 0.18, 0.26), mB, [0, yt - 0.06, -0.06]);
  // janelas: moldura, travessas, cortina e o brilho de dentro
  const quente = op.luz ?? 1;
  for (const [k, j] of J.entries()) {
    const y = yb + jy + jh / 2; for (const s of [-1, 1]) { L.add(caixa(0.12, jh + 0.24, 0.14, 0.02), mB, [j.x + s * (j.w / 2 + 0.04), y, 0.03]); L.add(caixa(j.w + 0.3, 0.12, s < 0 ? 0.26 : 0.16, 0.02), mB, [j.x, y + s * (jh / 2 + 0.05), s < 0 ? 0.08 : 0.04]); }
    if (!(k && op.interior === 'quarto')) { L.add(new THREE.BoxGeometry(0.05, jh, 0.06), mB, [j.x, y, -0.05]); L.add(new THREE.BoxGeometry(j.w, 0.05, 0.06), mB, [j.x, y + 0.1, -0.05]); }
    if (k && op.interior === 'quarto') continue; const c = canvas(256, 256), q = c.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, 256); if (op.azul) { q.fillStyle = '#26344f'; q.fillRect(0, 0, 256, 256); for (let i = 0; i < 16; i++) { q.fillStyle = i % 2 ? '#33476b' : '#1f2b44'; q.fillRect(i * 16, 0, 16, 256); } q.fillStyle = 'rgba(0,0,0,.35)'; q.fillRect(126, 0, 5, 256); const mv = basico({ mapa: texDe(c) }); mv.color.multiplyScalar(noite ? 0.5 : 0.85); const v = malha(new THREE.PlaneGeometry(j.w, jh), mv, { sombra: false, recebe: false }); v.position.set(j.x, y, -0.13); g.add(v); (F.vidros = F.vidros || []).push(v); continue; } gr.addColorStop(0, '#ffcf86'); gr.addColorStop(1, '#d9853c'); q.fillStyle = gr; q.fillRect(0, 0, 256, 256); for (const s of [0, 1]) for (let i = 0; i < 6; i++) { q.fillStyle = i % 2 ? '#b8492f' : '#d2603c'; q.fillRect(s ? 256 - 13 * (i + 1) : 13 * i, 0, 13, 256); } q.fillStyle = 'rgba(70,35,15,.8)'; for (const [x, y, w] of (k ? [[98, 118, 40], [140, 138, 34], [172, 166, 28]] : [[128, 130, 60]])) { q.fillRect(x - w / 2, y + 24, w, 256); q.fillRect(x - w * 0.28, y - w * 0.22, w * 0.56, w * 0.95); }
    const mv = basico({ mapa: texDe(c) }); mv.color.multiplyScalar(noite ? 1.5 * quente * (k ? 1 : 0.55) : 0.16); const v = malha(new THREE.PlaneGeometry(j.w, jh), mv, { sombra: false, recebe: false }); v.position.set(j.x, y, -0.13); g.add(v);
    if (k && !op.azul && op.interior !== 'quarto') { L.add(caixa(j.w + 0.1, 0.26, 0.3, 0.03), mD, [j.x, yb + jy - 0.28, 0.2]); const r = sorteio(op.sem + 3), cf = ['#e6455a', '#ffd04a', '#f4f1ff'].map((x) => M.t(x, { rug: 0.8 })), mf = mat('#3f7d3b', { var: 0.3 }); for (let i = 0; i < (heroi ? 15 : 0); i++) { const x = j.x - j.w / 2 + 0.05 + i * j.w / 15, h = 0.08 + r() * 0.12; L.add(caixa(0.14, 0.16, 0.16, 0.05, 1), mf, [x, yb + jy - 0.12, 0.2 + r() * 0.06], [r(), r(), 0]); L.add(caixa(0.085, 0.085, 0.085, 0.03, 1), cf[i % 3], [x, yb + jy - 0.02 + h * 0.5, 0.22 + r() * 0.08], [r(), r(), r()]); } }
  }
  // varanda: deque, degraus, colunas, corrimão e telhadinho
  const vw = 3.9, vd = 1.95, vx = PX; L.add(new THREE.BoxGeometry(vw, PI0 - 0.04, vd), mPed, [vx, PI0 / 2 - 0.05, vd / 2]); for (let i = 0; i < 9; i++) L.add(caixa(vw + 0.1, 0.05, vd / 9 - 0.012, 0.01, 1), mD, [vx, PI0 - 0.02, (i + 0.5) * vd / 9]);
  L.add(caixa(1.7, 0.16, 0.42, 0.02), mPed, [vx, 0.07, vd + 0.2]);
  for (const s of [-1, 1]) { const x = vx + s * (vw / 2 - 0.14); L.add(caixa(0.16, 2.3, 0.16, 0.02), mB, [x, PI0 + 1.15, vd - 0.14]); L.add(caixa(0.26, 0.2, 0.26, 0.03), mB, [x, PI0 + 0.1, vd - 0.14]); L.add(caixa(0.26, 0.14, 0.26, 0.03), mB, [x, PI0 + 2.25, vd - 0.14]); L.add(caixa(0.08, 0.07, vd - 0.2, 0.02), mB, [x, PI0 + 0.78, vd / 2]); for (let i = 0; i < 7; i++) L.add(new THREE.BoxGeometry(0.045, 0.74, 0.045), mB, [x, PI0 + 0.38, 0.14 + i * 0.25]); const a = vx + s * 0.95, b = x; L.add(caixa(Math.abs(b - a), 0.07, 0.08, 0.02), mB, [(a + b) / 2, PI0 + 0.78, vd - 0.14]); for (let i = 0; i < 4; i++) L.add(new THREE.BoxGeometry(0.045, 0.74, 0.045), mB, [a + (b - a) * i / 4, PI0 + 0.38, vd - 0.14]); }
  // telhadinho da varanda (sai junto com o telhado)
  const T = telhado(op.telha, op.sem, heroi), Lt = new Lote(), mTe = [0.9, 1.08].map((k) => mat(esc(op.telha, k), { rug: 0.75, var: 0.2 })); T.position.set(0, yt, -FU / 2);
  Lt.add(new THREE.BoxGeometry(vw + 0.5, 0.08, vd + 0.35), mB, [vx, PI0 + 2.5 - yt, vd / 2 + 0.05 + FU / 2], [0.16, 0, 0]); for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) Lt.add(cx((vw + 0.5) / 9 * 0.95, 0.06, 0.46, 0.02, 1), mTe[(i * 3 + j * 7 + i * j) % 2], [vx - (vw + 0.5) / 2 + (j + 0.5) * (vw + 0.5) / 9, PI0 + 2.75 - yt - i * 0.062, 0.05 + i * 0.38 + FU / 2], [0.09, 0, 0]);
  Lt.fechar(op.telhadoSai ? T : T); g.add(T); F.telhado = T; F.yt = yt;
  // porta (pivô), tapete, número, luminária, campainha
  const piv = new THREE.Group(); piv.position.set(pe, PI0, -0.08); const mPo = mat(op.corPorta, { tabuas: true, n: 5, rug: 0.45 }); const po = malha(caixa(PW, PH, 0.07, 0.01), mPo); po.position.set(PW / 2, PH / 2, 0); piv.add(po);
  for (const [y, h] of [[1.45, 0.75], [0.55, 0.7]]) for (const z of [-1, 1]) { const q = malha(caixa(PW * 0.68, h, 0.02, 0.008), M.t(esc(op.corPorta, 0.78), { rug: 0.5 })); q.position.set(PW / 2, y, z * 0.036); piv.add(q); }
  for (const z of [-1, 1]) { const m = malha(esfera(0.045, 16, 12), M.t('#d8b45a', { rug: 0.25, metal: 0.8 })); m.position.set(PW - 0.1, 1.0, z * 0.075); piv.add(m); } g.add(piv); F.porta = piv;
  for (const s of [-1, 1]) L.add(caixa(0.13, PH + 0.12, 0.13, 0.02), mB, [PX + s * (PW / 2 + 0.05), PI0 + PH / 2, 0.02]); L.add(caixa(PW + 0.36, 0.15, 0.16, 0.02), mB, [PX, PI0 + PH + 0.07, 0.03]);
  if (op.fim) op.fim({ g, L, F, cx, mD, mB, mI, mPi, pe, noite }); const tp = malha(caixa(1.75, 0.022, 0.72, 0.01), M.t('#ffffff', { mapa: texPlaca('BEM-VINDO', { w: 1024, h: 420, fundo: '#8a4b2c', cor: '#f1ddb0', corBorda: '#e0b56a', ocupa: 0.4 }), unico: true, rug: 1 })); tp.rotation.x = 0; tp.position.set(PX, PI0 + 0.016, 0.62); // o texto fica no topo (UV da caixa)
  g.add(tp); const nu = malha(caixa(0.3, 0.2, 0.03, 0.01), M.t('#ffffff', { mapa: texPlaca(String(op.num), { w: 384, h: 256, fundo: '#1f3a5c', cor: '#fff3d0', corBorda: '#d8b45a' }), unico: true, rug: 0.4 })); nu.position.set(PX + 0.86, PI0 + 1.35, 0.02); g.add(nu);
  L.add(caixa(0.1, 0.22, 0.08, 0.02), mE, [PX + 0.86, PI0 + 1.92, 0.04]); L.add(caixa(0.2, 0.04, 0.2, 0.01), mE, [PX + 0.86, PI0 + 1.98, 0.14]); L.add(caixa(0.16, 0.03, 0.16, 0.01), mE, [PX + 0.86, PI0 + 1.72, 0.14]);
  // interior: corredor com quadros e, no fundo, a porta que abre sozinha
  if (op.interior) {
    L.add(new THREE.BoxGeometry(L8 - 0.3, 0.06, FU - 0.3), mPi, [0, PI0 - 0.005, -FU / 2]);
    if (op.interior === 'corredor' || op.interior === 'quarto') { const cw = 1.7; for (const s of [-1, 1]) { L.add(new THREE.BoxGeometry(0.1, ALT, 5.2), mI, [PX + s * cw / 2, PI0 + ALT / 2, -2.76]); L.add(new THREE.BoxGeometry(0.03, 0.14, 5.2), mB, [PX + s * (cw / 2 - 0.06), PI0 + 0.09, -2.76]); } L.add(new THREE.BoxGeometry(cw, 0.08, 5.2), mB, [PX, PI0 + ALT - 0.1, -2.76]);
      const zf = -5.2; for (const s of [-1, 1]) { L.add(new THREE.BoxGeometry(0.4, ALT, 0.12), mI, [PX + s * (cw / 2 - 0.2), PI0 + ALT / 2, zf]); L.add(caixa(0.09, 2.05, 0.18, 0.01), mB, [PX + s * 0.42, PI0 + 1.02, zf + 0.02]); } L.add(new THREE.BoxGeometry(cw, ALT - 1.95, 0.12), mI, [PX, PI0 + ALT - (ALT - 1.95) / 2, zf]); L.add(caixa(1.0, 0.09, 0.18, 0.01), mB, [PX, PI0 + 1.99, zf + 0.02]);
      L.add(new THREE.BoxGeometry(cw, ALT, 0.05), M.t('#030305', { rug: 1 }), [PX, PI0 + ALT / 2, zf - 0.9]);
      const p2 = new THREE.Group(); p2.position.set(PX - 0.4, PI0, zf); const d2 = malha(caixa(0.8, 1.94, 0.05, 0.01), mat('#e8dfcc', { rug: 0.5 })); d2.position.set(0.4, 0.97, 0); p2.add(d2); for (const [y, h] of [[1.4, 0.7], [0.55, 0.65]]) { const q = malha(caixa(0.54, h, 0.02, 0.008), M.t('#cfc4ab', { rug: 0.5 })); q.position.set(0.4, y, 0.026); p2.add(q); } const m2 = malha(esfera(0.035, 12, 8), M.t('#d8b45a', { rug: 0.3, metal: 0.8 })); m2.position.set(0.72, 0.95, 0.05); p2.add(m2); g.add(p2); F.porta2 = p2;
      for (const [s, z, c] of [[-1, -1.6, '#7fa7c9'], [1, -2.6, '#c98f6b'], [-1, -3.5, '#8fb07a']]) { const q = malha(caixa(0.03, 0.42, 0.56, 0.01), M.t('#5a3a20', { rug: 0.5 })); q.position.set(PX + s * (cw / 2 - 0.06), PI0 + 1.55, z); g.add(q); const r = malha(caixa(0.012, 0.32, 0.46), mat(c, { var: 0.6, grao: 14 })); r.position.set(PX + s * (cw / 2 - 0.08), PI0 + 1.55, z); g.add(r); }
      L.add(new THREE.BoxGeometry(0.85, 0.02, 3.6), mat('#7c2f3a', { piso: 'carpete' }), [PX, PI0 + 0.035, -2.7]);
    } else if (op.interior === 'casa') { // casa do vizinho por dentro (vista de cima): quarto, sala e cozinha mobiliados
      const mS = mat('#3f7387', { var: 0.1 }), mC = mat('#c7503f', { piso: 'carpete' }), mL2 = mat('#eee8da', { var: 0.05 }); L.add(new THREE.BoxGeometry(0.12, 2.3, 3.4), mI, [0.3, PI0 + 1.15, -4.7]); L.add(new THREE.BoxGeometry(2.6, 2.3, 0.12), mI, [2.5, PI0 + 1.15, -3.0]);
      L.add(caixa(1.7, 0.36, 2.2, 0.05), mD, [2.3, PI0 + 0.18, -5.0]); L.add(caixa(1.6, 0.26, 2.1, 0.1), mL2, [2.3, PI0 + 0.46, -5.0]); L.add(caixa(1.7, 0.16, 1.35, 0.07), mC, [2.3, PI0 + 0.58, -4.6], [0.05, 0.12, 0.03]); L.add(caixa(1.75, 1.0, 0.12, 0.04), mD, [2.3, PI0 + 0.5, -6.15]); for (const s of [-1, 1]) L.add(caixa(0.62, 0.16, 0.4, 0.07), mL2, [2.3 + s * 0.4, PI0 + 0.66, -5.8], [0.2, s * 0.15, 0]);
      L.add(caixa(2.1, 0.42, 0.85, 0.1), mS, [-2.4, PI0 + 0.22, -5.6]); L.add(caixa(2.1, 0.55, 0.25, 0.09), mS, [-2.4, PI0 + 0.6, -5.95]); L.add(caixa(1.1, 0.07, 0.6, 0.02), mD, [-2.4, PI0 + 0.42, -4.3], [0, 0.5, 0]); for (const [x, z] of [[-0.42, -0.2], [0.42, -0.2], [-0.42, 0.2], [0.42, 0.2]]) L.add(new THREE.BoxGeometry(0.06, 0.4, 0.06), mD, [-2.4 + x, PI0 + 0.2, -4.3 + z]);
      L.add(new THREE.BoxGeometry(2.8, 0.02, 2.0), mat('#d9a441', { piso: 'carpete' }), [-2.3, PI0 + 0.03, -4.4]); L.add(caixa(0.7, 1.75, 0.65, 0.05), mL2, [3.4, PI0 + 0.88, -0.7]); L.add(caixa(1.9, 0.85, 0.6, 0.03), mD, [2.0, PI0 + 0.43, -0.6]);
      const r = sorteio(4); for (let i = 0; i < 26; i++) L.add(caixa(0.5, 0.06, 0.32, 0.02, 1), mTe[i % 2], [(r() - 0.5) * 7, PI0 + 0.06 + r() * 0.05, -0.6 - r() * 5.4], [r() * 0.4, r() * 6, r() * 0.4]); for (let i = 0; i < 8; i++) L.add(new THREE.BoxGeometry(0.1, 0.1, 1.2 + r()), mD, [(r() - 0.5) * 6.5, PI0 + 0.12, -0.8 - r() * 5], [r() * 0.3, r() * 6, 0]);
      F.mTe = mTe;
    }
  } else { const b = malha(new THREE.BoxGeometry(L8 - 0.4, ALT, 0.05), M.t('#0c0a10', { rug: 1 })); b.position.set(0, PI0 + ALT / 2, -0.6); g.add(b); }
  if (op.dentro) op.dentro({ g, L, F, cx, mD, mB, mI, mPi, pe, noite, cen }); L.fechar(g); g.position.set(...op.pos); g.rotation.y = op.gira || 0; cen.add(g, id); g.updateMatrixWorld(true);
  F.g = g; F.w = (x, y, z) => g.localToWorld(new THREE.Vector3(x, y, z)).toArray();   // local → mundo
  if (!noite) { const v = malha(caixa(0.1, 0.2, 0.1, 0.02), M.t('#fff3d6', { rug: 0.15 })); v.position.set(PX + 0.86, PI0 + 1.85, 0.14); g.add(v); }
  if (noite && !op.azul) cen.luzes.pratica({ nome: 'varanda_' + id, pos: F.w(PX + 0.86, PI0 + 1.84, 0.16), cor: '#ffc27a', _g: g, forca: op.luzReal ? 0.8 : 0.6, tam: 0.09, halo: 0.18, dist: 7, luz: !!op.luzReal }), g.attach(cen.luzes.lista.get('varanda_' + id).grupo);
  return F;
}
export const CASA = { PX, PI0, ALT, L8, FU };
export function arvore(L, mats, x, z, k, r) { L.add(cilindro(0.16 * k, 0.24 * k, 2.6 * k, 8), mats.tronco, [x, 1.2 * k, z]); for (const s of [-1, 1]) L.add(cilindro(0.07 * k, 0.1 * k, 1.1 * k, 6), mats.tronco, [x + s * 0.35 * k, 2.5 * k, z], [0, 0, -s * 0.8]);
  for (let i = 0; i < 30; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 1.35 * k, y = (2.6 + r() * 2.1) * k, s = (0.55 + r() * 0.6) * k * (1 - 0.12 * (y / k - 2.6)); L.add(caixa(s, s, s, s * 0.16, 1), mats.folha[i % 3], [x + Math.cos(a) * q * (1.25 - (y / k - 2.6) * 0.3), y, z + Math.sin(a) * q * (1.25 - (y / k - 2.6) * 0.3)], [r() * 2, r() * 2, r() * 2]); } }
export { sorteio };
