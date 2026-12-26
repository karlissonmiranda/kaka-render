// efeitos.js — partículas e volumes (camada de efeitos, teste de profundidade suave):
// poeira que só acende dentro dos fachos de luz, respiro de frio (fantasma por perto), chuva, névoa em cartões.
import * as THREE from 'three';
import { CAMADA } from './geo.js';
import { sorteio, clamp } from './util.js';

const SOFT = `
  uniform sampler2D tProf; uniform float uNear, uFar; uniform vec2 uRes;
  float cenaZ(){ float d = texture2D(tProf, gl_FragCoord.xy / uRes).x; return (uNear*uFar) / (uFar - (uFar-uNear)*d); }`;

export class Poeira {
  // op: { centro:[x,y,z], tam:[x,y,z], n, base (brilho mínimo), tamPx }
  constructor(U, op = {}) {
    const n = op.n || 900, r = sorteio(op.semente || 21);
    const tam = op.tam || [3, 2.5, 8];
    const base = new Float32Array(n * 3), sem = new Float32Array(n);
    for (let i = 0; i < n; i++) { base[i * 3] = (r() - 0.5) * tam[0]; base[i * 3 + 1] = (r() - 0.5) * tam[1]; base[i * 3 + 2] = (r() - 0.5) * tam[2]; sem[i] = r(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('aSem', new THREE.BufferAttribute(sem, 1));
    this.cones = { uN: { value: 0 }, uApice: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uEixo: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, -1, 0)) }, uCos: { value: [0.9, 0.9, 0.9, 0.9] }, uComp: { value: [5, 5, 5, 5] }, uCorC: { value: [0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0)) } };
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, ...this.cones, uTam: { value: new THREE.Vector3(...tam) }, uBase: { value: op.base ?? 0.05 }, uTamPx: { value: op.tamPx || 34 }, uCorBase: { value: new THREE.Color(op.cor || '#c8d2ff') } },
      vertexShader: `attribute float aSem; uniform float uTempo; uniform vec3 uTam; uniform int uN; uniform vec3 uApice[4]; uniform vec3 uEixo[4]; uniform float uCos[4]; uniform float uComp[4]; uniform vec3 uCorC[4];
        uniform float uBase, uTamPx; uniform vec3 uCorBase; varying vec3 vCor; varying float vZ;
        void main(){
          vec3 p = position;
          p += vec3(sin(uTempo*0.21 + aSem*40.0)*0.12, sin(uTempo*0.13 + aSem*17.0)*0.08 - uTempo*0.015*(0.3+aSem), cos(uTempo*0.17 + aSem*29.0)*0.12);
          p = mod(p + uTam*0.5, uTam) - uTam*0.5;
          vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
          vec3 luz = uCorBase * uBase;
          for (int i = 0; i < 4; i++) { if (i >= uN) break;
            vec3 d = w - uApice[i]; float L = max(length(d), 1e-3); float c = dot(d / L, uEixo[i]);
            float dentro = smoothstep(uCos[i], mix(uCos[i], 1.0, 0.35), c) * (1.0 - smoothstep(uComp[i]*0.55, uComp[i], L));
            luz += uCorC[i] * dentro;
          }
          vCor = luz * (0.6 + 0.8 * fract(aSem * 7.3));
          vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z;
          gl_PointSize = clamp(uTamPx * (0.5 + aSem) / max(vZ, 0.05), 1.0, 40.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `precision highp float; ${SOFT} varying vec3 vCor; varying float vZ;
        void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.0);
          if (cenaZ() < vZ - 0.02) discard;
          gl_FragColor = vec4(vCor * a, 1.0); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.obj = new THREE.Points(g, m); this.obj.layers.set(CAMADA.FX); this.obj.frustumCulled = false; this.obj.renderOrder = 20;
    this.obj.position.set(...(op.centro || [0, 1.3, 0]));
  }
  // luzes: lista de objetos 'spot' do Luzes
  atualizar(luzesSpot) {
    const c = this.cones; let k = 0;
    for (const o of luzesSpot) {
      if (k >= 4) break; const l = o.luz; if (!o.poeira || !l.visible || l.intensity < 0.5) continue;
      c.uApice.value[k].copy(l.position); c.uEixo.value[k].copy(l.target.position).sub(l.position).normalize();
      c.uCos.value[k] = Math.cos(l.angle); c.uComp.value[k] = o.coneComp || 6;
      c.uCorC.value[k].copy(l.color).multiplyScalar(Math.min(2.0, l.intensity / 60) * 0.9);
      k++;
    }
    c.uN.value = k;
  }
}

// respiro de frio: nuvenzinhas que saem da boca e somem
export class Respiro {
  constructor(U, max = 40) {
    this.max = max; this.pufs = [];
    const g = new THREE.PlaneGeometry(1, 1);
    // um material por nuvem, mas com os uniforms compartilhados (tProf, uNear...) por referência — nada de clone()
    const fazMat = () => new THREE.ShaderMaterial({
      uniforms: { ...U, uA: { value: 0 }, uSem: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying float vZ; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); float s = length(modelMatrix[0].xyz); mv.xy += position.xy * s; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `precision highp float; ${SOFT} uniform float uA, uSem; varying vec2 vUv; varying float vZ;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec2 q = vUv - 0.5; float r = length(q) * 2.0; float nn = n(vUv * 4.0 + uSem) * 0.6 + n(vUv * 9.0 - uSem) * 0.4;
          float a = smoothstep(1.0, 0.2, r + (nn - 0.5) * 0.6) * uA; a *= smoothstep(-0.05, 0.15, cenaZ() - vZ);
          gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * a, a); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.NormalBlending,
    });
    this.grupo = new THREE.Group(); this.grupo.name = 'respiro';
    for (let i = 0; i < max; i++) { const m = new THREE.Mesh(g, fazMat()); m.layers.set(CAMADA.FX); m.visible = false; m.frustumCulled = false; m.renderOrder = 25; this.grupo.add(m); }
  }
  // emissoes: [{t0, pos(V3), dir(V3)}], t
  atualizar(emissoes, t) {
    let k = 0;
    for (const e of emissoes) {
      const tau = t - e.t0; const dur = e.dur || 1.5; if (tau < 0 || tau > dur) continue;
      for (let j = 0; j < 4 && k < this.max; j++, k++) {
        const m = this.grupo.children[k]; m.visible = true;
        const off = (j - 1.5) * 0.06;
        m.position.copy(e.pos).addScaledVector(e.dir, 0.05 + tau * (0.22 + j * 0.04)).add(new THREE.Vector3(off * 0.3, tau * 0.07 + j * 0.01, 0));
        m.scale.setScalar(0.04 + tau * 0.16 + j * 0.01);
        m.material.uniforms.uA.value = Math.pow(1 - tau / dur, 1.6) * (e.forca ?? 0.42) * (1 - j * 0.15) * clamp(tau / 0.12);
        m.material.uniforms.uSem.value = j * 3.1 + e.t0;
      }
    }
    for (; k < this.max; k++) this.grupo.children[k].visible = false;
  }
}

// chuva: riscos finos caindo numa caixa em volta de um ponto (siga a câmera em externas)
export class Chuva {
  constructor(U, op = {}) {
    const n = op.n || 1600, r = sorteio(op.semente || 5), tam = op.tam || [8, 6, 8];
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    const base = new Float32Array(n * 4); for (let i = 0; i < n; i++) { base[i * 4] = (r() - 0.5) * tam[0]; base[i * 4 + 1] = r() * tam[1]; base[i * 4 + 2] = (r() - 0.5) * tam[2]; base[i * 4 + 3] = r(); }
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4)); g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uTam: { value: new THREE.Vector3(...tam) }, uVel: { value: op.vel || 9 }, uCor: { value: new THREE.Color(op.cor || '#9fb2e6') }, uForca: { value: op.forca ?? 0.5 } },
      vertexShader: `attribute vec4 aBase; uniform float uTempo, uVel; uniform vec3 uTam; varying vec2 vUv; varying float vZ;
        void main(){ vUv = uv; vec3 p = aBase.xyz; p.y = mod(aBase.y - uTempo * uVel * (0.8 + 0.4 * aBase.w), uTam.y);
          vec3 w = (modelMatrix * vec4(p, 1.0)).xyz;
          vec3 cam = cameraPosition; vec3 lado = normalize(cross(vec3(0.0,1.0,0.0), w - cam));
          w += lado * position.x * 0.012 + vec3(0.0, position.y * 0.32, 0.0);
          vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `precision highp float; ${SOFT} uniform vec3 uCor; uniform float uForca; varying vec2 vUv; varying float vZ;
        void main(){ float a = (1.0 - abs(vUv.x - 0.5) * 2.0) * smoothstep(0.0, 0.4, vUv.y) * smoothstep(1.0, 0.6, vUv.y) * uForca;
          if (cenaZ() < vZ) discard; gl_FragColor = vec4(uCor * a, 1.0); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.obj = new THREE.Mesh(g, this.mat); this.obj.layers.set(CAMADA.FX); this.obj.frustumCulled = false; this.obj.renderOrder = 22;
    this.obj.position.set(...(op.centro || [0, 0, 0]));
  }
}

// névoa: cartão grande com ruído animado (camadas de profundidade em externas, corredores)
export function nevoa(U, op = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, uCor: { value: new THREE.Color(op.cor || '#5c6aa8') }, uForca: { value: op.forca ?? 0.35 }, uEsc: { value: op.escala || 1.5 }, uVel: { value: op.vel ?? 0.04 } },
    vertexShader: `varying vec2 vUv; varying float vZ; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `precision highp float; ${SOFT} uniform vec3 uCor; uniform float uForca, uEsc, uVel, uTempo; varying vec2 vUv; varying float vZ; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = vW.xz * 0.25 * uEsc + vec2(uTempo * uVel, 0.0); float nn = n(p) * 0.55 + n(p * 2.3 + 7.0) * 0.3 + n(p * 5.1 - 3.0) * 0.15;
        float borda = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.5, vUv.y);
        float a = nn * borda * uForca * smoothstep(0.0, 1.2, cenaZ() - vZ);
        gl_FragColor = vec4(uCor * a, a); }`,
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(op.w || 20, op.h || 4), m);
  o.position.set(...(op.pos || [0, 1, -5])); if (op.rot) o.rotation.set(...op.rot);
  o.layers.set(CAMADA.FX); o.renderOrder = 15; o.frustumCulled = false;
  return o;
}
