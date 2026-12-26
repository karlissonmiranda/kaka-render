// nucleo.js — renderizador e cadeia de imagem:
//   por amostra: opaco (cor+profundidade) → normais/id → traço (bordas por profundidade, normal e id) → efeitos (soft-depth) → acúmulo
//   por quadro: brilho (bloom) → foco (DOF) → cor (ACES, split-tone, contraste, vinheta, aberração, flash) → camada 2D → dither
// Amostras com jitter sub-pixel + obturador = antisserrilhado e motion blur verdadeiros (a cena é função pura do tempo).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CAMADA } from './geo.js';

const VERT_TELA = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }

export class Nucleo {
  constructor(canvas, W = 1080, H = 1920) {
    this.W = W; this.H = H;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', alpha: false, stencil: false }));
    r.setPixelRatio(1); r.setSize(W, H, false);
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // a conversão p/ sRGB é feita à mão no passe final
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;

    const hf = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.profundidade = new THREE.DepthTexture(W, H); this.profundidade.type = THREE.UnsignedIntType;
    this.rtCor = new THREE.WebGLRenderTarget(W, H, { ...hf, depthBuffer: true, depthTexture: this.profundidade });
    this.rtNorm = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    this.rtTraco = new THREE.WebGLRenderTarget(W, H, { ...hf, depthBuffer: false });
    this.rtAcum = new THREE.WebGLRenderTarget(W, H, { ...hf, depthBuffer: false });
    this.rtPos = new THREE.WebGLRenderTarget(W, H, { ...hf, depthBuffer: false });

    // uniforms compartilhados com os materiais de efeito (soft depth)
    this.U = { tProf: { value: this.profundidade }, uNear: { value: 0.05 }, uFar: { value: 200 }, uRes: { value: new THREE.Vector2(W, H) }, uTempo: { value: 0 } };

    // passe de normais + id (alpha = id; negativo = personagem)
    this.matNorm = new THREE.ShaderMaterial({
      uniforms: { uId: { value: 0 }, uMapa: { value: null }, uUsaMapa: { value: 0 }, uCorte: { value: 0.5 } },
      vertexShader: `#include <common>
        #include <clipping_planes_pars_vertex>
        varying vec3 vN; varying vec2 vUv2;
        void main(){
          #include <beginnormal_vertex>
          #include <defaultnormal_vertex>
          #include <begin_vertex>
          #include <project_vertex>
          #include <clipping_planes_vertex>
          vN = normalize(transformedNormal); vUv2 = uv;
        }`,
      fragmentShader: `uniform float uId; uniform sampler2D uMapa; uniform float uUsaMapa; uniform float uCorte;
        #include <clipping_planes_pars_fragment>
        varying vec3 vN; varying vec2 vUv2;
        void main(){
          #include <clipping_planes_fragment>
          if (uUsaMapa > 0.5 && texture2D(uMapa, vUv2).a < uCorte) discard;
          vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
          gl_FragColor = vec4(n, uId);
        }`,
      side: THREE.DoubleSide, clipping: true,
    });
    this._emNormais = false;

    // traço
    this.traco = {
      larg: 2.2, largPers: 3.4, forca: 1.0, tinta: new THREE.Color('#130d24'), mistura: 0.55, limProf: 0.06, limNorm: 0.42, nevoa: 0.0,
    };
    this.matTraco = new THREE.ShaderMaterial({
      uniforms: {
        tCor: { value: this.rtCor.texture }, tNorm: { value: this.rtNorm.texture }, tProf: { value: this.profundidade },
        uNear: this.U.uNear, uFar: this.U.uFar, uLarg: { value: 2 }, uLargPers: { value: 3 }, uForca: { value: 1 },
        uTinta: { value: new THREE.Color() }, uMistura: { value: 0.5 }, uLimProf: { value: 0.06 }, uLimNorm: { value: 0.42 }, uNevoa: { value: 0 },
      },
      vertexShader: VERT_TELA,
      fragmentShader: `precision highp float;
        uniform sampler2D tCor, tNorm, tProf; uniform float uNear, uFar, uLarg, uLargPers, uForca, uMistura, uLimProf, uLimNorm, uNevoa; uniform vec3 uTinta;
        varying vec2 vUv;
        float iz(ivec2 p){ float d = texelFetch(tProf, p, 0).x; return (uFar - (uFar-uNear)*d) / (uNear*uFar); }
        vec4 nf(ivec2 p){ return texelFetch(tNorm, p, 0); }
        float bordaEm(ivec2 c, int r, vec4 n0, float z0, out bool ehPers){
          ivec2 o[4]; o[0]=ivec2(r,0); o[1]=ivec2(0,r); o[2]=ivec2(r,r); o[3]=ivec2(r,-r);
          float e = 0.0; ehPers = n0.a < -0.5;
          for (int k=0;k<4;k++){
            ivec2 a = c + o[k], b = c - o[k];
            float za = iz(a), zb = iz(b);
            float dz = abs(za + zb - 2.0*z0) / max(z0, 1e-5);
            e = max(e, smoothstep(uLimProf, uLimProf*2.2, dz));
            vec4 na = nf(a), nb = nf(b);
            ehPers = ehPers || na.a < -0.5 || nb.a < -0.5;
            if (abs(na.a) > 0.5 || abs(n0.a) > 0.5) {
              e = max(e, smoothstep(uLimNorm, uLimNorm + 0.25, 1.0 - dot(n0.xyz, na.xyz)));
              e = max(e, smoothstep(uLimNorm, uLimNorm + 0.25, 1.0 - dot(n0.xyz, nb.xyz)));
              if (abs(abs(na.a) - abs(n0.a)) > 0.5 || abs(abs(nb.a) - abs(n0.a)) > 0.5) e = max(e, 1.0);
            }
          }
          return e;
        }
        void main(){
          ivec2 c = ivec2(gl_FragCoord.xy);
          vec3 cor = texelFetch(tCor, c, 0).rgb;
          vec4 n0 = nf(c); float z0 = iz(c);
          bool p1, p2;
          float e1 = bordaEm(c, int(max(1.0, floor(uLarg + 0.5))), n0, z0, p1);
          float e2 = bordaEm(c, int(max(1.0, floor(uLargPers + 0.5))), n0, z0, p2);
          float e = p2 ? max(e1, e2) : e1;
          float dist = 1.0 / max(z0, 1e-5);
          e *= exp(-uNevoa * dist);              // traço some na névoa
          e *= smoothstep(160.0, 40.0, dist);     // nada de traço no céu/fundo
          vec3 tinta = mix(uTinta, cor * 0.16, uMistura);
          gl_FragColor = vec4(mix(cor, tinta, clamp(e * uForca, 0.0, 1.0)), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.matAcum = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, uPeso: { value: 1 } },
      vertexShader: VERT_TELA,
      fragmentShader: `uniform sampler2D t; uniform float uPeso; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb * uPeso, 1.0); }`,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true,
    });
    // foco (DOF) por coleta em espiral, CoC pela profundidade
    this.foco = { ativo: false, dist: 3, abertura: 0.0, maxPx: 22, frente: true };
    this.matFoco = new THREE.ShaderMaterial({
      uniforms: { t: { value: this.rtAcum.texture }, tProf: { value: this.profundidade }, uNear: this.U.uNear, uFar: this.U.uFar, uRes: this.U.uRes, uDist: { value: 3 }, uK: { value: 0 }, uMax: { value: 20 }, uFrente: { value: 1 } },
      vertexShader: VERT_TELA,
      fragmentShader: `precision highp float;
        uniform sampler2D t, tProf; uniform float uNear, uFar, uDist, uK, uMax, uFrente; uniform vec2 uRes; varying vec2 vUv;
        float vz(vec2 uv){ float d = texture2D(tProf, uv).x; return (uNear*uFar) / (uFar - (uFar-uNear)*d); }
        float coc(float z){ float c = uK * abs(1.0 / uDist - 1.0 / max(z, 0.01)); if (z < uDist && uFrente < 0.5) c = 0.0; return clamp(c, 0.0, uMax); }
        void main(){
          float z0 = vz(vUv); float c0 = coc(z0);
          vec3 soma = texture2D(t, vUv).rgb; float peso = 1.0;
          if (c0 > 0.6) {
            const int N = 40; float ga = 2.39996323;
            for (int i=1;i<N;i++){
              float rr = sqrt(float(i)/float(N)) * c0; float a = float(i)*ga;
              vec2 o = vec2(cos(a), sin(a)) * rr / uRes;
              float zi = vz(vUv + o); float ci = coc(zi);
              float w = (zi < z0 - 0.05) ? smoothstep(0.0, 1.0, ci / max(rr, 0.5)) : 1.0; // frente borrada vaza; fundo não invade
              vec3 s = texture2D(t, vUv + o).rgb;
              soma += s * w; peso += w;
            }
          }
          gl_FragColor = vec4(soma / peso, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    // cor final + camada 2D
    this.cor = { expo: 1.0, contraste: 1.06, sat: 1.0, vinheta: 0.35, aberr: 0.0, flash: 0.0, flashCor: new THREE.Color('#ffffff'), sombra: new THREE.Color('#5b6bd6'), luz: new THREE.Color('#ffd7a3'), tint: 0.18, preto: 0.0, vhs: 0.0, peixe: 0.0 };
    this.texCamada = null;
    this.matFinal = new THREE.ShaderMaterial({
      uniforms: {
        t: { value: null }, tCamada: { value: null }, uTemCamada: { value: 0 }, uRes: this.U.uRes, uExpo: { value: 1 }, uCont: { value: 1 }, uSat: { value: 1 }, uVin: { value: 0.3 },
        uAberr: { value: 0 }, uFlash: { value: 0 }, uFlashCor: { value: new THREE.Color() }, uSombra: { value: new THREE.Color() }, uLuz: { value: new THREE.Color() }, uTint: { value: 0.2 }, uSem: { value: 0 }, uPreto: { value: 0 },
        uVhs: { value: 0 }, uTempo: { value: 0 }, uPeixe: { value: 0 },
      },
      vertexShader: VERT_TELA,
      fragmentShader: `precision highp float;
        uniform sampler2D t, tCamada; uniform float uTemCamada, uExpo, uCont, uSat, uVin, uAberr, uFlash, uTint, uSem, uPreto, uVhs, uTempo, uPeixe; uniform vec3 uFlashCor, uSombra, uLuz; uniform vec2 uRes; varying vec2 vUv;
        vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
        vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
          vec2 uv = vUv; vec3 c;
          // olho de peixe (POV de jogo): barril normalizado — o centro cresce, a borda fica; a legenda (camada 2D) não entorta
          if (uPeixe > 0.0001) { vec2 p = uv - 0.5; float asp = uRes.x / uRes.y; p.x *= asp; float R2 = 0.25 + 0.25 * asp * asp; p *= (1.0 + uPeixe * dot(p, p)) / (1.0 + uPeixe * R2); p.x /= asp; uv = p + 0.5; }
          // fita VHS rebobinando (fx.vhs 0..1): linhas tremidas, faixas de tracking que sobem, ruído de troca de cabeça no pé, croma sangrando
          float fr = floor(uTempo * 30.0), banda = 0.0;
          if (uVhs > 0.001) {
            float ln = floor(uv.y * 270.0);
            uv.x += (h(vec2(ln, fr)) - 0.5) * 0.007 * uVhs;
            banda = 1.0 - smoothstep(0.0, 0.04, abs(uv.y - fract(uTempo * 1.7)));
            float banda2 = 1.0 - smoothstep(0.0, 0.018, abs(uv.y - fract(uTempo * 1.7 + 0.41)));
            uv.x += banda * 0.05 * uVhs * (h(vec2(ln * 1.7, fr)) - 0.25) + banda2 * 0.022 * uVhs;
            float pe = 1.0 - smoothstep(0.0, 0.05, uv.y);
            uv.x += pe * 0.06 * uVhs * (h(vec2(ln, fr + 3.0)) - 0.2);
            uv.y += (h(vec2(fr, 7.0)) - 0.5) * 0.004 * uVhs;
            float cr = 0.007 * uVhs;
            c = vec3(texture2D(t, uv + vec2(cr, 0.0)).r, texture2D(t, uv).g, texture2D(t, uv - vec2(cr * 0.7, 0.0)).b);
          }
          else if (uAberr > 0.0001) { vec2 d = (uv - 0.5) * uAberr; c = vec3(texture2D(t, uv + d).r, texture2D(t, uv).g, texture2D(t, uv - d).b); }
          else c = texture2D(t, uv).rgb;
          c = aces(c * uExpo);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(c, c * uSombra * 1.7, (1.0 - smoothstep(0.0, 0.42, l)) * uTint);
          c = mix(c, c * uLuz * 1.2, smoothstep(0.3, 1.0, l) * uTint);
          c = mix(vec3(l), c, uSat);
          c = srgb(clamp(c, 0.0, 1.0));
          c = clamp((c - 0.5) * uCont + 0.5, 0.0, 1.0);
          vec2 q = uv - 0.5; q.x *= uRes.x / uRes.y;
          c *= mix(1.0, smoothstep(0.95, 0.25, length(q) * 1.15), uVin);
          if (uVhs > 0.001) {
            c *= 1.0 - 0.13 * uVhs * step(0.5, fract(gl_FragCoord.y / 4.0));                 // linhas de varredura
            c += (h(gl_FragCoord.xy * 0.37 + fr) - 0.5) * 0.17 * uVhs;                         // chiado
            c += banda * 0.22 * uVhs * h(vec2(floor(uv.x * 320.0), fr + floor(uv.y * 90.0))); // a faixa de tracking acende
            c = mix(c, vec3(0.92), step(0.9965, h(vec2(floor(uv.y * 540.0), fr))) * 0.75 * uVhs); // riscos brancos
            c = mix(c, c * vec3(0.9, 1.0, 1.12), 0.55 * uVhs);                                 // fita fria
            c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.3 * uVhs);
            c = clamp(c, 0.0, 1.0);
          }
          c = mix(c, uFlashCor, clamp(uFlash, 0.0, 1.0));
          c = mix(c, vec3(0.0), clamp(uPreto, 0.0, 1.0));
          if (uTemCamada > 0.5) { vec4 o = texture2D(tCamada, uPeixe > 0.0001 ? vUv : uv); c = mix(c, o.rgb, o.a); }
          c += (h(gl_FragCoord.xy + uSem) - 0.5) / 255.0;
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.matTraco);
    this.brilho = { forca: 0.55, raio: 0.45, limiar: 1.05 };
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.45, 1.05);
  }

  _normais(cena) {
    const mat = this.matNorm;
    cena.overrideMaterial = mat;
    this._emNormais = true;
    if (!cena.userData._prepNorm) {
      cena.userData._prepNorm = true;
    }
    cena.traverse((o) => {
      if (!o.isMesh || o.userData._nb) return;
      o.userData._nb = true;
      const anterior = o.onBeforeRender;
      o.onBeforeRender = (r, s, c, g, m) => {
        if (m === mat) {
          const id = (o.userData.idLinha || 1) * (o.userData.personagem ? -1 : 1);
          mat.uniforms.uId.value = id;
          const om = o.material;
          const usa = om && om.alphaTest > 0 && om.map ? 1 : 0;
          mat.uniforms.uUsaMapa.value = usa; mat.uniforms.uMapa.value = usa ? om.map : null; mat.uniforms.uCorte.value = om ? om.alphaTest : 0.5;
          mat.uniformsNeedUpdate = true;
        }
        if (anterior) anterior(r, s, c, g, m);
      };
    });
  }

  // um passe completo (sem acúmulo) para uma câmera em alvos dados — usado pela imagem principal e pelo espelho
  passe(cena, cam, alvos, op = {}) {
    const r = this.renderer;
    cam.layers.set(CAMADA.OPACO); cam.layers.enable(CAMADA.SEM_TRACO);
    cena.overrideMaterial = null;
    r.setRenderTarget(alvos.cor); r.setClearColor(cena.userData.fundo || 0x05040a, 1); r.clear(true, true, false);
    r.render(cena, cam);
    // normais/id: só camada 0 (decalques e efeitos fora)
    cam.layers.set(CAMADA.OPACO);
    this._normais(cena);
    r.setRenderTarget(alvos.norm); r.setClearColor(0x000000, 0); r.clear(true, true, false);
    r.render(cena, cam);
    cena.overrideMaterial = null; this._emNormais = false;
    if (this.cine) { this.cine.compor(cam, alvos, this._k || 0); }
    else {
    // traço
    const u = this.matTraco.uniforms, tr = this.traco;
    u.tCor.value = alvos.cor.texture; u.tNorm.value = alvos.norm.texture; u.tProf.value = alvos.cor.depthTexture;
    u.uLarg.value = tr.larg * (alvos.escala || 1); u.uLargPers.value = tr.largPers * (alvos.escala || 1); u.uForca.value = tr.forca; u.uTinta.value.copy(tr.tinta);
    u.uMistura.value = tr.mistura; u.uLimProf.value = tr.limProf; u.uLimNorm.value = tr.limNorm; u.uNevoa.value = tr.nevoa;
    this.quad.material = this.matTraco;
    r.setRenderTarget(alvos.traco); this.quad.render(r);
    }
    // efeitos (camada 1) por cima, com teste de profundidade feito no shader
    if (op.fx !== false) {
      this.U.tProf.value = alvos.cor.depthTexture;
      cam.layers.set(CAMADA.FX);
      const ac = r.autoClear; r.autoClear = false;
      r.setRenderTarget(alvos.traco); r.render(cena, cam);
      r.autoClear = ac;
      this.U.tProf.value = this.profundidade;
    }
    cam.layers.set(CAMADA.OPACO); cam.layers.enable(CAMADA.SEM_TRACO); cam.layers.enable(CAMADA.FX);
  }

  // quadro inteiro. atualizar(tAmostra, k) reposiciona a cena para o instante da amostra
  quadro(cena, cam, op) {
    const r = this.renderer, N = Math.max(1, op.amostras || 4);
    this.U.uNear.value = cam.near; this.U.uFar.value = cam.far;
    const alvos = { cor: this.rtCor, norm: this.rtNorm, traco: this.rtTraco };
    r.setRenderTarget(this.rtAcum); r.setClearColor(0x000000, 1); r.clear(true, false, false);
    for (let k = 0; k < N; k++) {
      const frac = N > 1 ? (k + 0.5) / N - 0.5 : 0;
      if (op.atualizar) op.atualizar(op.t + frac * (op.obturador || 0), k);
      this.U.uNear.value = cam.near; this.U.uFar.value = cam.far;
      this._k = k;
      if (this.cine) this.cine.sombraMacia(cena, k, N);
      if (k === 0 || this.cine) r.shadowMap.needsUpdate = true;
      const jx = N > 1 ? halton(k + 1, 2) - 0.5 : 0, jy = N > 1 ? halton(k + 1, 3) - 0.5 : 0;
      cam.setViewOffset(this.W, this.H, jx, jy, this.W, this.H);
      this.passe(cena, cam, alvos, op);
      cam.clearViewOffset();
      if (this.cine) this.cine.desfazSombra();
      this.matAcum.uniforms.t.value = this.rtTraco.texture; this.matAcum.uniforms.uPeso.value = 1 / N;
      this.quad.material = this.matAcum;
      r.setRenderTarget(this.rtAcum); const ac = r.autoClear; r.autoClear = false; this.quad.render(r); r.autoClear = ac;
    }
    // brilho
    const b = this.brilho;
    if (b.forca > 0) { this.bloom.strength = b.forca; this.bloom.radius = b.raio; this.bloom.threshold = b.limiar; this.bloom.render(r, null, this.rtAcum, 0, false); }
    // foco
    let fonte = this.rtAcum;
    const f = this.foco;
    if (f.ativo && (f.K || 0) > 0.5) {
      const u = this.matFoco.uniforms; u.t.value = this.rtAcum.texture; u.uDist.value = f.dist; u.uK.value = f.K; u.uMax.value = f.maxPx; u.uFrente.value = f.frente ? 1 : 0;
      this.quad.material = this.matFoco; r.setRenderTarget(this.rtPos); this.quad.render(r); fonte = this.rtPos;
    }
    // final
    const c = this.cor, u = this.matFinal.uniforms;
    u.t.value = fonte.texture; u.uExpo.value = c.expo; u.uCont.value = c.contraste; u.uSat.value = c.sat; u.uVin.value = c.vinheta; u.uAberr.value = c.aberr;
    u.uFlash.value = c.flash; u.uFlashCor.value.copy(c.flashCor); u.uSombra.value.copy(c.sombra); u.uLuz.value.copy(c.luz); u.uTint.value = c.tint; u.uPreto.value = c.preto; u.uVhs.value = c.vhs || 0; u.uPeixe.value = c.peixe || 0; u.uTempo.value = op.t || 0;
    u.uSem.value = (op.t || 0) * 61.7 % 97; u.tCamada.value = this.texCamada; u.uTemCamada.value = this.texCamada ? 1 : 0;
    this.quad.material = this.matFinal; r.setRenderTarget(null); this.quad.render(r);
  }

  // lê o quadro (RGBA de baixo pra cima)
  ler(buf) {
    const gl = this.renderer.getContext();
    const out = buf || new Uint8Array(this.W * this.H * 4);
    gl.readPixels(0, 0, this.W, this.H, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  }
}
