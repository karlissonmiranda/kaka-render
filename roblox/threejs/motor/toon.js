// toon.js — materiais toon (rampa de luz suave + borda de luz), básicos/emissivos e texturas procedurais em canvas.
import * as THREE from 'three';
import { sorteio } from './util.js';

// rampa: sombra (0) → terminador suave → luz (0.82) → faixa de brilho (1)
function rampa(pontos) {
  const N = 256, d = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const x = i / (N - 1);
    let v = 0;
    for (let k = 0; k < pontos.length - 1; k++) {
      const [x0, v0] = pontos[k], [x1, v1] = pontos[k + 1];
      if (x >= x0 && x <= x1) { const t = (x - x0) / Math.max(1e-6, x1 - x0); v = v0 + (v1 - v0) * t * t * (3 - 2 * t); }
    }
    if (x > pontos[pontos.length - 1][0]) v = pontos[pontos.length - 1][1];
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(v * 255); d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
export const RAMPAS = {
  padrao: rampa([[0, 0], [0.47, 0.0], [0.555, 0.78], [0.86, 0.86], [0.93, 1.0], [1, 1]]),
  pele: rampa([[0, 0], [0.44, 0.05], [0.56, 0.8], [0.88, 0.88], [0.95, 1.0], [1, 1]]),
  dura: rampa([[0, 0], [0.49, 0.0], [0.51, 0.85], [1, 0.9]]),
  macia: rampa([[0, 0], [0.35, 0.05], [0.65, 0.75], [1, 1]]),
};

// modo CINEMA (meta.cinema: true): material físico (PBR) no lugar do toon; o resto (AO, reflexo molhado, névoa) mora no cine.js
export const CINE = { ativo: false };
export function matLuz(p, rug = 0.62, metal = 0) { // toon no modo normal, físico no cinema
  if (!CINE.ativo) return new THREE.MeshToonMaterial(p);
  const { gradientMap, ...q } = p; return new THREE.MeshStandardMaterial({ ...q, roughness: rug, metalness: metal });
}
const _mats = new Map();
// toon({cor, mapa, rampa, borda, bordaCor, emissivo, emissivoForca, lados, transp, opac, semSombra})
export function toon(op = {}) {
  const k = op.mapa || op.unico ? null : JSON.stringify(op);
  if (k && _mats.has(k)) return _mats.get(k);
  const m = matLuz({
    color: new THREE.Color(op.cor || '#888888'),
    gradientMap: RAMPAS[op.rampa || 'padrao'],
    map: op.mapa || null,
    emissive: new THREE.Color(op.emissivo || '#000000'),
    emissiveIntensity: op.emissivoForca ?? 1,
    side: op.lados ? THREE.DoubleSide : THREE.FrontSide,
    transparent: !!op.transp, opacity: op.opac ?? 1,
    alphaTest: op.alphaTest || 0,
  }, op.rug, op.metal);
  if (CINE.ativo && op.relevo) { m.bumpMap = op.relevo === true ? op.mapa : op.relevo; m.bumpScale = op.relevoK ?? 1; }
  if (op.mapa) m.map.colorSpace = THREE.SRGBColorSpace;
  const borda = (op.borda ?? 0.0) * (CINE.ativo ? 0.3 : 1), bordaCor = new THREE.Color(op.bordaCor || '#9fb4ff'), bordaPot = op.bordaPot ?? 3.0;
  m.userData.borda = { value: borda }; m.userData.bordaCor = { value: bordaCor };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBorda = m.userData.borda; sh.uniforms.uBordaCor = m.userData.bordaCor; sh.uniforms.uBordaPot = { value: bordaPot };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBorda; uniform vec3 uBordaCor; uniform float uBordaPot;')
      .replace('#include <opaque_fragment>', `
        { vec3 vdir = normalize( vViewPosition );
          float fres = pow( 1.0 - clamp( dot( normal, vdir ), 0.0, 1.0 ), uBordaPot );
          outgoingLight += uBordaCor * fres * uBorda; }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (CINE.ativo ? 'pbr' : 'toon') + 'Borda' + bordaPot;
  if (k) _mats.set(k, m);
  return m;
}
// material sem luz (telas, emissivos puros, céu)
export function basico(op = {}) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(op.cor || '#ffffff'), map: op.mapa || null, transparent: !!op.transp, opacity: op.opac ?? 1, side: op.lados ? THREE.DoubleSide : THREE.FrontSide, toneMapped: false, depthWrite: op.depthWrite ?? true });
  if (op.mapa) m.map.colorSpace = THREE.SRGBColorSpace;
  if (op.forca) m.color.multiplyScalar(op.forca);
  return m;
}
// vidro escuro (janelas à noite): reflexo falso + leve transparência
export function vidro(op = {}) {
  return matLuz({ color: new THREE.Color(op.cor || '#1b2238'), gradientMap: RAMPAS.macia, transparent: true, opacity: op.opac ?? 0.55, side: THREE.DoubleSide, depthWrite: false }, 0.12);
}

// ---------- texturas procedurais ----------
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function texDe(c, rep = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function hex(c) { return '#' + new THREE.Color(c).getHexString(); }
function escurece(c, k) { const x = new THREE.Color(c); x.multiplyScalar(k); return '#' + x.getHexString(); }

// ruído suave (paredes, plástico, tecido) — variação baixa para não sujar o toon
export function texRuido(corBase, op = {}) {
  const S = op.tam || 256, c = canvas(S, S), g = c.getContext('2d'), r = sorteio(op.semente || 7);
  g.fillStyle = hex(corBase); g.fillRect(0, 0, S, S);
  const n = op.manchas ?? 220;
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, rr = (op.grao || 6) + r() * (op.grao || 6) * 3;
    g.fillStyle = escurece(corBase, 1 + (r() - 0.5) * (op.var ?? 0.12)); g.globalAlpha = 0.35;
    g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  if (op.riscos) { g.strokeStyle = escurece(corBase, 0.8); g.lineWidth = 1; g.globalAlpha = 0.25; for (let i = 0; i < op.riscos; i++) { const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 8); g.stroke(); } g.globalAlpha = 1; }
  return texDe(c, op.rep || [1, 1]);
}
// listras (camiseta listrada, faixa de aviso)
export function texListras(c1, c2, n = 8, op = {}) {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = hex(c1); g.fillRect(0, 0, S, S); g.fillStyle = hex(c2);
  const h = S / n;
  for (let i = 0; i < n; i += 2) {
    if (op.diagonal) { g.save(); g.translate(S / 2, S / 2); g.rotate(-Math.PI / 4); g.fillRect(-S, -S + i * h * 1.5, S * 2, h * 0.75); g.restore(); }
    else g.fillRect(0, i * h, S, h);
  }
  return texDe(c, op.rep || [1, 1]);
}
// piso: 'borracha' (ônibus), 'tabua', 'ladrilho', 'asfalto', 'carpete'
export function texPiso(tipo, corBase, op = {}) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = sorteio(op.semente || 11);
  g.fillStyle = hex(corBase); g.fillRect(0, 0, S, S);
  if (tipo === 'borracha') {
    g.strokeStyle = escurece(corBase, 0.62); g.lineWidth = 6;
    for (let x = 8; x < S; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
    g.strokeStyle = escurece(corBase, 1.25); g.lineWidth = 2;
    for (let x = 14; x < S; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
  } else if (tipo === 'tabua') {
    const h = S / 6;
    for (let i = 0; i < 6; i++) {
      g.fillStyle = escurece(corBase, 0.9 + r() * 0.2); g.fillRect(0, i * h, S, h - 3);
      g.strokeStyle = escurece(corBase, 0.75); g.lineWidth = 1.5; g.globalAlpha = 0.5;
      for (let k = 0; k < 5; k++) { const y = i * h + r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S * 0.3, y + (r() - 0.5) * 10, S * 0.6, y + (r() - 0.5) * 10, S, y); g.stroke(); }
      g.globalAlpha = 1; const x = r() * S; g.fillStyle = escurece(corBase, 0.6); g.fillRect(x, i * h, 3, h - 3);
    }
  } else if (tipo === 'ladrilho') {
    const n = op.n || 4, s = S / n; g.strokeStyle = escurece(corBase, 0.7); g.lineWidth = 4;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = escurece(corBase, 0.94 + r() * 0.1); g.fillRect(i * s, j * s, s, s); g.strokeRect(i * s, j * s, s, s); }
  } else if (tipo === 'asfalto') {
    for (let i = 0; i < 3000; i++) { g.fillStyle = escurece(corBase, 0.7 + r() * 0.6); g.globalAlpha = 0.5; g.fillRect(r() * S, r() * S, 2, 2); }
    g.globalAlpha = 1;
    g.strokeStyle = escurece(corBase, 0.6); g.lineWidth = 2; g.globalAlpha = 0.4;
    for (let i = 0; i < 6; i++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 1;
  } else if (tipo === 'carpete') {
    for (let i = 0; i < 6000; i++) { g.fillStyle = escurece(corBase, 0.85 + r() * 0.3); g.globalAlpha = 0.4; g.fillRect(r() * S, r() * S, 1.5, 1.5); }
    g.globalAlpha = 1;
  }
  return texDe(c, op.rep || [1, 1]);
}

// texto que SEMPRE cabe: mede e reduz a fonte até caber na largura útil (nada de "MERGENCY EXI")
export function textoQueCabe(g, texto, larg, alt, op = {}) {
  let tam = op.tam || alt * 0.7;
  const fonte = (s) => `${op.peso || 800} ${s}px ${op.familia || 'Montserrat'}`;
  g.font = fonte(tam);
  let w = g.measureText(texto).width + (op.espaco || 0) * texto.length;
  const util = larg * (1 - 2 * (op.margem ?? 0.08));
  if (w > util) { tam *= util / w; g.font = fonte(tam); w = g.measureText(texto).width; }
  return { tam, w, escala: tam / (op.tam || alt * 0.7) };
}
// placa com texto (fundo, borda, texto encaixado). Retorna textura + relatório de encaixe
export const RELATORIO_TEXTOS = [];
export function texPlaca(texto, op = {}) {
  const W = op.w || 1024, H = op.h || 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = op.fundo || '#e9e6dc'; g.fillRect(0, 0, W, H);
  if (op.borda !== false) { g.strokeStyle = op.corBorda || '#1d1a24'; g.lineWidth = H * 0.06; g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth); }
  const linhas = String(texto).split('\n');
  const altLinha = (H * (op.ocupa || 0.62)) / linhas.length;
  let menor = 1;
  linhas.forEach((ln, i) => {
    const r = textoQueCabe(g, ln, W, altLinha, { peso: op.peso || 800, familia: op.familia || 'Montserrat', margem: op.margem ?? 0.07 });
    menor = Math.min(menor, r.escala);
    g.fillStyle = op.cor || '#1d1a24'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ln, W / 2, H / 2 + (i - (linhas.length - 1) / 2) * altLinha * 1.12);
  });
  RELATORIO_TEXTOS.push({ texto, escala: +menor.toFixed(2), alerta: menor < 0.55 ? 'texto pequeno demais para a placa: aumente a placa ou encurte' : null });
  return texDe(c, [1, 1]);
}

// tela dinâmica (celular, relógio, TV): desenhar(g, W, H, t) a cada quadro
export class TelaViva {
  constructor(w, h, desenhar) { this.c = canvas(w, h); this.g = this.c.getContext('2d'); this.desenhar = desenhar; this.tex = texDe(this.c); this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping; this._ult = null; }
  // desenhar devolve uma chave (string) quando o conteúdo não mudou desde o último quadro; sem chave, sobe sempre
  atualizar(t, estado = {}) { const k = this.desenhar(this.g, this.c.width, this.c.height, t, estado); if (k === undefined || k !== this._ult) { this.tex.needsUpdate = true; this._ult = k; } }
}
