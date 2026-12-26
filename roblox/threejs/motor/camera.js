// camera.js — enquadramento automático (o rosto já cai na safe zone), câmeras POV/ombro/detalhe/livre e movimentos:
// empurra, afasta, orbita, sobe/desce, deriva, zoom, vertigo, chicote, soco, tremor, mão (handheld), rola (holandês), foco.
import * as THREE from 'three';
import { clamp, lerp, RAD, fbm1, easeDe, inv, pulso, curva, arcoOlhar, curvaPadrao } from './util.js';

export const SENSOR = 36; // mm na vertical (quadro em pé)
export const fovDe = (lente) => (2 * Math.atan(SENSOR / 2 / lente)) / RAD;
// altura da cabeça em px (quadro de 1920) e lente padrão por tamanho de plano
export const TAMANHOS = {
  ecu: { h: 1500, lente: 55 }, close: { h: 800, lente: 50 }, mcu: { h: 520, lente: 42 }, medio: { h: 330, lente: 35 },
  americano: { h: 230, lente: 32 }, inteiro: { h: 160, lente: 28 }, aberto: { h: 105, lente: 24 }, geral: { h: 58, lente: 22 },
};
// ponto de tela padrão do olhar (px em 1080x1920) — sempre dentro da safe zone e acima da faixa de legenda
export const TELA_PADRAO = { ecu: [540, 760], close: [540, 700], mcu: [540, 660], medio: [540, 600], americano: [540, 560], inteiro: [540, 520], aberto: [540, 560], geral: [540, 620] };
const ALT = { olho: 0, baixo: -18, mbaixo: -38, alto: 22, malto: 50, zenite: 85 };

export class Diretor {
  constructor(W = 1080, H = 1920) { this.W = W; this.H = H; this.aspecto = W / H; }

  // resolve a câmera de um plano em t. ctx: { tempo, alvo(nome)->{pos, raio, gira, pers}, colisores, ini, dur, cena }
  resolver(cam, t, ctx) {
    const p = clamp((t - ctx.ini) / Math.max(1e-3, ctx.dur));
    const ancora = (a) => ctx.tempo.t(a, { ini: ctx.ini, dur: ctx.dur });
    for (const o of this.ocultos || []) o.visible = true; // devolve o que o plano anterior tirou
    this.ocultos = [];
    let r;
    const tipo = cam.tipo || (cam.de && cam.para ? 'ombro' : cam.pos ? 'livre' : cam.ponto ? 'ponto' : 'enq');
    if (tipo === 'livre' || tipo === 'ponto') r = this._livre(cam, p, ctx);
    else if (tipo === 'pov') r = this._pov(cam, t, p, ctx);
    else if (tipo === 'ombro') r = this._ombro(cam, p, ctx);
    else if (tipo === 'detalhe' || tipo === 'insert') r = this._detalhe(cam, p, ctx);
    else r = this._enq(cam, p, ctx);
    r.tipo = tipo;
    for (const o of r.ocultar || []) { o.visible = false; this.ocultos.push(o); }
    this._movimentos(cam, r, t, p, ctx, ancora);
    // colisão: câmera dentro de colisor → avança até sair (na direção do alvo)
    if (ctx.colisores && cam.atravessa !== true && tipo !== 'pov') {
      const dentro = ctx.colisores.dentro(r.pos);
      if (dentro) {
        const dir = r.alvo.clone().sub(r.pos); const L = dir.length(); dir.normalize();
        for (let k = 0.02; k < L; k += 0.02) { const q = r.pos.clone().addScaledVector(dir, k); if (!ctx.colisores.dentro(q)) { r.pos.copy(q.addScaledVector(dir, 0.04)); r.avisos = (r.avisos || []).concat(['câmera estava dentro de "' + (dentro.userData.nome || 'colisor') + '": avançou ' + k.toFixed(2) + ' m']); break; } }
      }
    }
    return r;
  }

  _alvo(nome, ctx, parte = 'cabeca') { return ctx.alvo(nome, parte); }

  _orientar(pos, olhar, fov, tela, upHint) {
    // olha para 'olhar' e desloca para o alvo cair no ponto de tela pedido. Olhando quase na vertical, o "para cima" da imagem
    // vem da dica: em POV, para onde a pessoa está virada; em close de cima, o lado oposto à câmera (nada de quadro de ponta-cabeça)
    const F = olhar.clone().sub(pos); const d = F.length(); F.normalize();
    let up0 = new THREE.Vector3(0, 1, 0);
    if (Math.abs(F.y) > 0.9) { // de 0,9 a 0,98 mistura a direção horizontal do olhar com a dica (sem salto); acima disso, só a dica
      const dica = (upHint ? upHint.clone() : new THREE.Vector3(0, 0, 1)).setY(0).normalize(); if (F.y > 0) dica.negate(); // olhando PRA CIMA, o alto da imagem fica pro lado de trás de quem olha (com a dica pra frente a imagem virava de ponta-cabeça)
      const hor = new THREE.Vector3(F.x, 0, F.z); if (F.y > 0) hor.negate();
      up0 = hor.lengthSq() > 1e-8 ? hor.normalize().lerp(dica, clamp((Math.abs(F.y) - 0.9) / 0.08)) : dica;
      if (up0.lengthSq() < 1e-6) up0 = dica; up0.normalize();
    }
    const Rr = new THREE.Vector3().crossVectors(F, up0).normalize(); const U = new THREE.Vector3().crossVectors(Rr, F).normalize();
    const nx = (tela[0] / this.W) * 2 - 1, ny = 1 - (tela[1] / this.H) * 2;
    const tv = Math.tan((fov * RAD) / 2), th = tv * this.aspecto;
    const L = pos.clone().addScaledVector(F, d).addScaledVector(Rr, -nx * th * d).addScaledVector(U, -ny * tv * d);
    return { alvo: L, up: U.clone().lerp(new THREE.Vector3(0, 1, 0), 0.5).normalize(), dist: d };
  }

  _enq(cam, p, ctx) {
    const nome = cam.alvo || cam.em; const parte = cam.parte || 'cabeca';
    const A = this._alvo(nome, ctx, parte);
    const tam = TAMANHOS[cam.tam || 'medio'] || TAMANHOS.medio;
    const lente = cam.lente || tam.lente, fov = fovDe(lente);
    const hpx = cam.hpx || tam.h * (cam.escala || 1);
    const raio = A.raio || 0.17;
    const d = cam.dist || raio / (Math.tan((fov * RAD) / 2) * (hpx / this.H));
    const az = ((A.gira || 0) + (cam.lado ?? 20)) * RAD;
    const el = (typeof cam.alt === 'number' ? cam.alt : ALT[cam.alt || 'olho'] ?? 0) * RAD;
    const dirDe = (a, e) => new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    let dir = dirDe(az, el);
    let pos = A.pos.clone().addScaledVector(dir, d);
    if (cam.altura !== undefined) pos.y = cam.altura;
    // em plano de rosto, o desvio nunca vai parar atrás da nuca (|lado| > 115°), a não ser que o pedido já fosse de costas
    const ladoPed = cam.lado ?? 20;
    const aceita = (dA, dL) => !(A.pontos && Math.abs(ladoPed) <= 115 && Math.abs(((ladoPed + dL + 540) % 360) - 180) > 115);
    const lim = this._limpar(cam, pos, A, ctx, (dA, dL, kd) => A.pos.clone().addScaledVector(dirDe(az + dL * RAD, Math.min(80 * RAD, el + dA * RAD)), d * kd), aceita);
    pos = lim.pos;
    // nunca abaixo do chão: câmera bem baixa (câmera do chão, lente aberta, plano inteiro) com o ponto calculado afundando no piso
    if (cam.altura === undefined) { const piso = (A.pers ? A.pers.raiz.position.y : A.pos.y - 1.5) + (cam.chaoMin ?? 0.18); if (pos.y < piso) pos.y = piso; }
    let tela = cam.tela || (TELA_PADRAO[cam.tam || 'medio'] || [540, 640]).slice();
    // espaço do olhar: se o rosto aponta pra um lado da tela, o sujeito vai pro outro (respiro na direção do olhar)
    // e quem fica no centro útil é o rosto (olhos), não a esfera da cabeça — com a cabeça virada, os olhos saem do centro
    if (!cam.tela && A.pers && A.pers.J && A.pers.J.cabeca) {
      const Fd = new THREE.Vector3(0, 0, 1).applyQuaternion(A.pers.J.cabeca.getWorldQuaternion(new THREE.Quaternion()));
      const Fw = A.pos.clone().sub(pos).normalize(); const Rr = new THREE.Vector3().crossVectors(Fw, new THREE.Vector3(0, 1, 0)).normalize();
      const sLado = clamp(Fd.dot(Rr) / 0.7, -1, 1);
      const k = { ecu: 30, close: 60, mcu: 75, medio: 70, americano: 60 }[cam.tam || 'medio'] ?? 50;
      // limite pela largura do rosto: abaixo de y=840 a borda útil direita é 780 (coluna de ícones); safe zone manda no espaço do olhar
      const rPx = (hpx / 2) * 1.05, meiaFace = 0.6 * rPx, baseFace = tela[1] + 0.62 * rPx;
      const dirMax = (baseFace > 840 ? 780 : 960) - meiaFace - 12, esqMin = 120 + meiaFace + 12;
      const alvoOlhos = esqMin < dirMax ? clamp(540 - k * sLado, esqMin, dirMax) : (esqMin + dirMax) / 2;
      const hf = Math.tan((fov * RAD) / 2) * this.aspecto;
      const ang = (v) => Math.atan2(v.dot(Rr), v.dot(Fw));
      const pxOlhos = (Math.tan(ang(A.pers.ponto('olhos').sub(pos)) - ang(A.pos.clone().sub(pos))) / hf) * 540;
      tela = [clamp(alvoOlhos - pxOlhos, 200, 880), tela[1]];
    }
    const o = this._orientar(pos, A.pos, fov, tela, new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az)));
    return { pos, alvo: o.alvo, up: o.up, fov, foco: pos.distanceTo(A.pos), sujeito: A.pos.clone(), sujeitoNome: A.pers ? A.pers.id : null, tela, raioSujeito: raio, avisos: lim.avisos, ocultar: lim.ocultar, base: { A, dir, d, fov, tela, el, az } };
  }

  // rosto limpo: testa 3 raios (centro, olhos, boca). Se só objetos removíveis tapam (banco, móvel), some com eles neste
  // plano — o "wild wall" da animação — e mantém o ângulo pedido. Se parede tapa, procura o ângulo livre mais próximo.
  _limpar(cam, pos, A, ctx, gerar, aceita = () => true) {
    const avisos = [], C = ctx.colisores;
    if (!C || cam.atravessa === true) return { pos, avisos, ocultar: [] };
    // decisão fixa por plano: o que some e para onde a câmera desvia não muda no meio do plano (nada de banco piscando)
    this.cache = this.cache || new Map();
    const ch = ctx.chave;
    if (ch && this.cache.has(ch)) { const c = this.cache.get(ch); return { pos: c.desvio ? gerar(...c.desvio) : pos, avisos: c.avisos, ocultar: c.ocultar }; }
    const r0 = this._limparBusca(cam, pos, A, C, gerar, aceita, avisos);
    if (ch) this.cache.set(ch, { desvio: r0.desvio, avisos: r0.avisos, ocultar: r0.ocultar });
    return r0;
  }
  _limparBusca(cam, pos, A, C, gerar, aceita, avisos) {
    const pts = A.pontos && A.pontos.length ? A.pontos : [A.pos];
    const avaliar = (p) => {
      const rem = new Set(); let fixo = false;
      const dentro = C.caixas.filter((b) => C._ativa(b) && b.containsPoint(p));
      for (const b of dentro) { if (b.userData.removivel && cam.limpa !== false) rem.add(b.userData.obj); else fixo = true; }
      for (const q of pts) for (const h of C.bloqueios(p, q)) { if (h.caixa.userData.removivel && cam.limpa !== false) rem.add(h.caixa.userData.obj); else fixo = true; }
      return { fixo, rem: [...rem].filter(Boolean) };
    };
    let r = avaliar(pos);
    if (!r.fixo) { if (r.rem.length) avisos.push('tirou do plano (tapavam o rosto): ' + r.rem.map((o) => o.name || '?').join(', ')); return { pos, avisos, ocultar: r.rem, desvio: null }; }
    const cands = [];
    for (const dA of [0, 8, 16, 26, 38, 52]) for (const dL of [0, -15, 15, -30, 30, -45, 45, -60, 60, -80, 80, -100, 100, -125, 125]) cands.push([dA, dL, dA * 1.3 + Math.abs(dL)]);
    cands.sort((a, b) => a[2] - b[2]);
    for (const [dA, dL] of cands) for (const kd of [1, 0.85, 0.7]) {
      if (!aceita(dA, dL)) continue;
      const p2 = gerar(dA, dL, kd); const r2 = avaliar(p2);
      if (!r2.fixo) { avisos.push(`câmera desviou da parede: lado ${dL >= 0 ? '+' : ''}${dL}°, alt +${dA}°${kd < 1 ? ', mais perto' : ''}`); if (r2.rem.length) avisos.push('tirou do plano: ' + r2.rem.map((o) => o.name || '?').join(', ')); return { pos: p2, avisos, ocultar: r2.rem, desvio: [dA, dL, kd] }; }
    }
    avisos.push('ROSTO TAPADO: nenhum ângulo livre perto do pedido. Troque a câmera (ou atravessa: true se o primeiro plano for de propósito)');
    return { pos, avisos, ocultar: r.rem, desvio: null };
  }

  _ombro(cam, p, ctx) {
    const A = this._alvo(cam.de, ctx, 'cabeca'), B = this._alvo(cam.para, ctx, cam.parte || 'cabeca');
    const tam = TAMANHOS[cam.tam || 'mcu'] || TAMANHOS.mcu; const lente = cam.lente || tam.lente; const fov = fovDe(lente);
    const AB = B.pos.clone().sub(A.pos); AB.y = 0; AB.normalize();
    const lado = cam.lado === 'esq' ? 1 : cam.lado === 'dir' ? -1 : (cam.lado ?? -1);
    const Rr = new THREE.Vector3().crossVectors(AB, new THREE.Vector3(0, 1, 0)).normalize();
    const atras = cam.atras ?? 0.8, sobe = cam.sobe ?? 0.07;
    let lat = cam.lateral ?? 0.34;
    let pos = A.pos.clone().addScaledVector(AB, -atras).addScaledVector(Rr, lat * lado).add(new THREE.Vector3(0, sobe, 0));
    // a cabeça do primeiro plano não pode cobrir o rosto de quem está no fundo: abre a lateral até separar 1,4 raio
    for (let k = 0; k < 12; k++) {
      const dirCB = B.pos.clone().sub(pos).normalize(); const vA = A.pos.clone().sub(pos);
      const perp = vA.clone().sub(dirCB.clone().multiplyScalar(vA.dot(dirCB))).length();
      if (perp >= (A.raio || 0.17) * 1.4) break;
      lat += 0.04; pos = A.pos.clone().addScaledVector(AB, -atras).addScaledVector(Rr, lat * lado).add(new THREE.Vector3(0, sobe, 0));
    }
    const lim = this._limpar(cam, pos, B, ctx, (dA, dL, kd) => A.pos.clone().addScaledVector(AB.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), dL * RAD * 0.3), -atras * kd).addScaledVector(Rr, lat * lado).add(new THREE.Vector3(0, sobe + dA * 0.006, 0)));
    // o primeiro plano (A) nunca some: o que ele tem é desfoque (foco em B, abertura)
    pos = lim.pos;
    const tela = cam.tela || [lado > 0 ? 600 : 480, 640];
    const o = this._orientar(pos, B.pos, fov, tela);
    return { pos, alvo: o.alvo, up: o.up, fov, foco: pos.distanceTo(B.pos), sujeito: B.pos.clone(), sujeitoNome: B.pers ? B.pers.id : null, tela, raioSujeito: B.raio || 0.17, primeiroPlano: A, avisos: lim.avisos, ocultar: lim.ocultar };
  }

  _pov(cam, t, p, ctx) {
    const P = ctx.alvo(cam.de, 'olhos');
    // lente com chaves no tempo (ex.: zoom de binóculo abrindo pra lente de olho quando ele abaixa)
    const lente = Array.isArray(cam.lente) ? curva(cam.lente.map((k) => ({ t: ctx.tempo.t(k.t ?? k.em, { ini: ctx.ini, dur: ctx.dur }), v: k.v, e: k.e })), t) : (cam.lente || 24), fov = fovDe(lente);
    const pos = P.pos.clone();
    let olhar;
    if (cam.olha) {
      const keys = Array.isArray(cam.olha) && typeof cam.olha[0] === 'object' && !Array.isArray(cam.olha[0]) ? cam.olha : null;
      const suave = keys && (cam.suave ?? curvaPadrao() === 'spline');
      if (suave) {
        // olhar contínuo: cada chave = o instante em que o olho CHEGA no alvo; entre chaves a cabeça flui numa
        // Hermite por todas as direções (sem virar-e-parar). Alvo que anda é seguido (a direção é medida em t).
        const ts = keys.map((k) => ctx.tempo.t(k.em ?? 0, { ini: ctx.ini, dur: ctx.dur, relativo: true }));
        const ds = keys.map((k) => { const d = ctx.ponto(k.para).sub(pos); const L = Math.max(1e-4, d.length()); return { d: d.divideScalar(L), L }; });
        const n = ts.length; let i = 0; while (i < n - 2 && t >= ts[i + 1]) i++;
        if (n === 1 || t <= ts[0]) olhar = pos.clone().addScaledVector(ds[0].d, ds[0].L);
        else if (t >= ts[n - 1]) olhar = pos.clone().addScaledVector(ds[n - 1].d, ds[n - 1].L);
        else {
          const h = Math.max(1e-4, ts[i + 1] - ts[i]), u = clamp((t - ts[i]) / h), u2 = u * u, u3 = u2 * u;
          const mesmo = (a, b) => JSON.stringify(keys[a].para) === JSON.stringify(keys[b].para);
          const tg = (j) => {
            if (j === n - 1 || (j === 0 && ts[0] > ctx.ini + 0.05)) return new THREE.Vector3(); // pousa no último alvo; sai do repouso se começou parado
            if ((j < n - 1 && mesmo(j, j + 1)) || (j > 0 && mesmo(j - 1, j))) return new THREE.Vector3(); // chave repetida SEGURA o olhar no alvo (sem isso a curva passa do alvo e olha acima/ao lado de quem fala)
            const a = Math.max(0, j - 1), b = Math.min(n - 1, j + 1); return ds[b].d.clone().sub(ds[a].d).divideScalar(Math.max(1e-4, ts[b] - ts[a]));
          };
          const d = ds[i].d.clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(tg(i), (u3 - 2 * u2 + u) * h).addScaledVector(ds[i + 1].d, -2 * u3 + 3 * u2).addScaledVector(tg(i + 1), (u3 - u2) * h);
          olhar = pos.clone().addScaledVector(d.normalize(), lerp(ds[i].L, ds[i + 1].L, u));
        }
      } else if (keys) { // [{em, para}] troca o olhar com virada de cabeça suave
        let atual = keys[0], prox = null;
        for (let i = 0; i < keys.length; i++) { const ti = ctx.tempo.t(keys[i].em ?? 0, { ini: ctx.ini, dur: ctx.dur, relativo: true }); if (t >= ti) { atual = keys[i]; prox = keys[i + 1]; } }
        const a = ctx.ponto(atual.para), tA = ctx.tempo.t(atual.em ?? 0, { ini: ctx.ini, dur: ctx.dur, relativo: true });
        const prev = keys[keys.indexOf(atual) - 1];
        if (prev) { const b = ctx.ponto(prev.para); const k = easeDe(atual.e || 'suave')(clamp((t - tA) / (atual.dur || 0.45))); olhar = arcoOlhar(b, a, k, pos); } // vira a cabeça em arco
        else olhar = a;
      } else olhar = ctx.ponto(cam.olha);
    } else olhar = pos.clone().add(new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), (P.gira || 0) * RAD));
    // nunca olhar quase na vertical: passar perto da vertical gira a imagem (o "caleidoscópio" e o mundo de cabeça pra baixo)
    if (olhar) {
      const d = olhar.clone().sub(pos); let h = Math.hypot(d.x, d.z); const lim = Math.tan((cam.inclinaMax ?? 62) * RAD);
      if (h < 1e-3) { const g = (P.gira || 0) * RAD; d.x = Math.sin(g) * 0.02; d.z = Math.cos(g) * 0.02; h = 0.02; }
      if (Math.abs(d.y) > lim * h) { d.y = Math.sign(d.y) * lim * h; olhar = pos.clone().add(d); }
    }
    // se um banco/objeto tapa o alvo, quem é a câmera senta reto/espia: o olho sobe até 30 cm
    const avisosPov = [];
    if (ctx.colisores && cam.espiar !== false) {
      let sobe = 0;
      while (sobe < 0.3 && ctx.colisores.bloqueio(pos.clone().add(new THREE.Vector3(0, sobe, 0)), olhar, 0.06)) sobe += 0.03;
      if (sobe > 0) { pos.y += sobe; avisosPov.push(`POV subiu ${(sobe * 100).toFixed(0)} cm para ver por cima do obstáculo`); }
    }
    if (cam.sobe) pos.y += cam.sobe;
    // a câmera fica um pouco à frente dos olhos (dentro da cabeça escondida)
    const F = olhar.clone().sub(pos).normalize();
    pos.addScaledVector(F, 0.04);
    const tela = cam.tela || [540, 860];
    const g = (P.gira || 0) * RAD;
    const o = this._orientar(pos, olhar, fov, tela, new THREE.Vector3(Math.sin(g), 0, Math.cos(g)));
    return { pos, alvo: o.alvo, up: o.up, fov, foco: pos.distanceTo(olhar), sujeito: olhar.clone(), tela, pov: cam.de, avisos: avisosPov };
  }

  _detalhe(cam, p, ctx) {
    const A = this._alvo(cam.alvo, ctx, cam.parte || 'centro');
    const lente = cam.lente || 55, fov = fovDe(lente);
    const frac = cam.frac || 0.45, raio = A.raio || 0.1;
    const d = cam.dist || raio / (Math.tan((fov * RAD) / 2) * frac);
    const az = ((cam.relativo === false ? 0 : (A.gira || 0)) + (cam.lado ?? 0)) * RAD;
    const el = (typeof cam.alt === 'number' ? cam.alt : ALT[cam.alt || 'olho'] ?? 10) * RAD;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const pos = A.pos.clone().addScaledVector(dir, d);
    const tela = cam.tela || [540, 680];
    const o = this._orientar(pos, A.pos, fov, tela, new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az)));
    return { pos, alvo: o.alvo, up: o.up, fov, foco: d, sujeito: A.pos.clone(), tela, raioSujeito: raio, base: { A, dir, d, fov, tela, el, az } };
  }

  _livre(cam, p, ctx) {
    let c = cam;
    if (cam.ponto && ctx.cena && ctx.cena.cameras && ctx.cena.cameras[cam.ponto]) c = { ...ctx.cena.cameras[cam.ponto], ...cam };
    // chaves no tempo: [{ t: '@0', pos, olha, lente }, { t: '@0.9', ... }, { t: '@1.8', pos, olha, lente, e: 'io' }]
    // — segurar → mover → segurar num plano só (o pos/olha/lente que faltar numa chave repete o da anterior)
    if (Array.isArray(c.chaves) && c.chaves.length) {
      const tt = ctx.ini + p * ctx.dur;
      const ks = []; let ant = { pos: c.pos, olha: c.olha || [0, 1, 0], lente: c.lente || 35 };
      for (const k of c.chaves) { const cur = { t: ctx.tempo.t(k.t ?? k.em ?? '@0', { ini: ctx.ini, dur: ctx.dur }), pos: k.pos || ant.pos, olha: k.olha || ant.olha, lente: k.lente || ant.lente, e: k.e }; ks.push(cur); ant = cur; }
      let i = 0; while (i < ks.length - 1 && tt >= ks[i + 1].t) i++;
      const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)];
      const k = b === a ? 0 : easeDe(b.e || 'io')(inv(a.t, b.t, tt));
      const pos = new THREE.Vector3(...a.pos).lerp(new THREE.Vector3(...b.pos), k);
      const olha = ctx.ponto(a.olha).lerp(ctx.ponto(b.olha), k);
      const fov = fovDe(lerp(a.lente, b.lente, k));
      const tela = c.tela || [540, 860];
      const o = this._orientar(pos, olha, fov, tela);
      return { pos, alvo: o.alvo, up: o.up, fov, foco: pos.distanceTo(olha), sujeito: olha.clone(), tela };
    }
    const e = easeDe(c.ease || 'io')(p);
    const pos = new THREE.Vector3(...c.pos); const olha = ctx.ponto(c.olha || [0, 1, 0]);
    if (c.para) { if (c.para.pos) pos.lerp(new THREE.Vector3(...c.para.pos), e); if (c.para.olha) olha.lerp(ctx.ponto(c.para.olha), e); }
    const lente = c.para && c.para.lente ? lerp(c.lente || 35, c.para.lente, e) : c.lente || 35;
    const fov = fovDe(lente);
    const tela = c.tela || [540, 860];
    const o = this._orientar(pos, olha, fov, tela);
    return { pos, alvo: o.alvo, up: o.up, fov, foco: pos.distanceTo(olha), sujeito: olha.clone(), tela };
  }

  _movimentos(cam, r, t, p, ctx, ancora) {
    const m = cam.mov || {};
    const e = easeDe(m.ease || 'io')(p);
    const F = r.alvo.clone().sub(r.pos).normalize();
    const Rr = new THREE.Vector3().crossVectors(F, r.up).normalize();
    // empurra/afasta (ao longo do eixo, em fração da distância ao sujeito)
    const ds = r.pos.distanceTo(r.sujeito || r.alvo);
    if (m.empurra) { const k = m.empurra * e; r.pos.addScaledVector(F, ds * k); r.alvo.addScaledVector(F, ds * k); r.foco = (r.foco || ds) * (1 - k); }
    if (m.afasta) { const k = m.afasta * e; r.pos.addScaledVector(F, -ds * k); r.alvo.addScaledVector(F, -ds * k); r.foco = (r.foco || ds) * (1 + k); }
    if (m.orbita && r.sujeito) { const ang = m.orbita * e * RAD; const off = r.pos.clone().sub(r.sujeito).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang); const offA = r.alvo.clone().sub(r.sujeito).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang); r.pos.copy(r.sujeito).add(off); r.alvo.copy(r.sujeito).add(offA); }
    if (m.sobe) { r.pos.y += m.sobe * e; r.alvo.y += m.sobe * e * (m.sobeAlvo ?? 0.6); }
    if (m.desce) { r.pos.y -= m.desce * e; r.alvo.y -= m.desce * e * (m.sobeAlvo ?? 0.6); }
    if (m.deriva) { const [dx, dy] = m.deriva; r.pos.addScaledVector(Rr, dx * (p - 0.5)); r.pos.y += (dy || 0) * (p - 0.5); r.alvo.addScaledVector(Rr, dx * (p - 0.5)); }
    if (m.zoom) { const [a, b] = m.zoom; r.fov = fovDe(lerp(a, b, e)); }
    if (m.vertigo && r.sujeito) { // dolly zoom: anda para trás e fecha a lente mantendo o sujeito
      const k = m.vertigo * e; const d0 = ds, d1 = ds * (1 + k);
      r.pos.copy(r.sujeito).addScaledVector(F, -d1); const tv = Math.tan((r.fov * RAD) / 2) * d0 / d1; r.fov = (2 * Math.atan(tv)) / RAD; r.alvo.copy(r.pos).addScaledVector(F, d1);
    }
    // deriva mínima: nenhum plano fica 100% parado (respiro de câmera)
    const vivo = cam.parado ? 0 : (m.vivo ?? 1);
    if (vivo > 0) { const s = (ctx.semente || 1) * 13; r.pos.addScaledVector(Rr, fbm1(t * 0.35, s) * 0.006 * vivo); r.pos.y += fbm1(t * 0.3, s + 4) * 0.004 * vivo; }
    // câmera na mão
    const mao = cam.mao ?? (r.tipo === 'pov' ? 0.5 : 0);
    // rola com chaves no tempo (guinada, pancada, tombo): [{ t, v (graus), e }]
    let yaw = 0, pitch = 0, roll = (Array.isArray(cam.rola) ? curva(cam.rola.map((k) => ({ t: ancora(k.t ?? k.em), v: k.v, e: k.e })), t) : (cam.rola || 0)) * RAD;
    if (mao > 0) {
      const s = (ctx.semente || 1) * 7;
      r.pos.addScaledVector(Rr, fbm1(t * 0.9, s) * 0.014 * mao); r.pos.y += fbm1(t * 1.1, s + 1) * 0.01 * mao;
      yaw += fbm1(t * 0.7, s + 2) * 0.9 * mao * RAD; pitch += fbm1(t * 0.8, s + 3) * 0.6 * mao * RAD; roll += fbm1(t * 0.5, s + 5) * 0.8 * mao * RAD;
    }
    // cabeça viva no POV: bob de passo/braçada/escalada e balanço de barco ou de água — nada de câmera congelada
    for (const b of [].concat(cam.bob || [])) {
      const t0 = b.de !== undefined ? ancora(b.de) : -1e9, t1 = b.ate !== undefined ? ancora(b.ate) : 1e9;
      if (t < t0 || t > t1) continue;
      const env = clamp((t - t0) / (b.entra ?? 0.25)) * clamp((t1 - t) / (b.entra ?? 0.25)), ph = 2 * Math.PI * (b.f || 1.8) * (t - (t0 > -1e8 ? t0 : 0));
      r.pos.y += (Math.abs(Math.sin(ph)) - 0.6) * (b.y ?? 0.02) * env;
      r.pos.addScaledVector(Rr, Math.sin(ph) * (b.x ?? 0.012) * env);
      roll += Math.sin(ph) * (b.rola ?? 0.7) * RAD * env; pitch += Math.cos(2 * ph) * (b.pica ?? 0.4) * RAD * env;
    }
    if (cam.balanco) {
      const b = cam.balanco, ph = 2 * Math.PI * (b.f || 0.45) * t;
      roll += (Math.sin(ph) * 0.7 + Math.sin(ph * 2.3 + 0.7) * 0.3) * (b.rola ?? 2) * RAD;
      pitch += (Math.sin(ph * 1.37 + 1.1) * 0.7 + fbm1(t * 1.6, 91) * 0.3) * (b.pica ?? 1) * RAD;
      r.pos.y += Math.sin(ph * 0.9 + 0.4) * (b.y ?? 0.025);
    }
    // chicote de entrada/saída (giro rápido) — com o motion blur vira chicote de verdade
    if (cam.chicote) { const c = typeof cam.chicote === 'object' ? cam.chicote : { de: cam.chicote }; const dur = c.dur || 0.2; const k = 1 - easeDe('out')(clamp((t - ctx.ini) / dur)); yaw += (c.de || 35) * k * RAD; }
    if (cam.chicoteSai) { const c = typeof cam.chicoteSai === 'object' ? cam.chicoteSai : { para: cam.chicoteSai }; const dur = c.dur || 0.18; const k = easeDe('in')(clamp((t - (ctx.ini + ctx.dur - dur)) / dur)); yaw += (c.para || -35) * k * RAD; }
    // tremores (impactos) e socos de zoom ancorados em palavras
    for (const tr of [].concat(cam.tremor || [])) { const t0 = ancora(tr.em); const a = pulso(t, t0, 0.01, tr.dur || 0.45) * (tr.forca || 1); if (a > 0) { const s = 77; yaw += fbm1(t * 28, s) * 2.2 * a * RAD; pitch += fbm1(t * 31, s + 1) * 2.2 * a * RAD; r.pos.addScaledVector(Rr, fbm1(t * 25, s + 2) * 0.03 * a); } }
    for (const sc of [].concat(cam.soco || [])) { const t0 = ancora(sc.em); if (t >= t0) { const k = easeDe('out')(clamp((t - t0) / (sc.dur || 0.12))); const fator = 1 - (sc.k || 0.18) * k; r.fov = (2 * Math.atan(Math.tan((r.fov * RAD) / 2) * fator)) / RAD; } }
    // foco: {de, para, em, dur, abertura}
    if (cam.foco) {
      const f = cam.foco;
      const dA = f.de ? r.pos.distanceTo(ctx.ponto(f.de)) : r.foco, dB = f.para ? r.pos.distanceTo(ctx.ponto(f.para)) : dA;
      const t0 = f.em !== undefined ? ancora(f.em) : ctx.ini; const k = easeDe('io')(clamp((t - t0) / (f.dur || 0.5)));
      r.foco = lerp(dA, dB, k);
    }
    r.abertura = cam.abertura ?? (r.tipo === 'pov' ? 0.0 : r.tipo === 'detalhe' ? 0.9 : 0.55);
    // aplica giros de câmera
    if (yaw || pitch) { const dir = r.alvo.clone().sub(r.pos); dir.applyAxisAngle(r.up, yaw); const Rx = new THREE.Vector3().crossVectors(dir, r.up).normalize(); dir.applyAxisAngle(Rx, pitch); r.alvo.copy(r.pos).add(dir); }
    r.roll = roll;
  }

  aplicar(camera, r) {
    camera.position.copy(r.pos); camera.up.copy(r.up); camera.lookAt(r.alvo);
    if (r.roll) camera.rotateZ(r.roll);
    camera.fov = r.fov; camera.aspect = this.aspecto; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  }
}
