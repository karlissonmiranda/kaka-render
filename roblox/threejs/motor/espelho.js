// espelho.js — espelho plano de verdade (retrovisor, banheiro, vitrine): renderiza a câmera refletida pela mesma cadeia
// toon com traço, recortando o que está atrás do espelho por plano de corte. Quem tem naoReflete some só no reflexo.
import * as THREE from 'three';
import { CAMADA, malha, caixa } from './geo.js';
import { toon } from './toon.js';

export class Espelho {
  constructor(nucleo, op = {}) {
    this.nucleo = nucleo; this.w = op.w || 0.7; this.h = op.h || 0.2;
    const res = op.res || 640, rw = res, rh = Math.max(64, Math.round(res * this.h / this.w));
    const hf = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const dt = new THREE.DepthTexture(rw, rh); dt.type = THREE.UnsignedIntType;
    this.alvos = {
      cor: new THREE.WebGLRenderTarget(rw, rh, { ...hf, depthBuffer: true, depthTexture: dt }),
      norm: new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true }),
      traco: new THREE.WebGLRenderTarget(rw, rh, { ...hf, depthBuffer: false }),
      escala: 0.6,
    };
    this.cam = new THREE.PerspectiveCamera(50, rw / rh, 0.03, 200);
    this.matTex = new THREE.Matrix4();
    this.grupo = new THREE.Group(); this.grupo.name = op.nome || 'espelho';
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: this.alvos.traco.texture }, uM: { value: this.matTex }, uTinta: { value: new THREE.Color(op.tinta || '#c9d6ff') }, uForca: { value: op.forca ?? 0.92 } },
      vertexShader: `uniform mat4 uM; varying vec4 vP; void main(){ vP = uM * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D t; uniform vec3 uTinta; uniform float uForca; varying vec4 vP;
        void main(){ vec3 c = texture2DProj(t, vP).rgb; gl_FragColor = vec4(c * uTinta * uForca + vec3(0.012, 0.014, 0.022), 1.0); }`,
    });
    this.vidro = new THREE.Mesh(new THREE.PlaneGeometry(this.w, this.h), mat);
    this.vidro.layers.set(CAMADA.SEM_TRACO); this.vidro.userData.espelho = true;
    this.grupo.add(this.vidro);
    if (op.moldura !== false) { const m = malha(caixa(this.w + 0.04, this.h + 0.04, 0.03, 0.012), toon({ cor: op.corMoldura || '#15131b', borda: 0.2 })); m.position.z = -0.018; this.grupo.add(m); }
    this.plano = new THREE.Plane();
  }
  visivelPara(camera) {
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.vidro.updateWorldMatrix(true, false);
    const b = new THREE.Box3().setFromObject(this.vidro);
    return fr.intersectsBox(b);
  }
  renderizar(cena, camera, esconder = [], mostrar = []) {
    const v = this.vidro; v.updateWorldMatrix(true, false); camera.updateMatrixWorld(true);
    const pE = new THREE.Vector3().setFromMatrixPosition(v.matrixWorld), pC = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const rot = new THREE.Matrix4().extractRotation(v.matrixWorld); const n = new THREE.Vector3(0, 0, 1).applyMatrix4(rot);
    const vista = pE.clone().sub(pC); if (vista.dot(n) > 0) return false;
    vista.reflect(n).negate().add(pE);
    const rc = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const olha = new THREE.Vector3(0, 0, -1).applyMatrix4(rc).add(pC);
    const alvo = pE.clone().sub(olha).reflect(n).negate().add(pE);
    const vc = this.cam; vc.position.copy(vista); vc.up.set(0, 1, 0).applyMatrix4(rc).reflect(n); vc.lookAt(alvo);
    vc.fov = camera.fov; vc.near = camera.near; vc.far = camera.far; vc.aspect = camera.aspect; vc.updateMatrixWorld(true); vc.projectionMatrix.copy(camera.projectionMatrix); vc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.matTex.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse).multiply(v.matrixWorld);
    // corta o que fica atrás do espelho
    this.plano.setFromNormalAndCoplanarPoint(n, pE.clone().addScaledVector(n, -0.002));
    const r = this.nucleo.renderer; const antes = r.clippingPlanes; r.clippingPlanes = [this.plano];
    const vis = [...esconder, ...mostrar].map((o) => [o, o.visible]); for (const o of esconder) o.visible = false; for (const o of mostrar) o.visible = true;
    this.vidro.visible = false;
    const nu = this.nucleo; const sn = nu.U.uNear.value, sf = nu.U.uFar.value; nu.U.uNear.value = vc.near; nu.U.uFar.value = vc.far;
    nu.passe(cena, vc, this.alvos, { fx: false });
    nu.U.uNear.value = sn; nu.U.uFar.value = sf;
    this.vidro.visible = true; for (const [o, s] of vis) o.visible = s;
    r.clippingPlanes = antes;
    return true;
  }
}
