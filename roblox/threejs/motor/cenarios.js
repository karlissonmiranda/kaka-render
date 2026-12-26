// cenarios.js — kit de cenário por código: Cenario (grupo + marcas + câmeras + colisores + luzes), sala genérica,
// céu noturno, externa (rua/estrada) e adereços (celular com tela viva, lanterna, alavanca, placa, papel, relógio, porta...).
import * as THREE from 'three';
import { malha, mesmaId, novaId, caixa, esfera, cilindro, toro, plano, tubo, torno, extrusao, Colisores, CAMADA } from './geo.js';
import { toon, basico, vidro, texRuido, texPiso, texPlaca, TelaViva, canvas, texDe } from './toon.js';
import { Luzes, matHalo } from './luz.js';
import { sorteio } from './util.js';

export class Cenario {
  constructor(nome, nucleo, cena) {
    this.nome = nome; this.nucleo = nucleo; this.U = nucleo.U;
    this.grupo = new THREE.Group(); this.grupo.name = 'cen_' + nome; cena.add(this.grupo);
    this.marcas = {}; this.cameras = {}; this.objetos = {}; this.telas = []; this.espelhos = []; this.efeitos = []; this.animados = [];
    this.colisores = new Colisores();
    this.luzes = new Luzes(this.grupo, nucleo);
    this.fundo = 0x05040a;
    this.estadoLuz = {}; this.regrasLuz = [];
    this.nevoa = null; this.corTraco = null; this.cor = {};
  }
  add(o, nome) { this.grupo.add(o); if (nome) { o.name = nome; this.objetos[nome] = o; } return o; }
  marca(nome, pos, op = {}) { this.marcas[nome] = { pos: new THREE.Vector3(...pos), gira: op.gira || 0, ...op }; return this.marcas[nome]; }
  camera(nome, op) { this.cameras[nome] = op; }
  solido(o, nome) { this.colisores.add(o); if (nome) o.name = nome; return o; }
  // posição de um nome: marca, objeto ou ponto
  ponto(nome) {
    if (this.marcas[nome]) { const m = this.marcas[nome]; return m.alvo ? new THREE.Vector3(...m.alvo) : m.pos.clone(); }
    const o = this.objetos[nome]; if (o) { o.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(o); return b.getCenter(new THREE.Vector3()); }
    return null;
  }
  raio(nome) { const o = this.objetos[nome]; if (!o) return 0.12; const b = new THREE.Box3().setFromObject(o); const s = b.getSize(new THREE.Vector3()); return Math.max(0.04, Math.max(s.x, s.y, s.z) * 0.5); }
  visivel(v) { this.grupo.visible = v; }
  atualizar(t, estado) { for (const tv of this.telas) tv.atualizar(t, estado); for (const a of this.animados) a(t, estado); }
}

// ---------- materiais de cenário ----------
export const M = {
  t: (cor, op = {}) => toon({ cor, borda: op.borda ?? 0.06, bordaCor: op.bordaCor || '#7f8fd8', ...op }),
};

// ---------- céu noturno (cúpula com gradiente, estrelas e lua) ----------
export function ceuNoturno(op = {}) {
  const g = new THREE.Group();
  const m = new THREE.ShaderMaterial({
    uniforms: { uTopo: { value: new THREE.Color(op.topo || '#070818') }, uHor: { value: new THREE.Color(op.horizonte || '#2a2350') }, uBaixo: { value: new THREE.Color(op.baixo || '#0b0a16') } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uTopo, uHor, uBaixo; varying vec3 vD; void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(uHor, uTopo, pow(y, 0.55)) : mix(uHor, uBaixo, pow(-y, 0.4)); gl_FragColor = vec4(c, 1.0); }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const cup = new THREE.Mesh(new THREE.SphereGeometry(op.raio || 150, 32, 16), m); cup.layers.set(CAMADA.SEM_TRACO); g.add(cup);
  const r = sorteio(op.semente || 3), n = op.estrelas ?? 600, pos = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { const th = r() * Math.PI * 2, y = 0.08 + r() * 0.9; const rr = Math.sqrt(1 - y * y); pos[i * 3] = Math.cos(th) * rr * 140; pos[i * 3 + 1] = y * 140; pos[i * 3 + 2] = Math.sin(th) * rr * 140; s[i] = r(); }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ge.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const me = new THREE.ShaderMaterial({ vertexShader: `attribute float aS; varying float vS; void main(){ vS = aS; gl_PointSize = 1.5 + aS * 2.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`, fragmentShader: `varying float vS; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.85,0.9,1.0) * (1.0 - r) * (0.4 + vS), 1.0); }`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const est = new THREE.Points(ge, me); est.layers.set(CAMADA.SEM_TRACO); g.add(est);
  if (op.lua !== false) { const lm = basico({ cor: '#f3efe2' }); lm.color.multiplyScalar(2.2); const lua = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 16), lm); const d = new THREE.Vector3(...(op.dirLua || [-0.5, 0.45, -0.75])).normalize().multiplyScalar(130); lua.position.copy(d); lua.layers.set(CAMADA.SEM_TRACO); g.add(lua); }
  g.renderOrder = -10;
  return g;
}

// ---------- adereços ----------
export const ADERECOS = {
  celular(cen, op = {}) {
    const g = new THREE.Group(); const id = novaId();
    const corpo = malha(caixa(0.072, 0.15, 0.009, 0.008), M.t(op.cor || '#16131c', { borda: 0.1 }), { id }); g.add(corpo);
    const [rw, rh] = op.res || [360, 760]; // close de tela legível pede mais resolução (ex.: [720, 1520])
    const tela = new TelaViva(rw, rh, op.desenhar || desenhoCelular(op));
    const mt = basico({ mapa: tela.tex }); mt.color.multiplyScalar(op.brilho ?? 1.6);
    const sup = malha(plano(0.064, 0.138), mt, { sombra: false, semTraco: true }); sup.position.z = 0.0052; g.add(sup);
    cen.telas.push(tela); g.userData.tela = tela;
    if (op.luz !== false) { const l = new THREE.PointLight(op.corLuz || '#bcd6ff', op.forcaLuz ?? 0.035, 0.9, 2); l.position.set(0, 0, 0.16); g.add(l); g.userData.luz = l; }
    return g;
  },
  lanterna(cen, op = {}) {
    const g = new THREE.Group(); const m = M.t(op.cor || '#2a2a33', { borda: 0.2 });
    const c = malha(cilindro(0.018, 0.016, 0.16, 16), m); c.rotation.x = Math.PI / 2; g.add(c);
    const cab = malha(cilindro(0.028, 0.02, 0.05, 16), m); cab.rotation.x = Math.PI / 2; cab.position.z = 0.1; g.add(cab);
    const lente = malha(cilindro(0.025, 0.025, 0.004, 16), basico({ cor: '#fff6dc', forca: 3 }), { semTraco: true }); lente.rotation.x = Math.PI / 2; lente.position.z = 0.126; g.add(lente);
    g.userData.ponta = new THREE.Vector3(0, 0, 0.13);
    if (op.esc) g.scale.setScalar(op.esc); // lanterna grande (a da viatura): o facho sai da ponta escalada
    return g;
  },
  // revólver: cano em +Z (o motor aponta com lookAt para a mira), cabo pra baixo.
  // estado da cena: cao 0..1 (o cão engatilhando) · tiro 0..1 (clarão na boca do cano + luz)
  revolver(cen, op = {}) {
    const g = new THREE.Group(); const id = novaId();
    const corpo = new THREE.Group(); corpo.position.set(0, 0.036, 0.034); g.add(corpo); // mão no cabo
    const mA = M.t(op.cor || '#2b2c33', { borda: 0.35, bordaCor: '#c9d2ff' }), mC = M.t(op.corCabo || '#5a3a26', { borda: 0.2 });
    const cano = malha(cilindro(0.0105, 0.0105, 0.13, 14), mA, { id }); cano.rotation.x = Math.PI / 2; cano.position.set(0, 0.03, 0.1); corpo.add(cano);
    const mira = malha(caixa(0.006, 0.01, 0.012), mA, { id }); mira.position.set(0, 0.044, 0.158); corpo.add(mira);
    const tambor = malha(cilindro(0.022, 0.022, 0.045, 12), mA, { id }); tambor.rotation.x = Math.PI / 2; tambor.position.set(0, 0.022, 0.015); corpo.add(tambor);
    const arm = malha(caixa(0.024, 0.05, 0.075, 0.006), mA, { id }); arm.position.set(0, 0.012, -0.01); corpo.add(arm);
    const guarda = malha(new THREE.TorusGeometry(0.016, 0.0035, 6, 14, Math.PI), mA, { id }); guarda.rotation.set(0, Math.PI / 2, Math.PI); guarda.position.set(0, -0.012, 0.0); corpo.add(guarda);
    const cabo = malha(caixa(0.022, 0.075, 0.032, 0.008), mC); cabo.position.set(0, -0.035, -0.04); cabo.rotation.x = -0.32; corpo.add(cabo);
    const piv = new THREE.Group(); piv.position.set(0, 0.035, -0.045); corpo.add(piv);
    const cao = malha(caixa(0.009, 0.032, 0.014, 0.002), mA, { id }); cao.position.set(0, 0.011, -0.005); piv.add(cao);
    // clarão: estrela emissiva na boca do cano + luz de ponto (acende o rosto de quem atira)
    const mF = basico({ cor: '#ffd27a', transp: true, depthWrite: false }); mF.color.multiplyScalar(3.2); mF.blending = THREE.AdditiveBlending;
    const fl = new THREE.Group(); fl.position.set(0, 0.03, 0.18); corpo.add(fl);
    for (let i = 0; i < 3; i++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.05), mF); pl.rotation.z = (i * Math.PI) / 3; pl.layers.set(CAMADA.FX); fl.add(pl); }
    const nuc = new THREE.Mesh(esfera(0.035, 10, 8), mF); nuc.layers.set(CAMADA.FX); fl.add(nuc);
    const luz = new THREE.PointLight('#ffcf7a', 0, 6, 2); luz.position.set(0, 0.03, 0.22); corpo.add(luz);
    fl.visible = false;
    cen.animados.push((t, est) => {
      piv.rotation.x = -(est.cao ?? 0) * 0.85;
      const k = est.tiro ?? 0; fl.visible = k > 0.02; fl.scale.setScalar(0.5 + k * 1.1); fl.rotation.z = k * 0.7; luz.intensity = k * 60;
    });
    return mesmaId(g, id);
  },
  alavanca(cen, op = {}) {
    const g = new THREE.Group(); const base = malha(caixa(0.12, 0.12, 0.04, 0.01), M.t('#26242c')); g.add(base);
    const piv = new THREE.Group(); piv.position.z = 0.03; g.add(piv);
    const haste = malha(cilindro(0.012, 0.012, 0.34, 12), M.t(op.cor || '#d82634', { borda: 0.2 })); haste.rotation.z = Math.PI / 2; haste.position.x = -0.17; piv.add(haste);
    const pega = malha(esfera(0.026, 14, 10), M.t(op.cor || '#d82634', { borda: 0.2 })); pega.position.x = -0.34; piv.add(pega);
    g.userData.piv = piv; g.userData.pega = pega;
    g.userData.puxar = (k) => { piv.rotation.z = -k * 1.0; };
    return g;
  },
  placa(cen, op = {}) {
    const w = op.w || 0.8, h = op.h || 0.18;
    const t = texPlaca(op.texto || 'PLACA', { w: 1024, h: Math.round(1024 * h / w), fundo: op.fundo, cor: op.corTexto, borda: op.borda, ocupa: op.ocupa, peso: op.peso });
    const m = op.acesa ? basico({ mapa: t, forca: op.forca || 1.6 }) : toon({ cor: '#ffffff', mapa: t, borda: 0.02, unico: true });
    const b = M.t(op.corMoldura || '#2a2633');
    return malha(new THREE.BoxGeometry(w, h, 0.012), [b, b, b, b, m, b]); // face +Z (índice 4) leva o texto
  },
  papel(cen, op = {}) {
    const c = canvas(512, 680), g = c.getContext('2d'); g.fillStyle = '#f2ecdc'; g.fillRect(0, 0, 512, 680);
    g.strokeStyle = 'rgba(80,100,160,0.35)'; g.lineWidth = 2; for (let y = 90; y < 680; y += 44) { g.beginPath(); g.moveTo(20, y); g.lineTo(492, y); g.stroke(); }
    g.fillStyle = op.cor || '#22202a'; g.textAlign = 'center';
    const linhas = String(op.texto || '').split('\n'); let y = 150;
    for (const ln of linhas) { const dest = ln.startsWith('!'); const s = dest ? ln.slice(1) : ln; let tam = op.tam || 58; g.font = `${dest ? 900 : 700} ${tam}px ${op.fonte || 'Caveat'}`; while (g.measureText(s).width > 440 && tam > 20) { tam -= 2; g.font = `${dest ? 900 : 700} ${tam}px ${op.fonte || 'Caveat'}`; } g.fillStyle = dest ? '#c41d2c' : (op.cor || '#22202a'); g.fillText(s, 256, y); y += tam * 1.25; }
    const m = toon({ cor: '#ffffff', mapa: texDe(c), borda: 0.03, lados: true, unico: true });
    return malha(plano(0.21, 0.28), m);
  },
  relogio(cen, op = {}) {
    const g = new THREE.Group(); g.add(malha(caixa(0.22, 0.09, 0.05, 0.01), M.t('#121116')));
    const tela = new TelaViva(256, 100, (gg, W, H, t, est) => { const txt = (est && est.relogio) || op.texto || '4:04'; const pisca = op.piscaPontos && Math.floor(t * 2) % 2 ? txt.replace(':', ' ') : txt; const k = pisca; gg.fillStyle = '#050806'; gg.fillRect(0, 0, W, H); gg.font = '700 78px Montserrat'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillStyle = op.cor || '#72f5a8'; gg.fillText(pisca, W / 2, H / 2 + 4); return k; });
    const mt = basico({ mapa: tela.tex }); mt.color.multiplyScalar(1.8);
    const s = malha(plano(0.19, 0.074), mt, { sombra: false, semTraco: true }); s.position.z = 0.026; g.add(s);
    cen.telas.push(tela); return g;
  },
  porta(cen, op = {}) {
    const w = op.w || 0.9, h = op.h || 2.0, g = new THREE.Group(); const piv = new THREE.Group(); piv.position.x = -w / 2; g.add(piv);
    const folha = malha(caixa(w, h, 0.045, 0.01), M.t(op.cor || '#6b4a3a')); folha.position.set(w / 2, h / 2, 0); piv.add(folha);
    const mac = malha(esfera(0.03, 12, 8), M.t('#c9a64a', { borda: 0.3 })); mac.position.set(w - 0.08, h * 0.48, 0.04); piv.add(mac);
    g.userData.abrir = (k) => { piv.rotation.y = -k * 1.5; };
    return g;
  },
  lancheira(cen, op = {}) { const g = new THREE.Group(); g.add(malha(caixa(0.24, 0.17, 0.09, 0.02), M.t(op.cor || '#cfd6e6', { borda: 0.2 }))); const a = malha(new THREE.TorusGeometry(0.05, 0.008, 6, 16, Math.PI), M.t('#8a8fa0')); a.position.y = 0.085; g.add(a); return g; },
  mochila(cen, op = {}) { const g = new THREE.Group(); g.add(malha(caixa(0.3, 0.38, 0.16, 0.06), M.t(op.cor || '#3e6a4f'))); g.add(malha(caixa(0.22, 0.14, 0.06, 0.03), M.t(op.cor2 || '#2f5440')).translateZ(0.09).translateY(-0.06)); return g; },
};
export function desenhoCelular(op = {}) {
  return (g, W, H, t, est) => {
    const modo = (est && est.celular) || op.modo || 'hora';
    g.fillStyle = op.fundo || '#0d1020'; g.fillRect(0, 0, W, H);
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2b2f5c'); gr.addColorStop(1, '#0c0e1d'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff'; g.textAlign = 'center';
    if (modo === 'hora') { g.font = '800 150px Montserrat'; g.fillText((est && est.relogio) || op.hora || '4:04', W / 2, H * 0.36); g.font = '600 30px Montserrat'; g.fillText(op.data || 'terça-feira', W / 2, H * 0.43); }
    if (modo === 'semsinal' || op.semSinal) { g.font = '700 34px Montserrat'; g.fillStyle = '#ff6b6b'; g.fillText('SEM SERVIÇO', W / 2, H * 0.08); }
    if (modo === 'mensagem') { g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.roundRect(30, H * 0.55, W - 60, 150, 26); g.fill(); g.fillStyle = '#111'; g.textAlign = 'left'; g.font = '800 30px Montserrat'; g.fillText(op.de || 'Mãe', 56, H * 0.55 + 50); g.font = '600 28px Montserrat'; g.fillText((op.msg || '').slice(0, 26), 56, H * 0.55 + 98); }
    if (modo === 'chamada') { g.font = '700 46px Montserrat'; g.fillText(op.de || 'DESCONHECIDO', W / 2, H * 0.3); g.font = '600 30px Montserrat'; g.fillText('chamando...', W / 2, H * 0.36); g.fillStyle = '#22c55e'; g.beginPath(); g.arc(W * 0.7, H * 0.82, 50, 0, 7); g.fill(); g.fillStyle = '#ef4444'; g.beginPath(); g.arc(W * 0.3, H * 0.82, 50, 0, 7); g.fill(); }
    return modo + ((est && est.relogio) || '') + Math.floor(t * 2);
  };
}

// ---------- sala genérica (quarto, corredor, cozinha, porão) ----------
// op: { larg, prof, alt, parede, piso:{tipo,cor}, teto, janelas:[{parede:'n'|'s'|'l'|'o', x, w, h, y}], portas:[{parede, x, w, h}] }
export function sala(cen, op = {}) {
  const L = op.larg || 4, P = op.prof || 5, A = op.alt || 2.6, g = new THREE.Group();
  const mP = M.t(op.parede || '#4b4f7a', { mapa: texRuido(op.parede || '#4b4f7a', { rep: [2, 1], var: 0.08 }), unico: true });
  const pisoT = op.piso || { tipo: 'tabua', cor: '#5a4136' };
  const mPi = M.t('#ffffff', { mapa: texPiso(pisoT.tipo, pisoT.cor, { rep: [L / 1.5, P / 1.5] }), unico: true });
  const piso = malha(caixa(L, 0.1, P), mPi); piso.position.y = -0.05; g.add(piso);
  const teto = malha(caixa(L, 0.1, P), M.t(op.teto || '#383a5c')); teto.position.y = A + 0.05; g.add(teto);
  const paredes = { n: [0, A / 2, -P / 2, L, 'z'], s: [0, A / 2, P / 2, L, 'z'], l: [L / 2, A / 2, 0, P, 'x'], o: [-L / 2, A / 2, 0, P, 'x'] };
  for (const [k, [x, y, z, comp, eixo]] of Object.entries(paredes)) {
    if ((op.semParede || []).includes(k)) continue;
    const furos = [...(op.janelas || []).filter((j) => j.parede === k).map((j) => ({ ...j, tipo: 'j' })), ...(op.portas || []).filter((j) => j.parede === k).map((j) => ({ ...j, y: 0, tipo: 'p' }))];
    const s = new THREE.Shape([new THREE.Vector2(-comp / 2, 0), new THREE.Vector2(comp / 2, 0), new THREE.Vector2(comp / 2, A), new THREE.Vector2(-comp / 2, A)]);
    for (const f of furos) { const fy = f.y ?? 0.9, fw = f.w || 1, fh = f.h || (f.tipo === 'p' ? 2.05 : 1.1), fx = f.x || 0; const h = new THREE.Path([new THREE.Vector2(fx - fw / 2, fy), new THREE.Vector2(fx + fw / 2, fy), new THREE.Vector2(fx + fw / 2, fy + fh), new THREE.Vector2(fx - fw / 2, fy + fh)]); s.holes.push(h); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }); geo.translate(0, 0, -0.06);
    const w = malha(geo, mP); w.position.set(x, 0, z); if (eixo === 'x') w.rotation.y = Math.PI / 2; g.add(w);
    cen.colisores.addCaixa(eixo === 'z' ? [x - comp / 2, 0, z - 0.08] : [x - 0.08, 0, z - comp / 2], eixo === 'z' ? [x + comp / 2, A, z + 0.08] : [x + 0.08, A, z + comp / 2], 'parede_' + k);
    // rodapé
    const rod = malha(caixa(comp, 0.1, 0.03), M.t(op.rodape || '#2c2840')); rod.position.set(x, 0.05, z); if (eixo === 'x') rod.rotation.y = Math.PI / 2; rod.translateZ(k === 'n' || k === 'o' ? 0.075 : -0.075); g.add(rod);
  }
  cen.add(g, op.nome || 'sala');
  return g;
}

// ---------- externa: chão, estrada, árvores, postes, casas, céu ----------
export function arvore(op = {}) {
  const g = new THREE.Group(); const r = sorteio(op.semente || 1); const h = op.h || 4 + r() * 2;
  const t = malha(cilindro(0.09, 0.14, h * 0.45, 8), M.t(op.tronco || '#2a1d24')); t.position.y = h * 0.22; g.add(t);
  const copa = M.t(op.cor || '#1f3a3a', { borda: 0.08, bordaCor: '#5f7cff' });
  for (let i = 0; i < 4; i++) { const s = malha(esfera(h * (0.2 + r() * 0.08), 10, 8), copa); s.position.set((r() - 0.5) * h * 0.25, h * (0.55 + i * 0.12), (r() - 0.5) * h * 0.25); g.add(s); }
  return mesmaId(g);
}
export function poste(cen, op = {}) {
  const g = new THREE.Group(); const h = op.h || 5;
  g.add(malha(cilindro(0.06, 0.08, h, 10), M.t('#2b2b36')).translateY(h / 2));
  const braco = malha(caixa(1.0, 0.06, 0.06), M.t('#2b2b36')); braco.position.set(0.45, h, 0); g.add(braco);
  const lum = malha(caixa(0.36, 0.1, 0.2, 0.03), M.t('#2b2b36')); lum.position.set(0.9, h - 0.04, 0); g.add(lum);
  g.position.set(...(op.pos || [0, 0, 0])); if (op.gira) g.rotation.y = op.gira * Math.PI / 180;
  cen.add(g);
  g.updateMatrixWorld(true);
  const p = new THREE.Vector3(0.9, h - 0.12, 0).applyMatrix4(g.matrixWorld);
  const pr = cen.luzes.pratica({ pos: [p.x, p.y, p.z], cor: op.cor || '#ffcf8a', forca: op.forca ?? 1, tam: 0.12, halo: 1.6, luz: false, nome: (op.nome || 'poste') + '_lamp', forma: 'caixa', esc: [2.6, 0.5, 1.4] });
  const s = cen.luzes.spot({ pos: [p.x, p.y, p.z], alvo: [p.x, 0, p.z], cor: op.cor || '#ffcf8a', forca: op.forcaSpot ?? 2.2, ang: 38, pen: 0.6, sombra: op.sombra ?? true, cone: op.cone ?? true, coneComp: h, conePorc: op.conePorc ?? 0.22, nome: op.nome || 'poste' });
  return { grupo: g, pratica: pr, spot: s };
}
