// geo.js — peças de geometria e o registro de malhas (id de contorno, sombra, colisor).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

let _id = 1;
export const novaId = () => (_id = (_id % 1500) + 1);

// camadas: 0 = opaco com contorno, 1 = efeitos (sem contorno, transparente), 2 = opaco/decalque sem contorno
export const CAMADA = { OPACO: 0, FX: 1, SEM_TRACO: 2 };

export function malha(geo, mat, op = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = op.sombra !== false;
  m.receiveShadow = op.recebe !== false;
  m.userData.idLinha = op.id || novaId();
  if (op.personagem) m.userData.personagem = true;
  if (op.semTraco) m.layers.set(CAMADA.SEM_TRACO);
  if (op.nome) m.name = op.nome;
  return m;
}
// grupo cujas malhas filhas herdam o mesmo id de contorno (ex.: um objeto composto lido como peça única)
export function mesmaId(obj, id = novaId()) { obj.traverse((o) => { if (o.isMesh) o.userData.idLinha = id; }); return obj; }

const _cache = new Map();
const chave = (...a) => a.map((x) => (typeof x === 'number' ? x.toFixed(4) : String(x))).join('|');
function memo(k, f) { if (!_cache.has(k)) _cache.set(k, f()); return _cache.get(k); }

export const caixa = (w, h, d, r = 0, seg = 3) =>
  memo(chave('cx', w, h, d, r, seg), () => (r > 0 ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) / 2 - 1e-4)) : new THREE.BoxGeometry(w, h, d)));
export const esfera = (r, ws = 32, hs = 20) => memo(chave('es', r, ws, hs), () => new THREE.SphereGeometry(r, ws, hs));
export const capsula = (r, comp, cs = 6, rs = 16) => memo(chave('ca', r, comp, cs, rs), () => new THREE.CapsuleGeometry(r, Math.max(0.0001, comp), cs, rs));
export const cilindro = (rt, rb, h, rs = 20, aberto = false) => memo(chave('ci', rt, rb, h, rs, aberto), () => new THREE.CylinderGeometry(rt, rb, h, rs, 1, aberto));
export const toro = (r, t, rs = 12, ts = 32, arco = Math.PI * 2) => memo(chave('to', r, t, rs, ts, arco), () => new THREE.TorusGeometry(r, t, rs, ts, arco));
export const plano = (w, h) => memo(chave('pl', w, h), () => new THREE.PlaneGeometry(w, h));
export const cone = (r, h, rs = 20, aberto = false) => memo(chave('co', r, h, rs, aberto), () => new THREE.ConeGeometry(r, h, rs, 1, aberto));

// perfil de torno: pts = [[raio, y], ...] de baixo pra cima
export function torno(pts, seg = 28, esc = [1, 1, 1]) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)), seg);
  g.scale(esc[0], esc[1], esc[2]);
  g.computeVertexNormals();
  return g;
}

// tubo por pontos (barras, alças, fios)
export function tubo(pts, r = 0.015, seg = 32, rs = 8, fechado = false) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), fechado, 'catmullrom', 0.2);
  return new THREE.TubeGeometry(c, seg, r, rs, fechado);
}

// extrusão de forma 2D (perfil em XY, profundidade em Z) com chanfro suave
export function extrusao(pts, prof, chanfro = 0.004) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: prof, bevelEnabled: chanfro > 0, bevelThickness: chanfro, bevelSize: chanfro, bevelSegments: 2, curveSegments: 12 });
  g.translate(0, 0, -prof / 2);
  g.computeVertexNormals();
  return g;
}

export function fundir(geos) {
  const ok = geos.map((g) => { const c = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k); if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2)); return c; });
  return mergeGeometries(ok, false);
}
export function suavizar(g) { const m = mergeVertices(g.deleteAttribute ? g : g, 1e-4); m.computeVertexNormals(); return m; }

// posiciona/rotaciona/escala uma geometria clonada (para fundir)
export function colocar(geo, pos = [0, 0, 0], rot = [0, 0, 0], esc = [1, 1, 1]) {
  const g = geo.clone();
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])), new THREE.Vector3(...esc));
  g.applyMatrix4(m);
  return g;
}

// colisores (caixas no mundo) para câmera e checagem
export class Colisores {
  constructor() { this.caixas = []; }
  add(obj, folga = 0.02) {
    obj.updateWorldMatrix(true, true);
    const b = new THREE.Box3().setFromObject(obj);
    b.expandByScalar(folga);
    b.userData = { nome: obj.name || '' };
    this.caixas.push(b);
    return b;
  }
  // obj = objeto do cenário dono da caixa; removivel = pode sumir do plano para limpar o rosto (banco, adereço, móvel)
  addCaixa(min, max, nome = '', op = {}) { const b = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)); b.userData = { nome, obj: op.obj || null, removivel: !!op.removivel }; this.caixas.push(b); return b; }
  _ativa(c) { const o = c.userData.obj; if (!o) return true; let x = o; while (x) { if (!x.visible) return false; x = x.parent; } return true; }
  dentro(p) { return this.caixas.find((b) => this._ativa(b) && b.containsPoint(p)) || null; }
  // todos os colisores entre a e b (segmento), do mais perto ao mais longe
  bloqueios(a, b, ignorarPerto = 0.05) {
    const dir = new THREE.Vector3().subVectors(b, a); const L = dir.length(); dir.normalize();
    const r = new THREE.Ray(a, dir); const hit = new THREE.Vector3(); const out = [];
    for (const c of this.caixas) {
      if (!this._ativa(c) || c.containsPoint(b)) continue; // alvo dentro do colisor (ex.: sentado no banco) não conta
      if (c.containsPoint(a)) { out.push({ d: 0, nome: c.userData.nome, caixa: c }); continue; }
      if (r.intersectBox(c, hit)) { const d = hit.distanceTo(a); if (d > ignorarPerto && d < L - 0.04) out.push({ d, nome: c.userData.nome, caixa: c }); }
    }
    return out.sort((x, y) => x.d - y.d);
  }
  bloqueio(a, b, ignorarPerto = 0.05) { return this.bloqueios(a, b, ignorarPerto)[0] || null; }
}
