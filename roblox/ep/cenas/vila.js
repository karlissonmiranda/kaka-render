// a vila das casas que voam: rua reta que acaba na praça da torre. A casa azul nunca muda de lugar (X, 0). op.hora: noite | dia
import * as THREE from 'three';
import { Cenario, M, ceuNoturno } from '/motor/cenarios.js';
import { malha, caixa, cilindro, esfera, CAMADA } from '/motor/geo.js';
import { basico, texPlaca } from '/motor/toon.js';
import { cachorro } from '/motor/cachorro.js';
import { ID_MOLHADO } from '/motor/cine.js';
import { Lote, casa, mat, arvore, sorteio, CASA, escurece } from './pecas.js';
import { torre, confeitaria, miniCasa, matsMini, torrao, quarto, salaAzul, mato } from './predios.js';
import { voo, SZ, X, MINHA } from './voo.js';
const RUA = 3.6, CALC = 1.9, RAD = Math.PI / 180, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export default function vila(nucleo, cena, op = {}) {
  const noite = op.hora !== 'dia', cen = new Cenario(op.nome || 'vila', nucleo, cena), L = new Lote(), G = cen.grupo, r = sorteio(12), z0 = -84, z1 = 9;
  // ---------- chão
  const mAsf = mat(noite ? '#33353f' : '#5a5b62', { piso: 'asfalto', rep: [6, 26], rug: noite ? 0.45 : 0.85, relevoK: 2.5 }), mCal = mat(noite ? '#7d7a78' : '#b3ab9d', { piso: 'ladrilho', rep: [2, 30], rug: 0.75 }), mGr = mat(noite ? '#3c6b40' : '#69a548', { rep: [60, 60], var: 0.3, grao: 3, rug: 1 }), mMeio = mat(noite ? '#95928c' : '#d8d2c4', { rep: [1, 30] }), mF = mat('#e8d27a', { var: 0.3, rug: 0.6 }), mLaj = mat(noite ? '#8a8078' : '#cdbfa6', { piso: 'ladrilho', rep: [14, 14], rug: 0.7 }), mPt = mat(noite ? '#4a3626' : '#7d5a3a', { var: 0.4, grao: 8, rug: 1 });
  const mz = (z0 + z1) / 2, lz = z1 - z0; { const a = malha(B(RUA * 2, 0.2, lz), mAsf, noite ? { id: ID_MOLHADO } : {}); a.position.set(0, -0.2, mz); G.add(a); const g = malha(B(420, 0.2, 420), mGr); g.position.set(0, -0.31, 0); G.add(g); }
  for (const s of [-1, 1]) { const c = malha(B(CALC, 0.2, lz), mCal); c.position.set(s * (RUA + CALC / 2), -0.1, mz); G.add(c); L.add(B(0.2, 0.22, lz), mMeio, [s * RUA, -0.09, mz]); const g = malha(B(20, 0.2, lz + 20), mGr); g.position.set(s * (RUA + CALC + 10), -0.14, mz); G.add(g); }
  for (let z = z0; z < z1; z += 4) L.add(B(0.16, 0.012, 1.9), mF, [0, -0.098, z]);
  { const p = malha(cilindro(17, 17, 0.24, 48), mLaj); p.position.set(0, -0.13, 26); G.add(p); const q = malha(cilindro(17.4, 17.4, 0.2, 48), mMeio); q.position.set(0, -0.14, 26); G.add(q); }
  torre(cen, noite).position.set(0, 0, 26);
  // ---------- casas de verdade (grupos que mudam de lugar por dia e voam)
  const C = {}, cor = [['#e6c06a', '#8b3f3a', '#c4553d'], ['#d98a70', '#7a4436', '#2f6b5e'], ['#bccb9a', '#6b4a3a', '#8a3b52'], ['#f0dfbd', '#a8452f', '#54684f'], ['#e8b7a0', '#7a3f3a', '#a8623d'], ['#e9a35c', '#54433c', '#e6dcc4'], ['#d7b0a0', '#93503a', '#466b4a']];
  const nomes = ['minha', 'azul', ...Array.from({ length: 13 }, (_, i) => 'h' + i), 'vo'];
  nomes.forEach((n, i) => {
    const heroi = ['minha', 'azul', 'h0', 'h1', 'h2', 'vo'].includes(n) && !(op.leve && n !== 'minha' && n !== 'azul'), c = n === 'minha' ? ['#f0c987', '#a8452f', '#2f7f86'] : n === 'azul' ? ['#3f78c4', '#3a4a6b', '#22406e'] : n === 'vo' ? ['#f3b8c4', '#8a5a9a', '#ffffff'] : cor[i % 7];
    const h = casa(cen, { nome: n, noite, heroi, sem: i * 7 + 3, cor: c[0], telha: c[1], corPorta: c[2], num: 100 + i * 7, pos: [0, 0, 0], gira: 0, luz: i % 4 ? 1 : 0.45, luzReal: n === 'minha' && noite, azul: n === 'azul', interior: n === 'minha' ? 'quarto' : n === 'azul' ? 'azul' : null, corInt: '#e4d2ae',
      dentro: (x) => { torrao(x.L, sorteio(i + 50), 8.4, 7, -3.25, heroi); if (n === 'minha') quarto(x); if (n === 'azul') { salaAzul(x); mato(x.L, sorteio(5), noite); } } });
    // quintal: fica no chão quando a casa voa (terra revirada, caminho, caixa de correio, cerca)
    const q = new THREE.Group(), Lq = new Lote(), s = sorteio(i + 9), mPd = mat('#a39c90', { var: 0.2 }), mBr = mat(n === 'azul' ? '#c9c6bd' : '#f2ede2', { var: 0.08 });
    Lq.add(B(8.3, 0.1, 6.9), mPt, [0, -0.075, -3.25]); for (let k = 0; k < 26; k++) Lq.add(caixa(0.3 + s() * 0.4, 0.2, 0.3 + s() * 0.3, 0.05, 1), mPt, [(s() - 0.5) * 8, -0.02, -3.25 + (s() < 0.5 ? -1 : 1) * (3.0 + s() * 0.4)], [s(), s() * 3, s()]);
    for (let k = 0; k < 2; k++) Lq.add(caixa(1.25, 0.1, 0.62, 0.03, 1), mPd, [CASA.PX + (s() - 0.5) * 0.06, -0.03, 2.75 + k * 0.72], [0, (s() - 0.5) * 0.12, 0]);
    for (let x = -4.6; x < 4.7; x += 0.24) if (Math.abs(x - CASA.PX) > 0.95 && !(n === 'azul' && s() < 0.25)) Lq.add(heroi ? caixa(0.13, 0.78, 0.045, 0.015, 1) : B(0.13, 0.78, 0.045), mBr, [x, 0.34, 3.72], [0, 0, n === 'azul' ? (s() - 0.5) * 0.25 : 0]); for (const [a, b] of [[-4.65, CASA.PX - 0.98], [CASA.PX + 0.98, 4.7]]) for (const y of [0.2, 0.52]) Lq.add(B(b - a, 0.08, 0.04), mBr, [(a + b) / 2, y, 3.68]);
    Lq.add(B(0.08, 1.0, 0.08), mBr, [CASA.PX + 1.25, 0.5, 4.05]); Lq.add(caixa(0.24, 0.26, 0.42, 0.06), M.t(c[2], { rug: 0.4 }), [CASA.PX + 1.25, 1.08, 4.05]); if (n === 'azul') for (let k = 0; k < 7; k++) Lq.add(caixa(0.2, 0.012, 0.3, 0.004), mat('#f4efe2'), [CASA.PX + 1.25 + (s() - 0.5) * 0.3, 1.02 + k * 0.05, 4.05 + 0.2], [0.3, s() - 0.5, (s() - 0.5) * 0.5]);
    const mA = [mat('#3f8544', { var: 0.35 }), mat('#4f9a48', { var: 0.35 }), mat('#2f6d3a', { var: 0.35 })]; if (n !== 'azul') for (let k = 0; k < 14; k++) { const x = (k % 2 ? 1 : -1) * (2.0 + s() * 2.2), sz = 0.3 + s() * 0.32; if (x < 1.6 && x > -3.2) continue; Lq.add(caixa(sz, sz, sz, 0.06, 1), mA[k % 3], [x, sz * 0.42, 0.45 + s() * 0.35], [s(), s() * 3, s()]); }
    Lq.fechar(q); G.add(q); h.q = q;
    // torrões caindo na decolagem
    const cac = new THREE.Group(); h.cac = []; if (heroi || i < 9) for (let k = 0; k < 22; k++) { const o = malha(caixa(0.22 + s() * 0.4, 0.2 + s() * 0.3, 0.22 + s() * 0.35, 0.05, 1), mPt); o.userData.v = [(s() - 0.5) * 7.4, -3.25 + (s() - 0.5) * 6, k * 0.085 + s() * 0.1, s() * 7]; cac.add(o); h.cac.push(o); } G.add(cac); h.cacG = cac; C[n] = h;
  });
  const conf = confeitaria(noite); { const Lt = new Lote(); torrao(Lt, sorteio(70), 8.4, 7, -3.25, true); Lt.fechar(conf); } cen.add(conf, 'confeitaria'); cen.casas = C;
  // poeira grossa (cubos claros que estufam) quando uma casa sai ou pousa
  const mPo2 = [M.t(noite ? '#7a5234' : '#d9c7a4', { rug: 1 }), M.t(noite ? '#5e3d26' : '#c4ad86', { rug: 1 })], pol = []; for (let i = 0; i < 130; i++) { const o = malha(caixa(1, 1, 1, 0.3, 2), mPo2[i % 2], { sombra: false }); const a = i / 130 * 6.28 + r() * 0.2; o.userData.v = [Math.cos(a), Math.sin(a), 0.6 + r() * 0.8, r() * 6]; G.add(o); pol.push(o); }
  // ---------- vagas da rua e quem fica em cada uma, por dia
  const vagas = []; for (let i = 0; i <= 7; i++) { vagas.push([-X, -i * SZ, 90]); if (i > 0) vagas.push([X, -i * SZ, -90]); }
  const outros = nomes.filter((n) => n[0] === 'h'), plano = {};
  const arruma = (dia, sem, extra = {}) => { const m = MINHA[dia], pos = { azul: [X, 0, -90], ...extra }; if (m) pos.minha = m; const oc = Object.values(pos), livres = vagas.filter((v) => !oc.some((o) => o[0] === v[0] && Math.abs(o[1] - v[1]) < 6)); const f = m || [0, -10]; livres.sort((a, b) => Math.hypot(a[0] - f[0], a[1] - f[1]) - Math.hypot(b[0] - f[0], b[1] - f[1])); const rr = sorteio(sem), her = ['h0', 'h1', 'h2'], sim = outros.filter((n) => !her.includes(n)); const mist = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }; [...mist(her), ...mist(sim)].forEach((n, i) => { pos[n] = livres[i] || [500, 500, 0]; }); plano[dia] = pos; };
  arruma('seg', 3); arruma('ter', 8); arruma('qua', 14); arruma('qui', 21); arruma('sex', 34); plano.sex.minha = plano.qui.minha; { const p = plano.sex; p.minha = MINHA.qui; for (const n of outros) if (p[n][0] === X && Math.abs(p[n][1] + 8.45) < 7) p[n] = [500, 500, 0]; }
  arruma('niver', 5, { conf: [-X, -2 * SZ, 90] }); arruma('vo', 9, { vo: [-X, -3 * SZ + 8.45, 90] }); arruma('troca1', 40); arruma('troca2', 41); arruma('troca3', 42); arruma('jur', 60); plano.jur.minha = [500, 500, 0];
  for (const n of outros) if (plano.vo[n][0] === -X && Math.abs(plano.vo[n][1] + 24.5) < 7) plano.vo[n] = [500, 500, 0];
  // ---------- bairro: centenas de casinhas até o horizonte (sobem em 5 levas) e a frota que gira no céu
  const mm = matsMini(noite), lev = Array.from({ length: 5 }, () => new Lote()), gl = lev.map(() => new THREE.Group()), rb = sorteio(77); let nb = 0;
  for (let x = -126; x <= 126; x += 12) for (let z = -126; z <= 132; z += 12.5) { if (Math.abs(x) < 19 && z < 14) continue; if (Math.hypot(x, z - 26) < 25) continue; if (rb() < 0.08) continue; const px = x + (rb() - 0.5) * 3, pz = z + (rb() - 0.5) * 3; miniCasa(lev[nb++ % 5], mm, rb, px, -0.1, pz, Math.floor(rb() * 4) * Math.PI / 2 + (rb() - 0.5) * 0.12, true); L.add(B(8.2, 0.05, 7), mPt, [px, -0.2, pz]); }
  lev.forEach((l, i) => { l.fechar(gl[i], { sombra: false }); cen.add(gl[i], 'leva' + i); });
  const fr = Array.from({ length: 6 }, () => new Lote()), gf = fr.map(() => new THREE.Group()); if (noite) for (let i = 0; i < 270; i++) { const k = i % 6, a = rb() * 6.28, d = 24 + k * 15 + rb() * 13, y = 24 + rb() * 34 + k * 3; miniCasa(fr[k], mm, rb, Math.cos(a) * d, y, Math.sin(a) * d, rb() * 6.28, false); }
  fr.forEach((l, i) => { l.fechar(gf[i], { sombra: false }); gf[i].position.set(0, 0, -20); cen.add(gf[i], 'frota' + i); });
  // ---------- árvores, postes, bancos da praça
  const mats = { tronco: mat('#6a4a33', { var: 0.35 }), folha: ['#3a8a45', '#4fa050', '#2f7a3b'].map((c) => mat(noite ? escurece(c, 0.8) : c, { var: 0.3, rug: 0.9 })) };
  for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, z = 5.6 - Math.floor(i / 2) * 2 * SZ + (s > 0 ? -SZ : 0); if (z < z0 || (s > 0 && z > -14)) continue; arvore(L, mats, s * 7.0, z, 0.95 + r() * 0.2, r); } for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + 0.35; if (Math.sin(a) < -0.75) continue; arvore(L, mats, Math.cos(a) * 14, 26 + Math.sin(a) * 14, 1.25, r); }
  const mTu = mat('#5a9a4c', { var: 0.4 }); for (let i = 0; i < 1100; i++) { const s = r() < 0.5 ? -1 : 1, x = s * (5.7 + r() * 8), z = 8 - r() * 78, h = 0.07 + r() * 0.1; L.add(new THREE.ConeGeometry(0.03, h * 1.6, 3), mTu, [x, h * 0.6 - 0.04, z], [(r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6]); }
  const mPo = M.t('#20242c', { rug: 0.45, metal: 0.5 }), mMad = mat('#8d5f3c', { tabuas: true, n: 3 }); let np = 0;
  const poste = (x, z, s, luz) => { np++; L.add(cilindro(0.06, 0.09, 4.6, 12), mPo, [x, 2.3, z]); L.add(cilindro(0.15, 0.2, 0.5, 12), mPo, [x, 0.25, z]); L.add(caixa(1.1, 0.08, 0.08, 0.02), mPo, [x - s * 0.5, 4.55, z]); L.add(cilindro(0.1, 0.3, 0.2, 16), mPo, [x - s * 0.95, 4.42, z]); if (noite) cen.luzes.pratica({ nome: 'poste' + np, pos: [x - s * 0.95, 4.28, z], cor: '#ffb869', forca: 1.5, tam: 0.28, halo: 1.6, dist: 13, luz }); };
  for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; poste(s * (RUA + 0.35), 6.6 - i * SZ - (s > 0 ? 3.6 : 0), s, i < 4); } poste(-9, 17, -1, true); poste(9, 17, 1, true);
  for (const [x, z, a] of [[-6, 17.5, 0.35], [6, 17.5, -0.35], [-11, 27, 1.57], [11, 27, -1.57]]) { for (let k = 0; k < 4; k++) L.add(caixa(2.0, 0.06, 0.13, 0.02), mMad, [x + Math.sin(a) * (k * 0.16), 0.48, z + Math.cos(a) * (k * 0.16)], [0, a, 0]); for (const s of [-1, 1]) L.add(B(0.1, 0.5, 0.5), mPo, [x + Math.cos(a) * s * 0.8 + Math.sin(a) * 0.24, 0.23, z - Math.sin(a) * s * 0.8 + Math.cos(a) * 0.24], [0, a, 0]); }
  // lixeira, saco, cartaz, caixa de papelão, caneca, bandeirolas do aniversário
  const obj = (nome, f) => { const g = new THREE.Group(), l = new Lote(); f(l, g); l.fechar(g); cen.add(g, nome); g.visible = false; return g; };
  obj('lixeira', (l) => { const m = M.t('#4c7a58', { rug: 0.5 }); l.add(cilindro(0.34, 0.28, 0.85, 18), m, [0, 0.42, 0]); l.add(cilindro(0.38, 0.38, 0.08, 18), M.t('#33543c'), [0, 0.88, 0]); l.add(cilindro(0.08, 0.08, 0.08, 10), mPo, [0, 0.95, 0]); });
  obj('saco', (l) => { const m = M.t('#39464a', { rug: 0.6 }), rs = sorteio(31); for (let i = 0; i < 16; i++) { const a = i * 2.4, k = rs(), y = -0.5 + k * 0.32, w = 0.15 * (1.15 - k * 0.7); l.add(caixa(0.26, 0.24, 0.26, 0.07, 2), m, [Math.cos(a) * w, y, Math.sin(a) * w], [rs(), rs() * 3, rs()]); } l.add(caixa(0.13, 0.16, 0.13, 0.04, 2), m, [0, -0.08, 0]); for (const s of [-1, 1]) l.add(caixa(0.13, 0.05, 0.08, 0.02, 2), m, [s * 0.09, 0.03, 0], [0, 0, s * 0.5]); });
  obj('cartaz', (l, g) => { l.add(caixa(0.05, 1.5, 0.05, 0.01), mMad, [0, -0.2, -0.03]); const p = malha(caixa(1.0, 0.8, 0.03, 0.01), M.t('#ffffff', { mapa: texPlaca('PROCURA-SE\nMINHA CASA', { w: 1024, h: 820, fundo: '#fff4d8', cor: '#c4342d', corBorda: '#c4342d', ocupa: 0.72 }), unico: true, rug: 0.8 })); p.position.y = 0.75; g.add(p); });
  obj('papelao', (l) => { const m = mat('#b98a56', { var: 0.12 }); for (const [w, h, d, x, y, z] of [[0.8, 0.03, 0.6, 0, 0.02, 0], [0.8, 0.36, 0.03, 0, 0.18, 0.3], [0.8, 0.36, 0.03, 0, 0.18, -0.3], [0.03, 0.36, 0.6, 0.4, 0.18, 0], [0.03, 0.36, 0.6, -0.4, 0.18, 0]]) l.add(B(w, h, d), m, [x, y, z]); l.add(B(0.8, 0.02, 0.24), m, [0, 0.33, 0.41], [0.5, 0, 0]); l.add(B(0.7, 0.05, 0.5), mat('#d8c9b0'), [0, 0.06, 0]); });
  obj('caneca', (l) => { const m = M.t('#ffffff', { rug: 0.3 }); l.add(cilindro(0.07, 0.065, 0.15, 18), m); l.add(new THREE.TorusGeometry(0.05, 0.013, 8, 16), m, [0.085, 0, 0]); l.add(cilindro(0.06, 0.06, 0.01, 16), M.t('#3a2014'), [0, 0.07, 0]); });
  obj('festa', (l) => { const c = ['#ff5d8f', '#ffc93c', '#2f9f8f', '#7a62c9'].map((x) => M.t(x, { rug: 0.7 })); for (let i = 0; i < 26; i++) { const u = i / 25, x = -5 + u * 10; l.add(new THREE.ConeGeometry(0.17, 0.34, 3), c[i % 4], [x, 3.5 - Math.sin(u * Math.PI) * 0.6, 0], [Math.PI, 0, 0], [1, 1, 0.2]); } const rr = sorteio(4); for (let i = 0; i < 9; i++) { const x = -4.4 + rr() * 9, y = 2 + rr() * 1.8; l.add(esfera(0.26, 16, 12), c[i % 4], [x, y, 0.6 + rr()], [0, 0, 0], [1, 1.2, 1]); l.add(cilindro(0.008, 0.008, 1.2, 4), mPo, [x, y - 0.9, 0.9]); } });
  // fundo de morros
  const mMo = mat(noite ? '#1b2747' : '#8fc08f', { var: 0.2, rug: 1 }); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28, d = 165 + r() * 10, w = 30 + r() * 24; L.add(new THREE.SphereGeometry(1, 14, 8, 0, 6.2832, 0, 1.6), mMo, [Math.cos(a) * d, -1, Math.sin(a) * d], [0, r() * 3, 0], [w * 1.25, 9 + r() * 15, w]); }
  L.fechar(G);
  // ---------- Dominó (coleira turquesa) e o Dominó de cinco anos atrás (outra coleira, na penumbra: é pista)
  const cao = cachorro({ esc: 0.56 }), cao0 = cachorro({ esc: 0.42, coleira: '#2f5fc4' }); cen.add(cao.g, 'domino'); cen.add(cao0.g, 'filhote');
  // ---------- estado
  const poe = (h, p, tau, f, o) => { const v = voo(tau, f, o); h.g.position.set(p[0] + v.x, v.y, p[1] + v.z); h.g.rotation.set(v.rx, p[2] * RAD + v.ry, v.rz, 'YXZ'); h.q.position.set(p[0], 0, p[1]); h.q.rotation.y = p[2] * RAD;
    const y0 = CASA.PI0; for (const c of h.cac) { const [cx, cz, t0, w] = c.userData.v, s = tau - t0; if (s < 0 || s > 2.2) { c.visible = false; continue; } const yy = voo(t0, f, o).y - 0.9 - 4.9 * s * s + 0.6 * s; c.visible = yy > -0.1; const a = p[2] * RAD; c.position.set(p[0] + cx * Math.cos(a) + cz * Math.sin(a), yy, p[1] - cx * Math.sin(a) + cz * Math.cos(a)); c.rotation.set(w * s, w, w * s * 0.6); } };
  cen.animados.push((t, e) => {
    const dia = e.dia || 'qui', P = plano[dia], tv = e.voo ?? 0, tm = e.vooM ?? tv; let i = 0;
    for (const n of nomes) { const h = C[n], p = P[n]; i++; const vis = !!p && p[0] < 400; h.g.visible = vis; h.q.visible = vis; h.cacG.visible = vis; if (!vis) continue; const lado = p[0] > 0 ? 1 : -1; poe(h, p, n === 'azul' ? (e.vooAzul ?? 0) : n === 'minha' ? tm : tv - (i % 5) * (e.atraso ?? 0.35), i * 1.3, n === 'minha' ? { a: e.acel ?? 0.8, giro: 0.4 } : { a: 0.6 + (i % 4) * 0.14, dx: lado * 0.5, dz: ((i % 3) - 1) * 0.5 }); }
    conf.visible = !!P.conf; if (P.conf) { conf.position.set(P.conf[0], 0, P.conf[1]); conf.rotation.y = P.conf[2] * RAD; }
    const tb = e.vooB ?? tv; gl.forEach((g, k) => { const s = tb - k * 0.5; g.position.y = s <= 0 ? 0 : 0.4 * s + (0.7 + k * 0.12) * s * s; g.visible = g.position.y < 75 && !(e.bairro === 0); });
    const fo = e.frota ?? 0; gf.forEach((g, k) => { g.visible = noite && fo > 0.01; g.rotation.y = (k % 2 ? -1 : 1) * t * (0.05 + k * 0.006) + k; g.position.y = (fo - 1) * 70 + Math.sin(t * 0.7 + k) * 0.8; });
    { const q = e.po, k = e.poK ?? 0; for (const o of pol) { const [cx, cz, w, a] = o.userData.v; o.visible = !!q && k > 0 && k < 1; if (!o.visible) continue; const R = 3.9 + k * 2.6 * w; o.position.set(q[0] + cx * R, 0.15 + k * 1.5 * (w - 0.45), q[1] + cz * R); const s = Math.sin(Math.PI * Math.pow(k, 0.45)) * 0.27 * w * (0.6 + 0.4 * Math.sin(a * 7)); o.scale.setScalar(Math.max(0.01, s)); o.rotation.set(a, a * 2 + k, a); } }
    C.minha.porta.rotation.y = (e.porta ?? 0) * 1.75; C.azul.porta.rotation.y = (e.portaAzul ?? 0) * 1.6; for (const n of outros) C[n].porta.rotation.y = (e.portaViz ?? 0) * 1.6;
    for (const [p, s] of C.minha.folhas) p.rotation.y = s * (e.janela ?? 1) * 2.75; for (const p of C.minha.cortina) p.scale.x = 0.2 + 0.8 * (e.cortina ?? 0);
    const tr = e.treme ?? 0; C.minha.lampada.rotation.set(Math.sin(t * 7) * 0.35 * tr, 0, Math.cos(t * 6.1) * 0.3 * tr);
    if (C.minha.cobertor) C.minha.cobertor.visible = e.cobertor !== 0;
    const kc = e.tensao ?? 0; C.azul.cor.forEach((f, k) => f(Math.max(0, Math.min(1.1, kc + (kc > 0.05 ? Math.sin(t * 23 + k * 2) * 0.06 : 0)))));
    for (const [g, c, k] of [['domino', cao, 'cao'], ['filhote', cao0, 'cao0']]) { const q = e[k]; c.g.visible = !!q; if (q) { c.g.position.set(q[0], q[1], q[2]); c.g.rotation.y = (q[3] ?? 0) * RAD; c.pose(t, e[k + 'Modo'] || 'parado', { rabo: e.rabo ?? 0.6, vira: e.caoVira, boca: e.caoBoca, inclina: e.caoInclina }); } }
    for (const n of ['lixeira', 'saco', 'cartaz', 'papelao', 'caneca', 'festa']) { const q = e['o_' + n], o = cen.objetos[n]; o.visible = !!q; if (q) { o.position.set(q[0], q[1], q[2]); o.rotation.set((q[4] ?? 0) * RAD, (q[3] ?? 0) * RAD, (q[5] ?? 0) * RAD); } }
  });
  cen.marca('torre', [0, 0, 26], { alvo: [0, 11.6, 24.2] });
  // ---------- luz
  const seguir = (o) => { o.traverse((m) => { m.frustumCulled = false; }); o.children.forEach((m) => { m.onBeforeRender = (a, b, c) => { o.position.copy(c.position); o.updateMatrixWorld(true); }; }); };
  if (noite) {
    const ceu = ceuNoturno({ topo: '#050d2a', horizonte: '#2f5596', baixo: '#141a30', lua: true, raio: 180, estrelas: 900, dirLua: [-0.30, 0.44, 0.84] }); seguir(ceu); G.add(ceu);
    cen.luzes.hemisferio({ ceu: '#93a3dc', chao: '#3d3542', forca: 0.42 }); cen.luzes.lua({ dir: [-0.62, 0.85, 0.42], cor: '#ccd6ff', forca: 1.05, area: 30, centro: [0, 0, -6] });
    cen.luzes.pratica({ nome: 'quarto', pos: [0, 0, 0], cor: '#ffdca0', forca: 1.1, tam: 0.01, halo: 0.01, dist: 6, luz: true }); C.minha.g.add(cen.luzes.lista.get('quarto').grupo); cen.luzes.lista.get('quarto').grupo.position.set(1.9, 2.3, -2.0);
    cen.luzes.pratica({ nome: 'luar', pos: [X + 2.3, 2.75, 1.7], cor: '#a9c2ff', forca: 1.2, tam: 0.01, halo: 0.01, dist: 8, luz: true }); for (const n of ['quarto', 'luar']) cen.luzes.lista.get(n).grupo.traverse((o) => { if (o.isMesh || o.isSprite) o.scale.setScalar(0.0001); });
    cen.fundo = 0x0a1030; cen.cine = { nevoa: { cor: '#1f3a6e', dens: 0.0062, alt: 9 }, ceu: { topo: '#071436', hor: '#3a5a9c', baixo: '#101422', int: 0.45 }, molhado: 1, halo: 0.42 };
    cen.corPadrao = { sombra: '#4a68a8', luz: '#ffd2a0', tint: 0.12, contraste: 1.12, sat: 1.14, vinheta: 0.36, expo: 1.32 };
  } else {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(195, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color('#3f8fe0') }, b: { value: new THREE.Color('#ffe9c8') } }, vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform vec3 a,b; varying vec3 v; void main(){ gl_FragColor = vec4(mix(b, a, pow(clamp(v.y*1.7,0.0,1.0), 0.5)), 1.0); }' })); dome.layers.set(CAMADA.SEM_TRACO); dome.renderOrder = -10; const ceu = new THREE.Group(); ceu.add(dome); seguir(ceu); G.add(ceu);
    const mn = basico({ cor: '#fffaf0' }), nv = new Lote(); for (let i = 0; i < 22; i++) { const a = r() * 6.28, y = 50 + r() * 34, k = 5 + r() * 7; for (let j = 0; j < 5; j++) nv.add(caixa(1, 0.55, 0.8, 0.2, 2), mn, [Math.cos(a) * 140 + (r() - 0.5) * k * 2.4, y + r() * k * 0.4, Math.sin(a) * 140 + (r() - 0.5) * k], [0, -a, 0], [k * (0.7 + r()), k, k]); } nv.fechar(G, { sombra: false, recebe: false, semTraco: true });
    cen.luzes.hemisferio({ ceu: '#bcd8ff', chao: '#8a7f5e', forca: 0.52 }); cen.luzes.lua({ dir: [-0.72, 0.8, -0.38], cor: '#ffe0b4', forca: 1.35, area: 30, centro: [0, 0, -6] });
    cen.fundo = 0xbfe0ff; cen.cine = { nevoa: { cor: '#ffe6c8', dens: 0.0026, alt: 14 }, ceu: { topo: '#5d9ae0', hor: '#ffe9cd', baixo: '#8d8468', int: 0.6, luzes: [[9, 8, 6, 3, '#fff0d0', 14]] }, molhado: 0, halo: 0 };
    cen.corPadrao = { sombra: '#7a8ec0', luz: '#fff0d8', tint: 0.08, contraste: 1.06, sat: 1.16, vinheta: 0.24, expo: 0.95 };
  }
  return cen;
}
