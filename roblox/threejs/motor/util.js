// util.js — matemática determinística (nada de Math.random nem relógio): sorteio por semente, ruído, easings.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, x) => (b === a ? 0 : clamp((x - a) / (b - a)));
export const smooth = (t) => t * t * (3 - 2 * t);
export const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export const RAD = Math.PI / 180;

export const ease = {
  lin: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  suave: smoother,
  expo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  volta: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }, // passa um pouco e volta
  mola: (t) => (t >= 1 ? 1 : 1 - Math.exp(-7 * t) * Math.cos(10 * t)),
};
export const easeDe = (nome) => (typeof nome === 'function' ? nome : ease[nome] || ease.io);

// sorteio determinístico
export function hash(n) {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function sorteio(semente) {
  let a = (typeof semente === 'string' ? hashStr(semente) : semente) >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ruído de valor 1D suave (câmera na mão, tremores, piscar de luz)
export function ruido1(x, semente = 0) {
  const i = Math.floor(x), f = x - i;
  const a = hash(i * 7919 + semente * 104729) * 2 - 1, b = hash((i + 1) * 7919 + semente * 104729) * 2 - 1;
  return lerp(a, b, smoother(f));
}
// fbm 1D (soma de oitavas)
export function fbm1(x, semente = 0, oit = 3) {
  let s = 0, amp = 0.5, fr = 1, tot = 0;
  for (let o = 0; o < oit; o++) { s += amp * ruido1(x * fr, semente + o * 31); tot += amp; amp *= 0.5; fr *= 2.03; }
  return s / tot;
}

// curva de chaves [{t, v}] com easing entre chaves (v número ou array).
// Modo 'spline' (meta.curva: 'spline' liga como padrão do episódio): cúbica monótona passando por TODAS as chaves — a velocidade
// atravessa cada chave sem frear (o "anda, para, anda" vem do ease-in-out em toda chave); só para onde o valor
// inverte o sentido. Chave com `e` explícito ('io', 'out', 'in', 'lin'...) continua mandando no trecho dela.
let CURVA_PADRAO = 'io';
export function definirCurvaPadrao(e) { CURVA_PADRAO = e || 'io'; }
export function curvaPadrao() { return CURVA_PADRAO; }
export function curva(chaves, t, e) {
  if (!chaves || !chaves.length) return undefined;
  if (t <= chaves[0].t) return chaves[0].v;
  const ult = chaves[chaves.length - 1];
  if (t >= ult.t) return ult.v;
  const padrao = e || CURVA_PADRAO;
  for (let i = 0; i < chaves.length - 1; i++) {
    const a = chaves[i], b = chaves[i + 1];
    if (t >= a.t && t <= b.t) {
      const modo = b.e || padrao;
      if (modo === 'spline') return splineSeg(chaves, i, t);
      const k = easeDe(modo)(inv(a.t, b.t, t));
      if (Array.isArray(a.v)) return a.v.map((x, j) => lerp(x, b.v[j], k));
      return lerp(a.v, b.v, k);
    }
  }
  return ult.v;
}
// tangente monótona (Fritsch–Butland) na chave i, componente j: sem passar do ponto, zero onde o valor inverte o sentido
function tanMono(ch, i, j) {
  const n = ch.length, val = (k) => (Array.isArray(ch[k].v) ? ch[k].v[j] : ch[k].v);
  const sec = (k) => (val(k + 1) - val(k)) / Math.max(1e-6, ch[k + 1].t - ch[k].t);
  if (i === 0) return sec(0);           // começa já andando (continua o movimento que vinha de antes do corte)
  if (i === n - 1) return sec(n - 2);
  const d0 = sec(i - 1), d1 = sec(i);
  if (d0 * d1 <= 0) return 0;
  const h0 = ch[i].t - ch[i - 1].t, h1 = ch[i + 1].t - ch[i].t, w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
  return (w1 + w2) / (w1 / d0 + w2 / d1);
}
function splineSeg(ch, i, t) {
  const a = ch[i], b = ch[i + 1], h = Math.max(1e-6, b.t - a.t), u = (t - a.t) / h, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const f = (j) => { const va = Array.isArray(a.v) ? a.v[j] : a.v, vb = Array.isArray(b.v) ? b.v[j] : b.v; return h00 * va + h10 * h * tanMono(ch, i, j) + h01 * vb + h11 * h * tanMono(ch, i + 1, j); };
  return Array.isArray(a.v) ? a.v.map((_, j) => f(j)) : f(0);
}
// Catmull-Rom por pontos no tempo (Vector3): trilhas e alvos que passam por vários pontos sem parar em cada um.
// ks = [{t, p: Vector3}] · zeraPontas: a primeira/última tangente = 0 (sai do repouso / pousa no fim)
export function catmull(ks, t, zeraPontas = false) {
  const n = ks.length;
  if (n === 1 || t <= ks[0].t) return ks[0].p.clone();
  if (t >= ks[n - 1].t) return ks[n - 1].p.clone();
  let i = 0; while (i < n - 2 && t > ks[i + 1].t) i++;
  const a = ks[i], b = ks[i + 1], h = Math.max(1e-6, b.t - a.t), u = (t - a.t) / h, u2 = u * u, u3 = u2 * u;
  // chave repetida = SEGURA (tangente zero dos dois lados do trecho parado). Sem isso a Catmull-Rom faz barriga entre duas posições
  // iguais puxada pelos vizinhos — um ator "parado" escorregava metros, puxado pela próxima chave lá longe.
  const igual = (a, b) => a.p.distanceToSquared(b.p) < 1e-8;
  const tg = (j) => { if (zeraPontas && (j === 0 || j === n - 1)) return new THREE.Vector3(); if ((j > 0 && igual(ks[j], ks[j - 1])) || (j < n - 1 && igual(ks[j], ks[j + 1]))) return new THREE.Vector3(); const p = Math.max(0, j - 1), q = Math.min(n - 1, j + 1); return ks[q].p.clone().sub(ks[p].p).divideScalar(Math.max(1e-6, ks[q].t - ks[p].t)); };
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  return a.p.clone().multiplyScalar(h00).addScaledVector(tg(i), h10 * h).addScaledVector(b.p, h01).addScaledVector(tg(i + 1), h11 * h);
}

export const v3 = (a) => (a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]));
export const cor = (c) => (c instanceof THREE.Color ? c.clone() : new THREE.Color(c));

// normaliza palavra para comparar âncoras: minúscula, sem acento, sem pontuação
export function normal(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}

// pulso: 0→1→0 em torno de t0 (ataque a, queda d)
export function pulso(t, t0, a = 0.05, d = 0.4) {
  if (t < t0 - a || t > t0 + d) return 0;
  return t < t0 ? smooth(inv(t0 - a, t0, t)) : 1 - smooth(inv(t0, t0 + d, t));
}

// cintilação de lâmpada determinística: 1 = acesa; força 0..1
export function cintila(t, semente = 0, forca = 1, ritmo = 9) {
  const n = ruido1(t * ritmo, semente) * 0.5 + 0.5;
  const queda = n < 0.18 * forca ? 0.08 : 1;
  return lerp(1, queda * (0.85 + 0.15 * ruido1(t * 37, semente + 5)), forca);
}

// arco entre dois alvos de olhar vistos de 'origem': gira a direção de b para a (eixo = b × a) e interpola a distância
export function arcoOlhar(pb, pa, k, origem) {
  if (!origem) return pb.clone().lerp(pa, k);
  const db = pb.clone().sub(origem), da = pa.clone().sub(origem);
  const lb = db.length(), la = da.length(); if (lb < 1e-4 || la < 1e-4) return pb.clone().lerp(pa, k);
  db.divideScalar(lb); da.divideScalar(la);
  const ang = Math.acos(clamp(db.dot(da), -1, 1)); const eixo = new THREE.Vector3().crossVectors(db, da);
  if (ang < 1e-3 || eixo.lengthSq() < 1e-8) return pb.clone().lerp(pa, k);
  eixo.normalize();
  return origem.clone().add(db.applyAxisAngle(eixo, ang * k).multiplyScalar(lerp(lb, la, k)));
}
