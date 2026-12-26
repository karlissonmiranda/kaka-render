// cidade.js — cidade de blocos estilo Roblox, à noite (noite clara) ou de dia, 100% por código.
// Praça de lajota com a estátua no meio, anel de ruas de asfalto com faixa, calçadas com meio-fio, quatro avenidas, prédios de
// vários tamanhos com janelas acesas (textura própria) e térreo de lojas (vitrine, toldo listrado, letreiro), postes, árvores e
// bancos de blocos, carros, a placa de boas-vindas com texto, torres de holofote e o céu (estrelas e lua; ou azul com nuvens).
// A geometria parada é fundida por material (poucas chamadas de desenho: roda bem em PC fraco).
//   cenas: { praca: { kit: 'cidade', op: { hora: 'noite' | 'dia', placa: 'BEM-VINDO A VILA AURORA\nPROIBIDO APAGAR A LUZ',
//                     estatua: 'O FUNDADOR', semente: 7, lojas: ['PADARIA', ...] } } }
//   estado: { luzesCidade: 0..1 (a cidade apagando: janelas, letreiros, vitrines e postes juntos; aceita chaves no tempo) }
//   marcas: praca, praca_n/s/l/o, estatua (alvo na cabeça), placa, av0…av8 (avenida norte), calcada_l0…, rua_n/s/l/o,
//           esquina_ne/no/se/so, loja1…loja8, banco1…, carro1…  ·  câmeras: aerea, praca_ampla, avenida, placa_frente
import * as THREE from 'three';
import { Cenario, M, ceuNoturno } from '../cenarios.js';
import { malha, caixa, cilindro, cone, fundir, novaId, CAMADA } from '../geo.js';
import { toon, basico, canvas, texDe, texRuido, texPiso, texPlaca, texListras } from '../toon.js';
import { sorteio } from '../util.js';

const PR = 14, ANEL = 8, CALC = 4, AV = 5;            // meia praça, largura do anel de rua, calçada, meia avenida
const Y_RUA = -0.1, FIM_N = 135, FIM = 85;             // altura do asfalto; comprimento das avenidas (norte e as outras)
const LOJAS = ['PADARIA', 'LANCHES', 'FARMÁCIA', 'MERCADINHO', 'AÇAÍ', 'PIZZARIA', 'BARBEARIA', 'SORVETES', 'BAZAR', 'PET SHOP', 'LOTÉRICA', 'ÓTICA', 'CAFÉ', 'PAPELARIA', 'HAMBÚRGUER', 'SALÃO'];
const CORES_PREDIO = ['#b4553f', '#d9c7a3', '#8f9aa6', '#5e8c87', '#7d6a9c', '#c98c4a', '#e6e1d6', '#6f7f5a'];

class Lote { // junta a geometria parada por material
  constructor() { this.por = new Map(); }
  add(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], esc = [1, 1, 1]) {
    const g = geo.clone(); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...esc)));
    if (!this.por.has(mat)) this.por.set(mat, []); this.por.get(mat).push(g);
  }
  fechar(grupo, op = {}) { for (const [mat, gs] of this.por) { const m = malha(fundir(gs), mat, { ...op, id: novaId() }); grupo.add(m); } this.por.clear(); }
}

function texFachada(cor, noite, semente) { // 8 × 8 vãos de janela (3 m × 3,2 m cada) e a máscara das acesas
  const S = 1024, B = S / 8, c = canvas(S, S), g = c.getContext('2d'), ce = canvas(S, S), ge = ce.getContext('2d'), r = sorteio(semente);
  const base = new THREE.Color(cor); g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`; g.fillRect(r() * S, r() * S, 2 + r() * 10, 2 + r() * 6); }
  ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const x = i * B + B * 0.22, y = j * B + B * 0.2, w = B * 0.56, h = B * 0.55;
    g.fillStyle = '#' + base.clone().multiplyScalar(0.72).getHexString(); g.fillRect(x - 5, y - 5, w + 10, h + 12);   // moldura
    g.fillStyle = noite ? '#141a33' : '#9cc3e6'; g.fillRect(x, y, w, h);
    if (!noite) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.65, y); g.lineTo(x + w * 0.2, y + h); g.fill(); }
    g.fillStyle = '#' + base.clone().multiplyScalar(0.6).getHexString(); g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x - 6, y + h + 6, w + 12, 7);  // divisória e peitoril
    if (r() < 0.42) { const quente = r() < 0.75; ge.fillStyle = quente ? '#ffd38a' : '#bfe0ff'; ge.fillRect(x, y, w, h); if (r() < 0.5) { ge.fillStyle = '#5a3a20'; ge.fillRect(x + w * 0.62, y, w * 0.38, h); } }
  }
  const t = texDe(c), te = texDe(ce); for (const x of [t, te]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; }
  return { t, te };
}
function caixaFachada(w, h, d, offU = 0, offV = 0) { // caixa com UV em metros (24 m × 25,6 m = a textura inteira); topo e fundo sem janela
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, p = g.attributes.position;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k, x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (f === 2 || f === 3) { uv.setXY(i, 0.01, 0.99); continue; }
    const horiz = f < 2 ? (f === 0 ? -z : z) : (f === 4 ? x : -x);
    uv.setXY(i, (horiz + offU) / 24, (y + h / 2 + offV) / 25.6);
  }
  return g;
}

export default function cidade(nucleo, cena, op = {}) {
  const cen = new Cenario(op.nome || 'cidade', nucleo, cena);
  const noite = (op.hora || 'noite') !== 'dia', r = sorteio(op.semente || 7), L = new Lote(), G = cen.grupo;
  const nomesLuz = [];
  // ---------- materiais
  const mLaj = M.t('#bdb3a2', { mapa: texPiso('ladrilho', '#bdb3a2', { rep: [10, 10] }), unico: true, borda: 0.03 });
  const mAsf = M.t('#3a3a42', { mapa: texPiso('asfalto', '#3a3a42', { rep: [30, 30] }), unico: true, borda: 0.02 });
  const mCalc = M.t('#a7a29a', { mapa: texRuido('#a7a29a', { rep: [20, 20], var: 0.08 }), unico: true, borda: 0.03 });
  const mGrama = M.t(noite ? '#2e5a3a' : '#5d9a4a', { mapa: texRuido(noite ? '#2e5a3a' : '#5d9a4a', { rep: [40, 40], var: 0.14 }), unico: true, borda: 0.02 });
  const mMeio = M.t('#d6d2c8', { borda: 0.04 }), mFaixa = basico({ cor: '#f4f1e6' }), mAmarela = basico({ cor: '#e7c23a' });
  const mPoste = M.t('#2e3038', { borda: 0.1 }), mTronco = M.t('#6b4a32', { borda: 0.08 }), mFolha = [M.t('#3f8f45', { borda: 0.1 }), M.t('#2f7a3c', { borda: 0.1 }), M.t('#5aa14a', { borda: 0.1 })];
  const mBanco = M.t('#9a6a3e', { borda: 0.08 }), mFerro = M.t('#3b3d45', { borda: 0.1 }), mPedra = M.t('#9aa0a8', { mapa: texRuido('#9aa0a8', { rep: [2, 2], var: 0.12 }), unico: true, borda: 0.12 });
  const mSebe = M.t('#2f6b39', { mapa: texRuido('#2f6b39', { rep: [6, 1], var: 0.2 }), unico: true, borda: 0.08 });
  // ---------- chão: grama em volta, praça, anel de asfalto, calçadas, avenidas
  L.add(new THREE.BoxGeometry(600, 0.2, 600), mGrama, [0, Y_RUA - 0.12, 0]);
  L.add(new THREE.BoxGeometry(PR * 2, 0.2, PR * 2), mLaj, [0, -0.1, 0]);
  const RA = PR + ANEL, RC = RA + CALC;
  L.add(new THREE.BoxGeometry(RA * 2, 0.2, RA * 2), mAsf, [0, Y_RUA - 0.1 - 0.001, 0]);
  for (const [x, z, w, d] of [[0, RA + CALC / 2, RC * 2, CALC], [0, -RA - CALC / 2, RC * 2, CALC], [RA + CALC / 2, 0, CALC, RA * 2], [-RA - CALC / 2, 0, CALC, RA * 2]]) L.add(new THREE.BoxGeometry(w, 0.2, d), mCalc, [x, -0.1, z]);
  for (const [x, z, w, d] of [[0, PR + 0.12, PR * 2 + 0.5, 0.25], [0, -PR - 0.12, PR * 2 + 0.5, 0.25], [PR + 0.12, 0, 0.25, PR * 2], [-PR - 0.12, 0, 0.25, PR * 2]]) L.add(new THREE.BoxGeometry(w, 0.24, d), mMeio, [x, -0.02, z]);
  const avs = [{ dir: [0, 1], fim: FIM_N }, { dir: [0, -1], fim: FIM }, { dir: [1, 0], fim: FIM }, { dir: [-1, 0], fim: FIM }];
  for (const a of avs) {
    const [dx, dz] = a.dir, comp = a.fim - RC, cx = dx * (RC + comp / 2), cz = dz * (RC + comp / 2), larg = dx ? [comp, 0, AV * 2] : [AV * 2, 0, comp];
    L.add(new THREE.BoxGeometry(larg[0] || AV * 2, 0.2, larg[2] || AV * 2), mAsf, [cx, Y_RUA - 0.1, cz]);
    for (const s of [-1, 1]) {
      const ox = dz ? s * (AV + CALC / 2) : 0, oz = dx ? s * (AV + CALC / 2) : 0;
      L.add(new THREE.BoxGeometry(dx ? comp : CALC, 0.2, dx ? CALC : comp), mCalc, [cx + ox, -0.1, cz + oz]);
    }
    for (let k = 0; k < comp / 6; k++) { const d = RC + 3 + k * 6; L.add(new THREE.BoxGeometry(dx ? 2.6 : 0.2, 0.02, dx ? 0.2 : 2.6), mAmarela, [dx * d, Y_RUA + 0.005, dz * d]); }
    // faixa de pedestre na boca da avenida
    for (let k = -4; k <= 4; k++) L.add(new THREE.BoxGeometry(dx ? 3 : 0.6, 0.02, dx ? 0.6 : 3), mFaixa, [dx * (RC - 2) + (dz ? k * 1.1 : 0), Y_RUA + 0.006, dz * (RC - 2) + (dx ? k * 1.1 : 0)]);
  }
  for (let k = 0; k < 4; k++) { const ang = k * Math.PI / 2; for (let i = -6; i <= 6; i++) { if (Math.abs(i) < 2) continue; const x = Math.cos(ang) * (PR + ANEL / 2), z = Math.sin(ang) * (PR + ANEL / 2), t = i * 2.4; L.add(new THREE.BoxGeometry(Math.abs(Math.sin(ang)) > 0.5 ? 1.4 : 0.18, 0.02, Math.abs(Math.sin(ang)) > 0.5 ? 0.18 : 1.4), mFaixa, [x + (Math.abs(Math.sin(ang)) > 0.5 ? t : 0), Y_RUA + 0.005, z + (Math.abs(Math.sin(ang)) > 0.5 ? 0 : t)]); } }
  // ---------- prédios: em volta da praça (de frente para ela) e ao longo das avenidas
  const fach = CORES_PREDIO.map((c, i) => texFachada(c, noite, (op.semente || 7) * 31 + i));
  const mFach = fach.map(({ t, te }, i) => { const m = toon({ cor: '#ffffff', mapa: t, borda: 0.05, unico: true }); m.emissiveMap = te; m.emissive = new THREE.Color('#ffffff'); m.emissiveIntensity = noite ? 1.15 : 0; m.userData.emBase = m.emissiveIntensity; return m; });
  const mTelhado = M.t('#4a4b55', { borda: 0.05 }), mCaixaDagua = M.t('#7d8290', { borda: 0.1 });
  const vitrines = [], letreiros = [];
  let nLoja = 0;
  const predio = (cx, cz, w, d, h, ang, comLoja) => { // (cx, cz) = meio da fachada no chão; ang = para onde a fachada olha (rad)
    const k = Math.floor(r() * mFach.length), ca = Math.cos(ang), sa = Math.sin(ang);
    const px = cx - sa * d / 2, pz = cz - ca * d / 2;      // centro do prédio (atrás da fachada)
    const g = caixaFachada(w, h, d, r() * 24, Math.floor(r() * 3) * 3.2);
    L.add(g, mFach[k], [px, h / 2 - 0.1, pz], [0, ang, 0]);
    L.add(new THREE.BoxGeometry(w + 0.4, 0.5, d + 0.4), mTelhado, [px, h + 0.15, pz], [0, ang, 0]);
    if (r() < 0.55) L.add(new THREE.BoxGeometry(1.6, 1.4, 1.6), mCaixaDagua, [px + (r() - 0.5) * w * 0.5, h + 1.1, pz + (r() - 0.5) * d * 0.5], [0, ang, 0]);
    const ext = Math.abs(ca) * w + Math.abs(sa) * d, prof = Math.abs(ca) * d + Math.abs(sa) * w;
    cen.colisores.addCaixa([px - ext / 2, -0.2, pz - prof / 2], [px + ext / 2, h + 0.5, pz + prof / 2], 'predio');
    if (!comLoja || nLoja >= 16) return;
    const nome = (op.lojas || LOJAS)[nLoja % (op.lojas || LOJAS).length]; nLoja++;
    const fx = cx + sa * 0.25, fz = cz + ca * 0.25, wl = Math.min(w - 0.8, 9);
    const corN = ['#ff4d6d', '#4dd2ff', '#ffd23f', '#7cff6b', '#ff8c42', '#c77dff'][nLoja % 6];
    // vitrine (acesa de noite), toldo listrado, letreiro
    const cv = canvas(256, 128), gv = cv.getContext('2d'); gv.fillStyle = noite ? '#ffe3a6' : '#d7ecf7'; gv.fillRect(0, 0, 256, 128);
    gv.fillStyle = noite ? 'rgba(90,60,30,0.55)' : 'rgba(40,70,90,0.35)'; for (let i = 0; i < 5; i++) gv.fillRect(14 + i * 48, 70 - (i % 2) * 14, 30, 58);
    gv.fillStyle = '#2b2b30'; gv.fillRect(124, 0, 8, 128); gv.fillRect(0, 0, 256, 8);
    const mV = toon({ cor: '#ffffff', mapa: texDe(cv), borda: 0.02, unico: true }); mV.emissiveMap = mV.map; mV.emissive = new THREE.Color('#ffffff'); mV.emissiveIntensity = noite ? 0.85 : 0; mV.userData.emBase = mV.emissiveIntensity; vitrines.push(mV);
    const vit = malha(new THREE.BoxGeometry(wl, 2.4, 0.3), mV); vit.position.set(fx, 1.2, fz); vit.rotation.y = ang; G.add(vit);
    const mT = M.t('#ffffff', { mapa: texListras(corN, '#f4f1e6', 8, { rep: [Math.round(wl / 1.6), 1] }), unico: true, borda: 0.06 });
    const told = malha(new THREE.BoxGeometry(wl + 0.6, 0.12, 1.5), mT); told.position.set(fx + sa * 0.75, 2.75, fz + ca * 0.75); told.rotation.set(0, ang, 0); told.rotateX(0.32); G.add(told);
    const tl = texPlaca(nome, { w: 1024, h: 256, fundo: '#16131c', cor: corN, corBorda: corN, ocupa: 0.6 });
    const mL = toon({ cor: '#ffffff', mapa: tl, borda: 0.02, unico: true }); mL.emissiveMap = tl; mL.emissive = new THREE.Color('#ffffff'); mL.emissiveIntensity = noite ? 1.2 : 0.15; mL.userData.emBase = mL.emissiveIntensity; letreiros.push(mL);
    const let_ = malha(new THREE.BoxGeometry(Math.min(wl, 6.5), 1.3, 0.2), mL); let_.position.set(fx + sa * 0.12, 3.8, fz + ca * 0.12); let_.rotation.y = ang; G.add(let_);
    cen.marca('loja' + nLoja, [cx + sa * 2.2, 0, cz + ca * 2.2], { gira: ang * 180 / Math.PI + 180, alvo: [fx, 2.2, fz] });
  };
  // em volta da praça: 4 lados × 2 trechos (a boca da avenida fica livre), fachada olhando para a praça
  const lados = [{ ang: Math.PI, eixo: 'x', z: RC }, { ang: 0, eixo: 'x', z: -RC }, { ang: -Math.PI / 2, eixo: 'z', x: RC }, { ang: Math.PI / 2, eixo: 'z', x: -RC }];
  for (const s of lados) for (const tre of [[-RC - 6, -AV - CALC], [AV + CALC, RC + 6]]) {
    let p = tre[0] + 0.5;
    while (p < tre[1] - 4) {
      const w = Math.min(tre[1] - p, 7 + r() * 6), h = 7 + Math.floor(r() * 5) * 3.2, d = 11 + r() * 5;
      const c = p + w / 2;
      if (s.eixo === 'x') predio(c, s.z, w - 0.3, d, h, s.ang, true); else predio(s.x, c, w - 0.3, d, h, s.ang, true);
      p += w;
    }
  }
  // ao longo das avenidas, dos dois lados, fachada olhando para a avenida
  for (const a of avs) {
    const [dx, dz] = a.dir;
    for (const s of [-1, 1]) {
      let p = RC + 6.5;
      while (p < a.fim - 6) {
        const w = 8 + r() * 8, h = 6.4 + Math.floor(r() * 7) * 3.2 * (p < 60 ? 1 : 1.25), d = 11 + r() * 6, c = p + w / 2;
        const off = AV + CALC;
        if (dz) predio(s * off, dz * c, w - 0.4, d, h, s > 0 ? -Math.PI / 2 : Math.PI / 2, p < 70 && r() < 0.6);
        else predio(dx * c, s * off, w - 0.4, d, h, s > 0 ? Math.PI : 0, p < 60 && r() < 0.5);
        p += w + 0.6;
      }
    }
  }
  // massa de prédios ao fundo (silhueta, sem detalhe)
  const mFundo = M.t(noite ? '#232646' : '#9fb0c6', { borda: 0.0 });
  for (let i = 0; i < 46; i++) { const ang = r() * Math.PI * 2, dist = 110 + r() * 60, w = 10 + r() * 18, h = 18 + r() * 40; L.add(new THREE.BoxGeometry(w, h, w * (0.7 + r() * 0.6)), mFundo, [Math.cos(ang) * dist, h / 2 - 0.2, Math.sin(ang) * dist], [0, r() * Math.PI, 0]); }
  // ---------- praça: sebes, árvores, bancos, postes
  for (const [x, z, w, d] of [[-8.5, 12.6, 9, 1], [8.5, 12.6, 9, 1], [-8.5, -12.6, 9, 1], [8.5, -12.6, 9, 1], [12.6, -8.5, 1, 9], [12.6, 8.5, 1, 9], [-12.6, -8.5, 1, 9], [-12.6, 8.5, 1, 9]]) { L.add(new THREE.BoxGeometry(w, 0.9, d), mSebe, [x, 0.35, z]); cen.colisores.addCaixa([x - w / 2, 0, z - d / 2], [x + w / 2, 0.9, z + d / 2], 'sebe'); }
  const arvoreBloco = (x, z, k = 1) => {
    L.add(new THREE.BoxGeometry(0.4 * k, 2.4 * k, 0.4 * k), mTronco, [x, 1.1 * k, z]);
    for (let i = 0; i < 3; i++) { const s = (1.5 + r() * 0.8) * k; L.add(new THREE.BoxGeometry(s, s, s), mFolha[i % 3], [x + (r() - 0.5) * 0.9 * k, (2.6 + i * 0.55) * k, z + (r() - 0.5) * 0.9 * k], [0, r() * 1.5, 0]); }
    cen.colisores.addCaixa([x - 0.3 * k, 0, z - 0.3 * k], [x + 0.3 * k, 2.4 * k, z + 0.3 * k], 'arvore');
  };
  for (const [x, z] of [[-10, 10], [10, 10], [-10, -10], [10, -10]]) arvoreBloco(x, z, 1.15);
  let nB = 0;
  const banco = (x, z, ang) => {
    nB++; const ca = Math.cos(ang), sa = Math.sin(ang);
    L.add(new THREE.BoxGeometry(2.2, 0.12, 0.6), mBanco, [x, 0.48, z], [0, ang, 0]);
    L.add(new THREE.BoxGeometry(2.2, 0.5, 0.1), mBanco, [x - sa * 0.3, 0.85, z - ca * 0.3], [0, ang, 0]);
    for (const s of [-1, 1]) L.add(new THREE.BoxGeometry(0.12, 0.48, 0.55), mFerro, [x + ca * s * 0.95, 0.22, z - sa * s * 0.95], [0, ang, 0]);
    cen.colisores.addCaixa([x - 1.1, 0, z - 1.1], [x + 1.1, 0.95, z + 1.1], 'banco' + nB, { removivel: true });
    cen.marca('banco' + nB, [x + sa * 0.05, 0, z + ca * 0.05], { gira: ang * 180 / Math.PI, assento: 0.48 });
  };
  banco(-6, 9.5, Math.PI); banco(6, 9.5, Math.PI); banco(-6, -9.5, 0); banco(6, -9.5, 0); banco(9.5, 5, -Math.PI / 2); banco(-9.5, -5, Math.PI / 2);
  // postes (bulbo aceso; só os da praça viram luz de verdade) + poça de luz no chão
  const cPoca = canvas(128, 128), gp = cPoca.getContext('2d'), gr = gp.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,214,150,0.2)'); gr.addColorStop(0.5, 'rgba(255,190,120,0.06)'); gr.addColorStop(1, 'rgba(255,180,110,0)'); gp.fillStyle = gr; gp.fillRect(0, 0, 128, 128);
  const mPoca = new THREE.MeshBasicMaterial({ map: texDe(cPoca), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  mPoca.userData.emBase = 1; const pocas = new Lote();
  let nP = 0;
  const posteBloco = (x, z, ang, real) => {
    nP++; const ca = Math.cos(ang), sa = Math.sin(ang);
    L.add(new THREE.BoxGeometry(0.22, 5.4, 0.22), mPoste, [x, 2.6, z]);
    L.add(new THREE.BoxGeometry(0.14, 0.14, 1.5), mPoste, [x + sa * 0.7, 5.25, z + ca * 0.7], [0, ang, 0]);
    L.add(new THREE.BoxGeometry(0.6, 0.18, 0.4), mPoste, [x + sa * 1.4, 5.15, z + ca * 1.4], [0, ang, 0]);
    const nome = 'poste' + nP; nomesLuz.push(nome);
    cen.luzes.pratica({ pos: [x + sa * 1.4, 5.02, z + ca * 1.4], cor: '#ffd9a0', forca: noite ? 1.1 : 0.15, tam: 0.42, halo: noite ? 1.0 : 0, dist: 14, luz: !!real && noite, nome, forma: 'caixa', esc: [1.2, 0.25, 0.8] });
    if (noite) pocas.add(new THREE.PlaneGeometry(7, 7), mPoca, [x + sa * 1.4, 0.03 + (Math.abs(x) > PR || Math.abs(z) > PR ? Y_RUA + 0.1 : 0), z + ca * 1.4], [-Math.PI / 2, 0, 0]);
  };
  for (const [x, z, a] of [[-PR + 1, PR - 1, 0.785], [PR - 1, PR - 1, -0.785], [-PR + 1, -PR + 1, 2.356], [PR - 1, -PR + 1, -2.356]]) posteBloco(x, z, a + Math.PI, true);
  for (const a of avs) { const [dx, dz] = a.dir; for (let p = RC + 8; p < a.fim - 4; p += 18) for (const s of [-1, 1]) { const off = AV + 0.6; if (dz) posteBloco(s * off, dz * p, s > 0 ? -Math.PI / 2 : Math.PI / 2, false); else posteBloco(dx * p, s * off, s > 0 ? Math.PI : 0, false); } }
  for (const s of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) posteBloco(s[0] * (RA + 1), s[1] * (RA + 1), Math.atan2(-s[0], -s[1]), false);
  // ---------- estátua (abertura: o drone cai na praça até ela)
  const est = new THREE.Group(); est.name = 'estatua';
  est.add(malha(caixa(3.2, 1.6, 3.2, 0.08), mPedra).translateY(0.7));
  est.add(malha(caixa(2.4, 0.5, 2.4, 0.06), mPedra).translateY(1.75));
  const ep = 0.42, mE = mPedra, add = (w, h, d, x, y, z, rx = 0, rz = 0) => { const m = malha(caixa(w * ep, h * ep, d * ep, 0.05), mE); m.position.set(x * ep, 2.0 + y * ep, z * ep); m.rotation.set(rx, 0, rz); est.add(m); };
  add(2, 2, 1, 0, 3.0, 0); add(1.25, 1.15, 1.15, 0, 4.65, 0); add(1, 2, 1, -0.5, 1.0, 0); add(1, 2, 1, 0.5, 1.0, 0);
  add(1, 2, 1, -1.5, 3.0, 0); add(1, 2, 1, 1.6, 4.4, 0, 0, -2.6);
  const tPl = texPlaca(op.estatua || 'O FUNDADOR', { w: 1024, h: 256, fundo: '#3d3a33', cor: '#e8d9a8', corBorda: '#c9b37a' });
  const pl = malha(new THREE.PlaneGeometry(2.2, 0.55), toon({ cor: '#ffffff', mapa: tPl, borda: 0.02, unico: true })); pl.position.set(0, 0.8, 1.61); est.add(pl);
  est.rotation.y = Math.PI;   // a estátua e a plaquinha olham para o sul (de onde o drone da abertura chega)
  cen.add(est, 'estatua'); cen.colisores.addCaixa([-1.7, 0, -1.7], [1.7, 4.9, 1.7], 'estatua');
  // ---------- placa de boas-vindas (entrada da avenida norte, olhando para a praça)
  const tP = texPlaca(op.placa || 'BEM-VINDO A VILA AURORA', { w: 1536, h: 640, fundo: '#f2e6c9', cor: '#2b2622', corBorda: '#6b3f22', ocupa: 0.7 });
  const placa = new THREE.Group(); placa.name = 'placa';
  for (const s of [-1, 1]) placa.add(malha(caixa(0.35, 4.2, 0.35, 0.04), mTronco).translateX(s * 3.3).translateY(2.1));
  const quad = malha(caixa(7.4, 3.1, 0.25, 0.06), M.t('#6b3f22', { borda: 0.1 })); quad.position.y = 3.2; placa.add(quad);
  const face = malha(new THREE.PlaneGeometry(7.0, 2.75), toon({ cor: '#ffffff', mapa: tP, borda: 0.01, unico: true })); face.position.set(0, 3.2, 0.14); placa.add(face);
  placa.position.set(0, -0.1, RC + 3); placa.rotation.y = Math.PI; cen.add(placa, 'placa'); cen.colisores.addCaixa([-3.7, 0, RC + 2.7], [3.7, 4.8, RC + 3.3], 'placa');
  // ---------- torres de holofote (noite clara: cone largo sobre a praça)
  for (const s of [-1, 1]) {
    const x = s * (RC + 2), z = -RC - 2;
    for (const [ox, oz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) L.add(new THREE.BoxGeometry(0.16, 12, 0.16), mFerro, [x + ox, 6, z + oz]);
    L.add(new THREE.BoxGeometry(2, 0.3, 2), mFerro, [x, 12, z]);
    if (noite) { const nome = 'holofote' + (s > 0 ? 'L' : 'O'); nomesLuz.push(nome); cen.luzes.spot({ nome, pos: [x, 12.4, z], alvo: [-s * 2, 0, 2], cor: '#e9f0ff', forca: 2.4, ang: 34, pen: 0.5, sombra: s > 0, mapa: 1024, cone: true, coneComp: 22, conePorc: 0.05 }); }
  }
  // ---------- carros parados
  const carro = (nome, x, z, ang, cor) => {
    const g = new THREE.Group(), mc = M.t(cor, { borda: 0.12 }), mv = M.t(noite ? '#1a2238' : '#6d8fb0', { borda: 0.2 });
    g.add(malha(caixa(1.9, 0.75, 4.2, 0.12), mc).translateY(0.62));
    const cab = malha(caixa(1.7, 0.62, 2.2, 0.1), mc); cab.position.set(0, 1.28, -0.2); g.add(cab);
    for (const zz of [0.86, -1.28]) { const v = malha(new THREE.BoxGeometry(1.5, 0.48, 0.05), mv); v.position.set(0, 1.3, zz); v.rotation.x = zz > 0 ? -0.35 : 0.35; g.add(v); }
    for (const sx of [-1, 1]) { const v = malha(new THREE.BoxGeometry(0.05, 0.45, 1.9), mv); v.position.set(sx * 0.86, 1.3, -0.2); g.add(v); }
    const mr = M.t('#1b1b20', { borda: 0.05 });
    for (const [sx, sz] of [[-1, 1.3], [1, 1.3], [-1, -1.35], [1, -1.35]]) { const w = malha(cilindro(0.38, 0.38, 0.3, 14), mr); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.92, 0.38, sz); g.add(w); }
    const mf = basico({ cor: '#fff3d2' }); mf.color.multiplyScalar(noite ? 2.4 : 1); const mt = basico({ cor: '#ff2a2a' }); mt.color.multiplyScalar(noite ? 2 : 0.8);
    for (const sx of [-1, 1]) { const f = malha(new THREE.BoxGeometry(0.4, 0.18, 0.06), mf, { semTraco: true }); f.position.set(sx * 0.62, 0.78, 2.11); g.add(f); const tr = malha(new THREE.BoxGeometry(0.36, 0.16, 0.06), mt, { semTraco: true }); tr.position.set(sx * 0.66, 0.8, -2.11); g.add(tr); }
    g.position.set(x, Y_RUA, z); g.rotation.y = ang; cen.add(g, nome);
    const ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang)), ex = ca * 1.0 + sa * 2.15, ez = sa * 1.0 + ca * 2.15;
    cen.colisores.addCaixa([x - ex, Y_RUA, z - ez], [x + ex, Y_RUA + 1.7, z + ez], nome, { obj: g, removivel: true });
    cen.marca(nome, [x, Y_RUA, z], { gira: ang * 180 / Math.PI, alvo: [x, 1.0, z] });
  };
  const coresCarro = ['#d64541', '#2e86de', '#f5c542', '#e9e9ee', '#27ae60', '#8e44ad', '#2d3436', '#e67e22'];
  carro('carro1', RA - 1.6, 6, 0, coresCarro[0]); carro('carro2', -RA + 1.6, -7, Math.PI, coresCarro[1]); carro('carro3', 7, RA - 1.6, Math.PI / 2, coresCarro[2]);
  carro('carro4', -AV + 1.6, 52, 0, coresCarro[3]); carro('carro5', AV - 1.6, 78, Math.PI, coresCarro[4]); carro('carro6', -AV + 1.6, 104, 0, coresCarro[5]);
  carro('carro7', 40, -AV + 1.6, Math.PI / 2, coresCarro[6]); carro('carro8', -46, AV - 1.6, -Math.PI / 2, coresCarro[7]);
  // árvores nas calçadas das avenidas
  for (const a of avs) { const [dx, dz] = a.dir; for (let p = RC + 14; p < a.fim - 6; p += 18) for (const s of [-1, 1]) { const off = AV + CALC - 0.9; if (dz) arvoreBloco(s * off, dz * p); else arvoreBloco(dx * p, s * off); } }
  L.fechar(G); pocas.fechar(G, { sombra: false, recebe: false, semTraco: true });
  // ---------- céu, névoa e luz
  const seguir = (o) => { o.traverse((m) => { m.frustumCulled = false; }); o.children.forEach((m) => { m.onBeforeRender = (rr, ss, cam) => { o.position.copy(cam.position); o.updateMatrixWorld(true); }; }); };
  if (noite) {
    const ceu = ceuNoturno({ topo: '#0a0c26', horizonte: '#2c2a62', baixo: '#101025', lua: true, raio: 180 }); seguir(ceu); G.add(ceu);
    cen.luzes.hemisferio({ ceu: '#6c7ce0', chao: '#2a2344', forca: 0.62 });
    cen.luzes.lua({ dir: [-0.45, 0.85, -0.35], cor: '#a9b8ff', forca: 0.5, area: 70, centro: [0, 0, 10] });
    cen.fog = new THREE.Fog('#1c1f45', 70, 205); cen.fundo = 0x101028; cen.nevoaCor = '#2b2f66';
  } else {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTopo: { value: new THREE.Color('#3f8de0') }, uHor: { value: new THREE.Color('#bfe3ff') } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uTopo, uHor; varying vec3 vD; void main(){ float y = max(vD.y, 0.0); gl_FragColor = vec4(mix(uHor, uTopo, pow(y, 0.6)), 1.0); }' }));
    dome.layers.set(CAMADA.SEM_TRACO); dome.renderOrder = -10;
    const ceu = new THREE.Group(); ceu.add(dome);
    const mN = basico({ cor: '#ffffff' }); mN.color.multiplyScalar(1.08); const nuv = new Lote();
    for (let i = 0; i < 26; i++) { const ang = r() * Math.PI * 2, dist = 90 + r() * 70, y = 55 + r() * 35, k = 6 + r() * 10; for (let j = 0; j < 4; j++) nuv.add(new THREE.BoxGeometry(k * (1 + r()), k * 0.45, k * (0.8 + r() * 0.6)), mN, [Math.cos(ang) * dist + (r() - 0.5) * k * 1.6, y + r() * k * 0.3, Math.sin(ang) * dist + (r() - 0.5) * k]); }
    nuv.fechar(ceu, { sombra: false, recebe: false, semTraco: true });
    seguir(ceu); G.add(ceu);
    cen.luzes.hemisferio({ ceu: '#cfe6ff', chao: '#6f8f55', forca: 1.0 });
    cen.luzes.lua({ dir: [0.55, 1.0, 0.35], cor: '#fff1d6', forca: 1.7, area: 75, centro: [0, 0, 10] });
    cen.fog = new THREE.Fog('#cfe6ff', 90, 215); cen.fundo = 0xbfe3ff;
    cen.corPadrao = { sombra: '#7d8798', luz: '#fff4e4', sat: 1.08, contraste: 1.04, vinheta: 0.18, tint: 0.08 };
  }
  // ---------- a cidade apagando: estado.luzesCidade (0..1) apaga janelas, vitrines, letreiros, poças e postes juntos
  const emiss = [...mFach, ...vitrines, ...letreiros];
  cen.animados.push((t, estado) => {
    const k = estado && estado.luzesCidade !== undefined ? Math.max(0, Math.min(1, +estado.luzesCidade)) : 1;
    cen._kCidade = k;
    for (const m of emiss) m.emissiveIntensity = m.userData.emBase * k;
    mPoca.opacity = k;
  });
  const aplicar0 = cen.luzes.aplicar.bind(cen.luzes);
  cen.luzes.aplicar = (t, regras, base) => {
    const k = cen._kCidade ?? 1; if (k >= 0.999) return aplicar0(t, regras, base);
    const b = { ...base }; for (const n of nomesLuz) b[n] = (base[n] ?? 1) * k; return aplicar0(t, regras, b);
  };
  cen.estadoLuz = {};
  cen.tracoPadrao = { larg: 1.25, largPers: 1.9, forca: 0.85 };   // contorno mais fino: plástico de bloco, não desenho
  // ---------- marcas e câmeras prontas
  cen.marca('praca', [0, 0, -6]); cen.marca('praca_n', [0, 0, 8]); cen.marca('praca_s', [0, 0, -8]); cen.marca('praca_l', [-8, 0, 0], { gira: 90 }); cen.marca('praca_o', [8, 0, 0], { gira: -90 });
  cen.marca('estatua', [0, 0, 0], { gira: 180, alvo: [0, 4.6, 0] }); cen.marca('placa', [0, -0.1, RC + 3], { gira: 180, alvo: [0, 3.2, RC + 3] });
  for (let i = 0; i <= 8; i++) { cen.marca('av' + i, [0, Y_RUA, RC + 6 + i * 13]); cen.marca('calcada_l' + i, [-(AV + CALC / 2), 0, RC + 6 + i * 13]); cen.marca('calcada_o' + i, [AV + CALC / 2, 0, RC + 6 + i * 13]); }
  cen.marca('rua_n', [0, Y_RUA, PR + ANEL / 2]); cen.marca('rua_s', [0, Y_RUA, -PR - ANEL / 2]); cen.marca('rua_l', [-PR - ANEL / 2, Y_RUA, 0]); cen.marca('rua_o', [PR + ANEL / 2, Y_RUA, 0]);
  for (const [n, sx, sz] of [['ne', -1, 1], ['no', 1, 1], ['se', -1, -1], ['so', 1, -1]]) cen.marca('esquina_' + n, [sx * (RA + CALC / 2), 0, sz * (RA + CALC / 2)]);
  cen.camera('aerea', { pos: [0, 62, -58], olha: [0, 0, 4], lente: 26 });
  cen.camera('praca_ampla', { pos: [-17, 5.5, -17], olha: [0, 2.2, 0], lente: 20 });
  cen.camera('avenida', { pos: [0, 3.2, RC + 1], olha: [0, 4, FIM_N], lente: 32 });
  cen.camera('placa_frente', { pos: [0, 2.4, RC - 6.5], olha: [0, 3.1, RC + 3], lente: 30 });
  return cen;
}
