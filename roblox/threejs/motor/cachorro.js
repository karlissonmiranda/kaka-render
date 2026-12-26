// cachorro.js — cachorro de blocos articulado. const c = cachorro({cor, mancha, coleira}); cena.add(c.g); c.pose(t, 'parado'|'sentado'|'anda'|'corre')
import * as THREE from 'three';
import { malha, caixa, cilindro, esfera, novaId } from './geo.js';
import { toon } from './toon.js';
export function cachorro(op = {}) {
  const T = (cor, rug = 0.88, x = {}) => toon({ cor, rug, unico: true, borda: 0.08, ...x }), id = novaId();
  const mB = T(op.cor || '#f4efe6'), mM = T(op.mancha || '#3b3634'), mN = T('#17141a', 0.3), mR = T('#f0b9a8'), mC = T(op.coleira || '#1fb5b0', 0.5), mO = T('#ffd24a', 0.25, { metal: 0.8 }), mW = T('#ffffff', 0.3), mP = T('#0d0b0e', 0.12);
  const g = new THREE.Group(), J = {}; const j = (n, pai, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.order = 'YXZ'; o.userData.p = o.position.clone(); pai.add(o); J[n] = o; return o; };
  const p = (pai, w, h, d, m, x, y, z, rot, r = 0.05) => { const o = malha(caixa(w, h, d, Math.min(r, Math.min(w, h, d) * 0.45), 4), m, { id }); o.position.set(x, y, z); if (rot) o.rotation.set(...rot); pai.add(o); return o; };
  const Q = j('quadril', g, 0, 0.36, -0.22), C = j('corpo', Q, 0, 0, 0);
  p(C, 0.34, 0.32, 0.64, mB, 0, 0.03, 0.22, null, 0.1); p(C, 0.37, 0.36, 0.28, mB, 0, 0.05, 0.43, null, 0.11); p(C, 0.35, 0.2, 0.3, mM, 0, 0.115, 0.1, null, 0.08); // sela escura
  const N = j('pescoco', C, 0, 0.17, 0.5); p(N, 0.24, 0.24, 0.22, mB, 0, 0.05, 0.02, [-0.4, 0, 0], 0.08); p(N, 0.28, 0.07, 0.27, mC, 0, 0.055, 0.025, [-0.35, 0, 0], 0.03); const tag = malha(cilindro(0.04, 0.04, 0.012, 20), mO, { id }); tag.position.set(0, -0.015, 0.175); tag.rotation.x = Math.PI / 2 - 0.2; N.add(tag);
  const H = j('cabeca', N, 0, 0.16, 0.05); p(H, 0.4, 0.34, 0.34, mB, 0, 0.12, 0.03, null, 0.1); p(H, 0.17, 0.2, 0.05, mM, 0.105, 0.155, 0.182, null, 0.024); p(H, 0.19, 0.13, 0.3, mM, 0.112, 0.24, 0.04, null, 0.06);
  p(H, 0.22, 0.13, 0.2, mB, 0, 0.055, 0.25, null, 0.055); p(H, 0.1, 0.07, 0.05, mN, 0, 0.115, 0.345, null, 0.028); const Jq = j('queixo', H, 0, 0.0, 0.17); p(Jq, 0.18, 0.045, 0.16, mB, 0, -0.012, 0.075, null, 0.02); p(Jq, 0.15, 0.012, 0.13, mR, 0, 0.012, 0.075, null, 0.005);
  J.olhos = []; for (const s of [-1, 1]) { const o = j('olho' + s, H, s * 0.1, 0.165, 0.206); const a = malha(esfera(0.036, 20, 14), mP, { id }); a.scale.set(0.9, 1.15, 0.5); o.add(a); const b = malha(esfera(0.012, 12, 8), mW, { id }); b.position.set(0.012, 0.016, 0.016); o.add(b); J.olhos.push(o);
    const E = j('orelha' + s, H, s * 0.175, 0.265, 0.02); p(E, 0.09, 0.2, 0.15, s > 0 ? mM : mB, s * 0.045, -0.08, 0.01, [0, 0, s * 0.22], 0.035); }
  const R = j('rabo', C, 0, 0.15, -0.1); p(R, 0.085, 0.085, 0.2, mB, 0, 0.04, -0.07, [0.75, 0, 0], 0.035); p(R, 0.08, 0.17, 0.08, mM, 0, 0.17, -0.135, [-0.15, 0, 0], 0.035);
  for (const [n, x, z] of [['fe', 0.115, 0.46], ['fd', -0.115, 0.46], ['te', 0.115, 0.0], ['td', -0.115, 0.0]]) { const L = j(n, C, x, -0.06, z); p(L, 0.125, 0.2, 0.14, mB, 0, -0.07, 0, null, 0.045); const K = j(n + '2', L, 0, -0.15, 0); p(K, 0.11, 0.16, 0.115, mB, 0, -0.06, 0, null, 0.04); p(K, 0.125, 0.065, 0.165, n === 'fe' ? mM : mB, 0, -0.118, 0.022, null, 0.028); }
  const zera = () => { for (const o of Object.values(J)) if (o.isObject3D) { o.rotation.set(0, 0, 0); o.position.copy(o.userData.p); } };
  function pose(t, modo = 'parado', x = {}) {
    zera(); const s = Math.sin, k = modo === 'corre' ? 15 : 8.5; J.rabo.rotation.z = s(t * 13) * (x.rabo ?? 0.45); J.pescoco.rotation.x = s(t * 2.1) * 0.03; J.cabeca.rotation.z = x.inclina ?? s(t * 0.9) * 0.08; J.cabeca.rotation.y = x.vira ?? 0; J.queixo.rotation.x = x.boca ?? 0.16 + s(t * 9) * 0.04;
    const pis = (t % 3.1) < 0.11 ? 0.1 : 1; for (const o of J.olhos) o.scale.y = pis;
    if (modo === 'sentado') { J.quadril.position.y = 0.2; J.corpo.rotation.x = -0.62; J.pescoco.rotation.x += 0.5; for (const n of ['fe', 'fd']) { J[n].rotation.x = 0.62; J[n].position.y = -0.085; J[n + '2'].position.y = -0.19; } for (const n of ['te', 'td']) { J[n].rotation.x = -0.85; J[n].position.set(J[n].position.x * 1.25, -0.02, 0.05); J[n + '2'].rotation.x = 1.45; } J.rabo.rotation.x = -0.5; }
    if (modo === 'anda' || modo === 'corre') { const a = modo === 'corre' ? 0.95 : 0.5; for (const [n, f] of [['fe', 0], ['td', 0.3], ['fd', Math.PI], ['te', Math.PI + 0.3]]) { J[n].rotation.x = s(t * k + f) * a; J[n + '2'].rotation.x = Math.max(0, s(t * k + f + 1.4)) * a * 1.1; } J.quadril.position.y += Math.abs(s(t * k)) * (modo === 'corre' ? 0.09 : 0.02); J.corpo.rotation.x = modo === 'corre' ? s(t * k) * 0.13 : 0; for (const e of [-1, 1]) J['orelha' + e].rotation.z = e * Math.abs(s(t * k)) * (modo === 'corre' ? 0.8 : 0.15); }
  }
  g.scale.setScalar(op.esc || 0.56); pose(0); return { g, J, pose };
}
