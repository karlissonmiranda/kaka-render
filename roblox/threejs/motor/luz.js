// luz.js — luzes com intenção: hemisfério (cor da sombra), lua, spots com sombra e gobo (janela, persiana, folhas),
// cone volumétrico falso com poeira, lâmpadas práticas (emissivo + halo + ponto), cintilação, pisca de emergência e varredura de postes.
import * as THREE from 'three';
import { CAMADA, malha, cone as geoCone, esfera } from './geo.js';
import { basico, canvas, texDe } from './toon.js';
import { cintila, clamp, lerp, ruido1 } from './util.js';

const K_SPOT = 20;   // forca 1 = 20 cd (≈ albedo inteiro a 2,5 m)
const K_PONTO = 4;    // forca 1 = 4 cd (≈ albedo inteiro a 1,1 m)

// gobos (cookies) em canvas: branco = luz passa
export function gobo(tipo = 'janela', op = {}) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#fff';
  if (tipo === 'janela') { // 2x2 vidraças com montante
    const m = S * 0.18, b = S * (op.barra || 0.035);
    g.beginPath(); g.ellipse(S / 2, S / 2, S * 0.48, S * 0.48, 0, 0, Math.PI * 2); g.clip();
    const x0 = m, x1 = S - m, y0 = m, y1 = S - m, cx = S / 2, cy = S / 2;
    g.fillRect(x0, y0, cx - x0 - b / 2, cy - y0 - b / 2); g.fillRect(cx + b / 2, y0, x1 - cx - b / 2, cy - y0 - b / 2);
    g.fillRect(x0, cy + b / 2, cx - x0 - b / 2, y1 - cy - b / 2); g.fillRect(cx + b / 2, cy + b / 2, x1 - cx - b / 2, y1 - cy - b / 2);
  } else if (tipo === 'persiana') {
    const n = op.n || 9; g.beginPath(); g.ellipse(S / 2, S / 2, S * 0.48, S * 0.48, 0, 0, Math.PI * 2); g.clip();
    for (let i = 0; i < n; i++) g.fillRect(S * 0.12, S * 0.12 + i * (S * 0.76 / n), S * 0.76, (S * 0.76 / n) * 0.55);
  } else if (tipo === 'onibus') { // janela de ônibus: retângulo largo com cantos arredondados e barra horizontal
    g.beginPath(); g.ellipse(S / 2, S / 2, S * 0.49, S * 0.49, 0, 0, Math.PI * 2); g.clip();
    const r = 26, x = S * 0.16, y = S * 0.26, w = S * 0.68, h = S * 0.44;
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.fillStyle = '#000'; g.fillRect(x, y + h * 0.42, w, S * 0.022);
  } else if (tipo === 'folhas') {
    const grad = g.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.5); grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#000');
    g.fillStyle = grad; g.fillRect(0, 0, S, S); g.fillStyle = '#000';
    let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i++) { g.beginPath(); g.ellipse(r() * S, r() * S, 10 + r() * 34, 6 + r() * 20, r() * 3, 0, Math.PI * 2); g.fill(); }
  } else if (tipo === 'lanterna') { // facho com anel e miolo
    const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.5);
    grad.addColorStop(0, '#fff'); grad.addColorStop(0.35, '#e8e8e8'); grad.addColorStop(0.62, '#9a9a9a'); grad.addColorStop(0.7, '#d0d0d0'); grad.addColorStop(0.82, '#303030'); grad.addColorStop(1, '#000');
    g.fillStyle = grad; g.fillRect(0, 0, S, S);
  } else { const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.5); grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#000'); g.fillStyle = grad; g.fillRect(0, 0, S, S); }
  const t = texDe(c, [1, 1], false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// material do cone volumétrico (camada de efeitos, aditivo, teste de profundidade suave)
function matCone(U, cor, forca) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uCor: { value: new THREE.Color(cor) }, uForca: { value: forca }, uApice: { value: new THREE.Vector3() }, uComp: { value: 5 } },
    vertexShader: `varying vec3 vW; varying vec3 vVN; varying vec3 vVP;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 vp = viewMatrix * w; vVP = vp.xyz; vVN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * vp; }`,
    fragmentShader: `precision highp float;
      uniform sampler2D tProf; uniform float uNear, uFar, uTempo; uniform vec2 uRes; uniform vec3 uCor, uApice; uniform float uForca, uComp;
      varying vec3 vW; varying vec3 vVN; varying vec3 vVP;
      float h3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y), f.z); }
      void main(){
        float d = clamp(length(vW - uApice) / uComp, 0.0, 1.0);
        float axial = pow(1.0 - d, 1.6) * smoothstep(0.0, 0.06, d);
        float borda = pow(abs(dot(normalize(vVN), normalize(-vVP))), 1.8);
        float n = n3(vW * 2.3 + vec3(0.0, uTempo * 0.25, uTempo * 0.1)) * 0.6 + n3(vW * 6.0 - uTempo * 0.3) * 0.4;
        float sd = texture2D(tProf, gl_FragCoord.xy / uRes).x;
        float cenaZ = (uNear*uFar) / (uFar - (uFar-uNear)*sd);
        float fragZ = -vVP.z;
        float suave = smoothstep(0.0, 0.35, cenaZ - fragZ);
        float a = axial * borda * uForca * (0.55 + 0.45 * n) * suave;
        gl_FragColor = vec4(uCor * a, 1.0);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// halo de lâmpada/olho brilhando (sprite aditivo com teste de profundidade suave)
export function matHalo(U, cor, forca = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uCor: { value: new THREE.Color(cor) }, uForca: { value: forca } },
    vertexShader: `varying vec2 vUv; varying float vZ;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
        mv.xy += position.xy * s; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `precision highp float; uniform sampler2D tProf; uniform float uNear, uFar; uniform vec2 uRes; uniform vec3 uCor; uniform float uForca; varying vec2 vUv; varying float vZ;
      void main(){ float r = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.2) + 0.6 * pow(max(0.0, 1.0 - r), 8.0);
        float sd = texture2D(tProf, gl_FragCoord.xy / uRes).x; float cz = (uNear*uFar) / (uFar - (uFar-uNear)*sd);
        a *= smoothstep(-0.02, 0.12, cz - vZ + 0.05);
        gl_FragColor = vec4(uCor * a * uForca, 1.0); }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

export class Luzes {
  constructor(cena, nucleo) {
    this.cena = cena; this.U = nucleo.U; this.lista = new Map(); this.anim = [];
    this.raiz = new THREE.Group(); this.raiz.name = 'luzes'; cena.add(this.raiz);
  }
  _reg(nome, obj) { const n = nome || 'luz' + this.lista.size; this.lista.set(n, obj); obj.nome = n; return obj; }
  get(n) { return this.lista.get(n); }

  // forca 1 = o albedo inteiro sob essa luz (a Three.js divide a difusa por π; aqui multiplicamos de volta)
  hemisferio({ ceu = '#6e7bd8', chao = '#2a2140', forca = 0.8, nome = 'hemi' } = {}) {
    const l = new THREE.HemisphereLight(ceu, chao, forca * Math.PI); this.raiz.add(l);
    return this._reg(nome, { tipo: 'hemi', luz: l, base: forca * Math.PI });
  }
  lua({ dir = [-0.4, 1, 0.3], cor = '#9fb2ff', forca = 0.6, sombra = true, area = 12, nome = 'lua', centro = [0, 0, 0] } = {}) {
    forca *= Math.PI;
    const l = new THREE.DirectionalLight(cor, forca); const c = new THREE.Vector3(...centro);
    l.position.copy(c).add(new THREE.Vector3(...dir).normalize().multiplyScalar(30)); l.target.position.copy(c);
    this.raiz.add(l, l.target);
    if (sombra) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); const s = l.shadow.camera; s.left = -area; s.right = area; s.top = area; s.bottom = -area; s.near = 1; s.far = 80; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; l.shadow.radius = 3; }
    return this._reg(nome, { tipo: 'lua', luz: l, base: forca });
  }
  // spot: pos, alvo, cor, forca, ang (graus), pen (0..1), dist, sombra, gobo ('janela'|'persiana'|'onibus'|'folhas'|'lanterna'|textura), cone (volumétrico), conePorc
  spot(op = {}) {
    const l = new THREE.SpotLight(op.cor || '#ffd9a0', (op.forca ?? 1) * K_SPOT, op.dist ?? 0, (op.ang ?? 30) * Math.PI / 180, op.pen ?? 0.45, 2);
    l.position.set(...(op.pos || [0, 3, 0])); l.target.position.set(...(op.alvo || [0, 0, 0]));
    this.raiz.add(l, l.target);
    if (op.sombra !== false) { l.castShadow = true; l.shadow.mapSize.set(op.mapa || 1024, op.mapa || 1024); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.025; l.shadow.radius = op.raioSombra ?? 2.5; l.shadow.camera.near = 0.05; l.shadow.focus = 1; }
    if (op.gobo) { l.map = typeof op.gobo === 'string' ? gobo(op.gobo, op.goboOp) : op.gobo; l.castShadow = true; }
    const o = { tipo: 'spot', luz: l, base: (op.forca ?? 1) * K_SPOT, op, cone: null, poeira: op.poeira ?? !!op.cone };
    if (op.cone) {
      const comp = op.coneComp || 6, ang = (op.ang ?? 30) * Math.PI / 180;
      const g = geoCone(Math.tan(ang) * comp * 0.92, comp, 32, true).clone();
      g.translate(0, -comp / 2, 0); g.rotateX(-Math.PI / 2); // ápice na origem, abre para -Z... ajustado no lookAt
      const m = new THREE.Mesh(g, matCone(this.U, op.coneCor || op.cor || '#ffd9a0', op.conePorc ?? 0.35));
      m.layers.set(CAMADA.FX); m.frustumCulled = false; m.renderOrder = 10;
      m.material.uniforms.uComp.value = comp;
      this.raiz.add(m); o.cone = m; o.coneComp = comp;
    }
    this._atualizaCone(o);
    return this._reg(op.nome, o);
  }
  _atualizaCone(o) {
    if (!o.cone) return;
    const l = o.luz; o.cone.position.copy(l.position);
    o.cone.lookAt(l.target.position); // a geometria abre para +Z; lookAt aponta +Z para o alvo
    o.cone.material.uniforms.uApice.value.copy(l.position);
    o.cone.visible = l.visible && l.intensity > 0.01;
  }
  ponto({ pos = [0, 2, 0], cor = '#ffcf8a', forca = 1, dist = 6, sombra = false, nome } = {}) {
    const l = new THREE.PointLight(cor, forca * K_PONTO, dist, 2); l.position.set(...pos); this.raiz.add(l);
    if (sombra) { l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.002; l.shadow.radius = 2; }
    return this._reg(nome, { tipo: 'ponto', luz: l, base: forca * K_PONTO });
  }
  // lâmpada prática: malha emissiva + halo + ponto de luz (opcional)
  pratica({ pos = [0, 2.2, 0], cor = '#fff1d6', forca = 1, tam = 0.12, halo = 0.6, luz = true, dist = 5, nome, forma = 'esfera', esc = [1, 1, 1] } = {}) {
    const g = new THREE.Group(); g.position.set(...pos);
    const corEm = new THREE.Color(cor).multiplyScalar(2.5 * forca);
    const mat = basico({ cor: '#' + new THREE.Color(cor).getHexString() }); mat.color.copy(corEm);
    const geo = forma === 'caixa' ? new THREE.BoxGeometry(tam * esc[0], tam * esc[1], tam * esc[2]) : esfera(tam * 0.5, 16, 12);
    const bulbo = malha(geo, mat, { sombra: false, recebe: false, semTraco: true }); g.add(bulbo);
    let h = null;
    if (halo > 0) { h = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matHalo(this.U, cor, 0.5 * forca)); h.scale.setScalar(halo); h.layers.set(CAMADA.FX); h.frustumCulled = false; h.renderOrder = 12; g.add(h); }
    let p = null;
    if (luz) { p = new THREE.PointLight(cor, forca * K_PONTO, dist, 2); g.add(p); }
    this.raiz.add(g);
    return this._reg(nome, { tipo: 'pratica', grupo: g, bulbo, halo: h, luz: p, base: forca, corEm, mat, haloBase: 0.5 * forca });
  }

  // estado por quadro: intensidade relativa (0..1+) de cada luz, efeitos de tempo
  nivel(nome, k) {
    const o = this.lista.get(nome); if (!o) return;
    if (o.tipo === 'pratica') {
      o.mat.color.copy(o.corEm).multiplyScalar(Math.max(0.02, k)); if (o.halo) o.halo.material.uniforms.uForca.value = o.haloBase * k; if (o.luz) o.luz.intensity = o.base * K_PONTO * k;
      o.bulbo.visible = true;
    } else { o.luz.intensity = o.base * k; o.luz.visible = k > 0.001; this._atualizaCone(o); if (o.cone) o.cone.material.uniforms.uForca.value = (o.op.conePorc ?? 0.35) * Math.min(1.5, k); }
  }
  apontar(nome, pos, alvo) { const o = this.lista.get(nome); if (!o || !o.luz) return; if (pos) o.luz.position.copy(pos); if (alvo && o.luz.target) o.luz.target.position.copy(alvo); this._atualizaCone(o); }

  // animações declarativas: {luz, tipo:'cintila'|'pisca'|'pulsa'|'varre'|'liga'|'desliga', ...}
  aplicar(t, regras = [], base = {}) {
    for (const [nome] of this.lista) this.nivel(nome, base[nome] ?? 1);
    for (const r of regras) {
      const nomes = Array.isArray(r.luz) ? r.luz : [r.luz];
      for (const nome of nomes) {
        const o = this.lista.get(nome); if (!o) continue;
        const de = r.de ?? -1e9, ate = r.ate ?? 1e9; if (t < de || t > ate) { if (r.tipo === 'liga' && t < de) this.nivel(nome, 0); if (r.tipo === 'desliga' && t > ate) this.nivel(nome, 0); continue; }
        const b = base[nome] ?? 1;
        if (r.tipo === 'cintila') this.nivel(nome, b * cintila(t, r.semente || 3, r.forca ?? 0.7, r.ritmo || 9));
        else if (r.tipo === 'pisca') { const f = r.hz || 1.2; const s = 0.5 + 0.5 * Math.sin((t - de) * f * Math.PI * 2); this.nivel(nome, b * lerp(r.min ?? 0.15, 1, Math.pow(s, 2))); }
        else if (r.tipo === 'pulsa') { const f = r.hz || 0.5; this.nivel(nome, b * lerp(r.min ?? 0.6, 1, 0.5 + 0.5 * Math.sin((t - de) * f * Math.PI * 2))); }
        else if (r.tipo === 'liga') this.nivel(nome, b * clamp((t - de) / (r.dur || 0.08)));
        else if (r.tipo === 'desliga') this.nivel(nome, b * (1 - clamp((t - de) / (r.dur || 0.08))));
        else if (r.tipo === 'apagada') this.nivel(nome, 0);
        else if (r.tipo === 'varre' && o.luz) { // varredura: a luz anda de 'de' até 'ate' em ciclo (poste passando pela janela)
          const per = r.periodo || 2.4, k = ((t + (r.fase || 0)) % per) / per;
          const a = new THREE.Vector3(...r.inicio), z = new THREE.Vector3(...r.fim);
          o.luz.position.lerpVectors(a, z, k);
          if (r.alvoInicio) o.luz.target.position.lerpVectors(new THREE.Vector3(...r.alvoInicio), new THREE.Vector3(...r.alvoFim), k);
          const env = Math.sin(Math.PI * k); this.nivel(nome, b * Math.pow(env, 0.7));
          this._atualizaCone(o);
        }
      }
    }
    this.U.uTempo.value = t;
  }
}
