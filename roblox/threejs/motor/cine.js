// cine.js — modo CINEMA (meta.cinema: true): aproxima o Three.js de um render de Blender.
//   · luz que quica (AO + cor que rebate nas paredes, por amostra)  · chão molhado que reflete a cena  · névoa com volume e
//     clarão em volta de cada lâmpada  · sombra macia de verdade (a luz treme entre as amostras)  · céu refletido no material (PMREM)
// Tudo com ruído diferente por amostra: a média das amostras limpa. Use amostras ≥ 6.
//   cenário: cen.cine = { ao, gi, molhado, nevoa: {cor, dens, alt}, halo, ceu: {topo, hor, baixo, int}, penumbra }
//   malha molhada: malha(geo, mat, { id: ID_MOLHADO })
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export const ID_MOLHADO = 1650;
const NL = 10;
const PADRAO = { ao: 1, gi: 0.8, molhado: 1, nevoa: { cor: '#2a3566', dens: 0.012, alt: 5 }, halo: 1, ceu: { topo: '#0a1030', hor: '#39407a', baixo: '#14121f', int: 0.55 }, penumbra: 1 };

export class Cine {
  constructor(nucleo) {
    this.n = nucleo; this.envs = new Map(); this.desloc = [];
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tCor: { value: null }, tNorm: { value: null }, tProf: { value: null }, uNear: nucleo.U.uNear, uFar: nucleo.U.uFar, uTan: { value: new THREE.Vector2() },
        uInv: { value: new THREE.Matrix4() }, uSem: { value: 0 }, uAO: { value: 1 }, uGI: { value: 1 }, uMolh: { value: 1 }, uNevCor: { value: new THREE.Color() }, uNev: { value: new THREE.Vector2() },
        uCeuT: { value: new THREE.Color() }, uCeuH: { value: new THREE.Color() }, uLP: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, uNL: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float;
        uniform sampler2D tCor, tNorm, tProf; uniform float uNear, uFar, uSem, uAO, uGI, uMolh; uniform vec2 uTan, uNev; uniform mat4 uInv; uniform vec3 uNevCor, uCeuT, uCeuH;
        uniform vec3 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform int uNL; varying vec2 vUv;
        float vz(vec2 uv){ float d = texture2D(tProf, uv).x; return (uNear*uFar) / (uFar - (uFar-uNear)*d); }
        vec3 vp(vec2 uv, float z){ return vec3((uv*2.0-1.0)*uTan*z, -z); }
        vec2 proj(vec3 p){ return p.xy / (-p.z) / uTan * 0.5 + 0.5; }
        float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec3 cor = texture2D(tCor, vUv).rgb; float z = vz(vUv); vec4 n4 = texture2D(tNorm, vUv);
          vec3 P = vp(vUv, z), N = normalize(n4.xyz + 1e-5), V = normalize(P);
          bool ceu = z > 165.0 || dot(n4.xyz, n4.xyz) < 0.1;
          float se = h1(gl_FragCoord.xy + uSem * 37.7);
          vec3 W = (uInv * vec4(P, 1.0)).xyz, C = uInv[3].xyz;
          if (!ceu) {
            // luz que quica: raios curtos em volta da normal; o que bate escurece e devolve a própria cor
            float occ = 0.0; vec3 ind = vec3(0.0); const int NA = 12;
            float esc = clamp(z / 9.0, 0.55, 5.0);
            for (int i = 0; i < NA; i++) {
              float a = fract(se + float(i) * 0.61803) * 6.28318, b = fract(se * 7.13 + float(i) * 0.7548), c = b * 2.0 - 1.0, s = sqrt(1.0 - c*c);
              vec3 d = normalize(N + vec3(cos(a)*s, sin(a)*s, c) * 0.98);
              float r = (i < 6 ? 0.28 : 1.25) * esc * (0.12 + 0.88 * fract(se * 3.7 + float(i) * 0.5698));
              vec3 S = P + N * 0.012 * esc + d * r; if (S.z > -uNear) continue;
              vec2 q = proj(S); if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) continue;
              float zs = vz(q), df = -S.z - zs;
              if (df > 0.01 * esc && df < r * 1.6 + 0.12) { float w = 1.0; occ += w; ind += min(texture2D(tCor, q).rgb, vec3(1.6)) * w; }
            }
            occ /= float(NA); ind /= float(NA);
            float mx = max(cor.r, max(cor.g, cor.b)), l = dot(cor, vec3(0.2126,0.7152,0.0722));
            float k = uAO * (1.0 - smoothstep(0.75, 1.6, l));
            vec3 alb = cor / max(mx, 0.04);
            cor = cor * mix(1.0, pow(1.0 - occ, 1.55), k) + ind * alb * uGI * 0.55;
            // chão molhado: marcha o raio refletido na profundidade; poça = espelho, resto = brilho espalhado
            if (abs(n4.a - ${ID_MOLHADO}.0) < 0.6 && uMolh > 0.0) {
              float m = n2(W.xz * 0.42) * 0.62 + n2(W.xz * 1.35 + 7.0) * 0.3 + n2(W.xz * 5.0) * 0.08;
              float poca = smoothstep(0.545, 0.63, m), rug = mix(0.085, 0.006, poca);
              vec3 nr = normalize(N + (vec3(h1(gl_FragCoord.yx + uSem*11.0), h1(gl_FragCoord.xy*1.7 + uSem*5.0), h1(gl_FragCoord.yx*2.3 + uSem*3.0)) - 0.5) * rug);
              vec3 R = reflect(V, nr); float co = clamp(-dot(V, nr), 0.0, 1.0);
              vec3 rw = (uInv * vec4(R, 0.0)).xyz; vec3 ref = mix(uCeuH, uCeuT, pow(clamp(rw.y, 0.0, 1.0), 0.5));
              float t = 0.06 + 0.1 * se, ps = t;
              for (int i = 0; i < 30; i++) {
                vec3 S = P + R * t; if (S.z > -uNear) break; vec2 q = proj(S); if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) break;
                float zs = vz(q), df = -S.z - zs;
                if (df > 0.0 && df < (t - ps) * 1.6 + 0.12) { float bd = smoothstep(0.0, 0.06, min(min(q.x, 1.0-q.x), 1.0-q.y)); ref = mix(ref, min(texture2D(tCor, q).rgb, vec3(4.0)), bd); break; }
                ps = t; t *= 1.24; t += 0.03;
              }
              float F = mix(0.05, 1.0, pow(1.0 - co, 3.2));
              cor = cor * mix(0.82, 0.5, poca) + ref * F * mix(0.24, 0.85, poca) * uMolh;
            }
          }
          // névoa com volume: mais densa no chão
          float L = ceu ? 160.0 : length(P); vec3 dw = ceu ? normalize((uInv * vec4(V, 0.0)).xyz) : (W - C) / max(L, 1e-3);
          float y0 = max(C.y, 0.0), kk = dw.y / uNev.y, od = uNev.x * exp(-y0 / uNev.y) * (abs(kk * L) > 1e-3 ? (1.0 - exp(-kk * L)) / kk : L);
          float fa = 1.0 - exp(-max(od, 0.0)); if (ceu) fa *= 0.75;
          cor = mix(cor, uNevCor, clamp(fa, 0.0, 0.96));
          // clarão no ar em volta das lâmpadas (integral fechada da luz pontual ao longo do raio)
          for (int i = 0; i < ${NL}; i++) { if (i >= uNL) break; float t0 = dot(uLP[i], V), d = sqrt(max(dot(uLP[i], uLP[i]) - t0*t0, 0.02)); cor += uLC[i] * (atan((L - t0) / d) + atan(t0 / d)) / d; }
          float lm = max(cor.r, max(cor.g, cor.b)); if (lm > 1.2) cor *= (1.2 + 1.0 * (1.0 - exp(-(lm - 1.2)))) / lm; // luz forte não estoura o bloom
          gl_FragColor = vec4(max(cor, vec3(0.0)), 1.0);
        }`, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.mat);
  }
  _env(ce) {
    const k = JSON.stringify(ce); if (this.envs.has(k)) return this.envs.get(k);
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(ce.topo) }, b: { value: new THREE.Color(ce.hor) }, c: { value: new THREE.Color(ce.baixo) } },
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 a,b,c; varying vec3 v; void main(){ gl_FragColor = vec4(v.y > 0.0 ? mix(b, a, pow(v.y, 0.5)) : mix(b, c, pow(-v.y, 0.35)), 1.0); }' })));
    for (const [x, y, z, w, cor, f] of ce.luzes || [[-9, 9, -8, 3, '#cfdcff', 9], [10, 3, 6, 2.2, '#ffc47a', 7], [-8, 2.5, 9, 1.6, '#ffb45e', 6]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, w, w), new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(f) })); m.position.set(x, y, z); s.add(m); }
    const g = new THREE.PMREMGenerator(this.n.renderer), rt = g.fromScene(s, 0.03); g.dispose(); this.envs.set(k, rt.texture); return rt.texture;
  }
  cena(cena, cen, pl, cam) {
    const c = { ...PADRAO, ...(cen.cine || {}), ...(pl.cine || {}) }, u = this.mat.uniforms, ce = { ...PADRAO.ceu, ...c.ceu }; this.c = c;
    const e = this._env(ce); if (cena.environment !== e) cena.environment = e; cena.environmentIntensity = ce.int;
    u.uAO.value = c.ao; u.uGI.value = c.gi; u.uMolh.value = c.molhado; u.uNevCor.value.set(c.nevoa.cor); u.uNev.value.set(c.nevoa.dens, c.nevoa.alt); u.uCeuT.value.set(ce.topo); u.uCeuH.value.set(ce.hor);
    cam.updateMatrixWorld(true); const inv = cam.matrixWorld.clone().invert(), L = [], p = new THREE.Vector3();
    for (const o of cen.luzes.lista.values()) if (o.tipo === 'pratica' && o.haloBase > 0) { o.grupo.getWorldPosition(p); const f = o.halo.material.uniforms.uForca.value; if (f < 0.01) continue; L.push({ p: p.clone(), d: p.distanceTo(cam.position), cor: o.mat.color, k: Math.min(1, (o.haloBase / 0.75) ** 2) * Math.min(1, (p.distanceTo(cam.position) / 7) ** 1.5) }); }
    L.sort((a, b) => a.d - b.d); u.uNL.value = Math.min(NL, L.length);
    L.slice(0, NL).forEach((l, i) => { u.uLP.value[i].copy(l.p).applyMatrix4(inv); u.uLC.value[i].set(l.cor.r, l.cor.g, l.cor.b).multiplyScalar(0.0085 * c.halo * l.k); });
    this.luzesSombra = [...cen.luzes.lista.values()].filter((o) => o.luz && o.luz.castShadow && o.luz.visible).map((o) => o.luz);
  }
  sombraMacia(cena, k, N) { // a luz tem tamanho: cada amostra sai de um ponto dela
    this.desloc = []; if (N < 2) return; const a = k * 2.39996, r = Math.sqrt((k + 0.5) / N);
    for (const l of this.luzesSombra || []) { const s = (l.isDirectionalLight ? 0.75 : 0.16) * this.c.penumbra * r, d = new THREE.Vector3(Math.cos(a) * s, 0.3 * Math.sin(a * 1.7) * s, Math.sin(a) * s); l.position.add(d); l.updateMatrixWorld(); this.desloc.push([l, d]); }
  }
  desfazSombra() { for (const [l, d] of this.desloc) l.position.sub(d); this.desloc = []; }
  compor(cam, alvos, k) {
    const u = this.mat.uniforms, r = this.n.renderer, t = Math.tan(cam.fov * Math.PI / 360);
    u.tCor.value = alvos.cor.texture; u.tNorm.value = alvos.norm.texture; u.tProf.value = alvos.cor.depthTexture; u.uTan.value.set(t * cam.aspect, t); u.uInv.value.copy(cam.matrixWorld); u.uSem.value = k + 1;
    r.setRenderTarget(alvos.traco); this.quad.render(r);
  }
}
