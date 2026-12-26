// motor.js — lê o planos.js do episódio + audio/tempos.json, monta cenários e elenco, e renderiza o quadro t (função pura de t).
// API da página: preparar(), renderFrame(t, op), info(t), enviarQuadro(i)
import * as THREE from 'three';
import { Nucleo } from './nucleo.js';
import { Tempo, blocosLegenda } from './tempo.js';
import { Personagem, POSES } from './personagens.js';
import { R6, Monstro } from './r6.js'; // boneco estilo Roblox (padrão) e o monstro gigante
import { EXPRESSOES, misturaExpr } from './rostos.js';
import { Diretor, fovDe } from './camera.js';
import { Tela, dentroSafe, SAFE } from './tela.js';
import { Poeira, Respiro, Chuva, nevoa } from './efeitos.js';
import { ADERECOS } from './cenarios.js';
import { RELATORIO_TEXTOS, CINE } from './toon.js';
import { Cine } from './cine.js';
import { clamp, lerp, easeDe, inv, curva, hash, hashStr, sorteio, RAD, pulso, arcoOlhar, definirCurvaPadrao, curvaPadrao, catmull } from './util.js';
import { CAMADA } from './geo.js';

const KITS = {
  cidade: () => import('./cenarios/cidade.js').then((m) => m.default), // cidade de blocos (noite clara ou dia), praça com estátua
};

export class Motor {
  constructor(canvas, esc = 1, W = 1080, H = 1920) { // esc < 1: prévia pequena e rápida (mesmo enquadramento)
    this.W = W; this.H = H; // padrão vertical; ROBLOX_TAM=2560x1440 muda (capa do YouTube)
    this.nucleo = new Nucleo(canvas, Math.round(this.W * esc / 2) * 2, Math.round(this.H * esc / 2) * 2);
    this.cena = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, this.W / this.H, 0.03, 220);
    this.cena.add(this.camera);
    this.diretor = new Diretor(this.W, this.H);
    this.tela = new Tela(this.W, this.H);
    this.nucleo.texCamada = this.tela.tex;
    this.nucleo.U.uNear.value = this.camera.near; this.nucleo.U.uFar.value = this.camera.far;
    this.cenarios = {}; this.elenco = {}; this.props = {}; this.avisos = [];
  }

  async preparar(planos, tempos, op = {}) {
    this.P = planos; this.tempo = new Tempo(tempos); this.op = op;
    const meta = planos.meta || {};
    // meta.curva: 'spline' → toda chave sem `e` passa por cubica monótona (movimento contínuo, sem frear em cada chave)
    definirCurvaPadrao(meta.curva || 'io');
    this.fps = meta.fps || 30;
    this.amostrasBase = op.amostras ?? meta.amostras ?? 4;
    this.tela.leg = { ...this.tela.leg, ...(meta.legenda || {}) };
    CINE.ativo = !!meta.cinema; if (CINE.ativo) this.nucleo.cine = new Cine(this.nucleo);
    // cenários
    for (const [nome, c] of Object.entries(planos.cenas || {})) {
      let fab;
      if (c.kit && KITS[c.kit]) fab = await KITS[c.kit]();
      else if (c.arquivo) { const mod = await import(c.arquivo.startsWith('/') ? c.arquivo : '/ep/' + c.arquivo); fab = mod.default || mod.cenario; }
      else throw new Error(`cena ${nome}: informe kit (${Object.keys(KITS).join(', ')}) ou arquivo`);
      const cen = fab(this.nucleo, this.cena, { nome, ...(c.op || {}) });
      cen.def = c; cen.grupo.visible = false;
      cen.poeira = c.poeira === false ? null : new Poeira(this.nucleo.U, { centro: c.poeiraCentro || [0, 1.2, 0], tam: c.poeiraTam || [2.4, 2.2, 10], n: c.poeiraN || 700, base: c.poeiraBase ?? 0.012, tamPx: c.poeiraTamPx || 20 });
      if (cen.poeira) cen.grupo.add(cen.poeira.obj);
      if (c.chuva) { cen.chuva = new Chuva(this.nucleo.U, c.chuva === true ? {} : c.chuva); cen.grupo.add(cen.chuva.obj); }
      for (const nv of c.nevoas || []) cen.grupo.add(nevoa(this.nucleo.U, nv));
      this.cenarios[nome] = cen;
    }
    // elenco
    for (const [id, cfg] of Object.entries(planos.elenco || {})) {
      const Classe = cfg.corpo === 'monstro' ? Monstro : (!cfg.corpo || cfg.corpo === 'r6') ? R6 : Personagem; // sem corpo = boneco R6
      const p = new Classe(id, cfg, this.nucleo.U);
      p.raiz.visible = false; this.cena.add(p.raiz); this.elenco[id] = p;
      const r = sorteio(id + 'piscar'); const ps = []; let t = 0.4 + r() * 2; while (t < this.tempo.duracao + 5) { ps.push(t); t += 2.1 + r() * 2.6; }
      p.piscadas = ps;
    }
    this.respiro = new Respiro(this.nucleo.U, 48); this.cena.add(this.respiro.grupo);
    // planos: resolve tempos
    const L = planos.planos || [];
    L.forEach((pl, i) => { pl._i = i; pl.ini = this.tempo.t(pl.de ?? (i === 0 ? 0 : undefined)); });
    L.forEach((pl, i) => {
      if (pl.ini === undefined) pl.ini = i ? L[i - 1].fim : 0;
      const prox = L[i + 1];
      pl.fim = pl.ate !== undefined ? this.tempo.t(pl.ate, { ini: pl.ini, dur: 0 }) : prox && prox.de !== undefined ? this.tempo.t(prox.de) : (meta.duracao || this.tempo.duracao);
      if (pl.dur) pl.fim = pl.ini + pl.dur;
      pl.dur = pl.fim - pl.ini;
      if (pl.dur <= 0) this.avisos.push(`plano ${pl.id || i}: duração ${pl.dur.toFixed(2)} s`);
    });
    this.planos = L;
    this.duracao = meta.duracao || (L.length ? L[L.length - 1].fim : this.tempo.duracao);
    this.blocos = blocosLegenda(this.tempo, meta.legendaBlocos || {});
    this.cartoes = (planos.cartoes || []).map((c) => ({ ...c, ini: this.tempo.t(c.de ?? c.em), fim: this.tempo.t(c.ate ?? ((c.de ?? c.em) + '+' + (c.dur || 2.5))) }));
    for (const pl of L) for (const c of pl.tela || []) this.cartoes.push({ ...c, ini: this.tempo.t(c.de ?? c.em ?? '@0', { ini: pl.ini, dur: pl.dur }), fim: c.ate !== undefined ? this.tempo.t(c.ate, { ini: pl.ini, dur: pl.dur }) : pl.fim });
    this.respiros = [];
    for (const r of planos.respiros || []) this.respiros.push({ ...r, t0: this.tempo.t(r.em) });
    for (const pl of L) for (const r of pl.respiro || []) this.respiros.push({ ...r, t0: this.tempo.t(r.em, { ini: pl.ini, dur: pl.dur }) });
    await document.fonts.ready;
    return { duracao: this.duracao, fps: this.fps, planos: L.map((p) => ({ id: p.id, ini: +p.ini.toFixed(3), fim: +p.fim.toFixed(3), cena: p.cena })), avisos: this.avisos, textos: RELATORIO_TEXTOS };
  }

  planoEm(t) { let r = this.planos[0]; for (const p of this.planos) if (t >= p.ini - 1e-6) r = p; return r; }
  ctxPlano(pl) { return { ini: pl.ini, dur: pl.dur }; }
  T(a, pl) { return this.tempo.t(a, this.ctxPlano(pl)); }

  // ---------- resolução de nomes em pontos ----------
  ponto(nome, pl, cen, parte) {
    if (nome === undefined || nome === null) return null;
    if (nome instanceof THREE.Vector3) return nome.clone();
    if (Array.isArray(nome) && typeof nome[0] === 'number') return new THREE.Vector3(...nome);
    if (nome === 'cam') return this.camera.position.clone();
    if (typeof nome === 'string') {
      const [id, sub] = nome.split('.');
      if (this.elenco[id]) return this.elenco[id].ponto(sub || parte || 'cabeca');
      const p = cen && cen.ponto(nome); if (p) return p;
      if (this.props[nome]) { const b = new THREE.Box3().setFromObject(this.props[nome]); return b.getCenter(new THREE.Vector3()); }
    }
    throw new Error(`não sei onde fica "${nome}"`);
  }
  alvoCam(nome, parte, pl, cen) {
    const [id, sub] = String(nome).split('.');
    const p = this.elenco[id];
    if (p) {
      const pt = sub || parte || 'cabeca'; const rosto = pt === 'cabeca' || pt === 'olhos' || pt === 'rosto';
      return { pos: p.ponto(pt === 'centro' ? 'peito' : pt), raio: rosto ? p.raioCabeca() * 1.05 : pt === 'peito' ? 0.35 : 0.12, gira: (p._gira || 0), pers: p,
        pontos: rosto ? [p.ponto('cabeca'), p.ponto('olhos'), p.ponto('boca')] : null };
    }
    return { pos: this.ponto(nome, pl, cen), raio: cen ? cen.raio(nome) : 0.15, gira: cen && cen.marcas[nome] ? cen.marcas[nome].gira || 0 : 0 };
  }

  // ---------- estado de um ator em t ----------
  _expr(spec, t, pl) {
    const nomeOuObj = (e) => (typeof e === 'string' ? EXPRESSOES[e] || EXPRESSOES.neutro : { ...(EXPRESSOES[e.base] || {}), ...e });
    let atual = nomeOuObj(spec.expr || 'neutro');
    const lista = spec.exprs || spec.transforma || [];
    for (const x of [].concat(lista)) {
      const t0 = this.T(x.em, pl); const dur = x.dur ?? 0.18;
      if (t < t0) break;
      atual = misturaExpr(atual, nomeOuObj(x.expr || x.para), easeDe('io')(clamp((t - t0) / dur)));
    }
    return misturaExpr(atual, atual, 0);
  }
  // nome da expressão que manda em t (o rosto PNG do R6 escolhe as peças pelo nome; objeto { base, olhos, boca } passa inteiro)
  _exprNome(spec, t, pl) {
    let atual = spec.expr || 'normal';
    for (const x of [].concat(spec.exprs || spec.transforma || [])) { const t0 = this.T(x.em, pl); if (t < t0) break; if (t >= t0 + (x.dur ?? 0.18) * 0.5) atual = x.expr || x.para; }
    return atual;
  }
  _pose(spec, t, pl) {
    const pegar = (p) => (typeof p === 'string' ? POSES[p] || POSES.em_pe : p);
    let atual = pegar(spec.pose || 'em_pe');
    for (const a of spec.acoes || []) {
      const t0 = this.T(a.em, pl), dur = a.dur ?? 0.3;
      if (t < t0) break;
      if (!a.pose) continue;
      atual = misturaPose(atual, pegar(a.pose), easeDe(a.ease || 'io')(clamp((t - t0) / dur)));
    }
    return atual;
  }

  _atores(pl, cen, t, faces) {
    const defs = { ...((cen.def && cen.def.atores) || {}) };
    const atores = {};
    for (const [id, s] of Object.entries(defs)) atores[id] = { ...s };
    // o plano manda: pose sem acoes no plano descarta as acoes herdadas da cena (idem expr sem exprs) — senão a linha do
    // tempo da cena (ex.: "todo mundo lê o celular aos 0,4 s") atropela a pose que este plano pediu
    for (const [id, s] of Object.entries(pl.atores || {})) {
      const base = { ...(atores[id] || {}) };
      if (s.pose !== undefined && s.acoes === undefined) delete base.acoes;
      if (s.expr !== undefined && s.exprs === undefined) delete base.exprs;
      atores[id] = { ...base, ...s };
    }
    const vis = new Set();
    this._soRef = [];
    for (const [id, p] of Object.entries(this.elenco)) {
      const s = atores[id];
      const on = s && s.visivel !== false && !(pl.esconder || []).includes(id) && !(s.de !== undefined && t < this.T(s.de, pl)) && !(s.ate !== undefined && t > this.T(s.ate, pl));
      p.raiz.visible = !!on;
      if (!on) continue;
      vis.add(id);
      // posição
      let pos, gira = s.gira, alturaQ;
      // gira com chaves no tempo: [{ t: 'F25', v: 0 }, { t: 'F25+0.7', v: 180, e: 'io' }] (virar no lugar; com trilha, manda no lugar do giro automático)
      if (this._ehChaves(gira)) gira = curva(gira.map((k) => ({ t: this.T(k.t ?? k.em, pl), v: k.v, e: k.e })), t);
      if (s.trilha) {
        const ks = s.trilha.map((k) => ({ t: this.T(k.em, pl), p: this.ponto(k.pos, pl, cen), g: k.gira }));
        let i = 0; while (i < ks.length - 1 && t > ks[i + 1].t) i++;
        const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)];
        const modoTr = s.easeTrilha || (curvaPadrao() === 'spline' ? 'spline' : 'io');
        let dirSpline = null;
        if (modoTr === 'spline' && ks.length > 1) {
          // passa por todos os pontos sem parar em cada um; sai do repouso no 1º e pousa no último (zeraPontas)
          pos = catmull(ks, t, s.trilhaPara !== false);
          const pa = catmull(ks, t - 0.03, s.trilhaPara !== false), pb = catmull(ks, t + 0.03, s.trilhaPara !== false); dirSpline = pb.sub(pa);
        } else {
          const k = b === a ? 1 : easeDe(modoTr)(clamp((t - a.t) / Math.max(1e-3, b.t - a.t)));
          pos = a.p.clone().lerp(b.p, k);
        }
        // distância acumulada para o ciclo de passos
        let dist = 0; for (let j = 0; j < i; j++) dist += ks[j].p.distanceTo(ks[j + 1].p);
        dist += a.p.distanceTo(pos);
        // só "anda" com deslocamento HORIZONTAL de verdade — parado entre duas chaves iguais (esperando) ou subindo escada
        // (só y muda) não liga a pose de locomoção (antes o personagem ficava em pose de corrida parado e subindo a escada)
        let velH = 0; if (b !== a) { const d0 = (dirSpline ? dirSpline.clone().divideScalar(0.06) : b.p.clone().sub(a.p).divideScalar(Math.max(1e-3, b.t - a.t))); d0.y = 0; velH = d0.length(); }
        const andando = b !== a && t > a.t && t < b.t && velH > (s.velMin ?? 0.3);
        const dir = dirSpline && dirSpline.lengthSq() > 1e-8 ? dirSpline : b.p.clone().sub(a.p); dir.y = 0;
        if (gira === undefined) gira = dir.lengthSq() > 1e-6 ? Math.atan2(dir.x, dir.z) / RAD : (a.g ?? 0);
        const tipo = s.andar || 'andar';
        // cfg.passo: { correr: 2.4 } — criatura de perna longa (o passo padrão de 1,25 m faria a perna girar rápido demais)
        // s.passo (ator) manda: perseguição filmada do carro que anda (a distância da trilha é relativa; o passo encurta pra perna girar na velocidade real)
        const passo = s.passo || (p.cfg.passo && p.cfg.passo[tipo]) || (tipo === 'correr' ? 1.25 : tipo === 'rastejar' ? 0.42 : 0.72 * (p.d.coxa + p.d.canela) / 0.66);
        s._ciclo = { tipo, fase: (dist / passo) * Math.PI * 2, vel: andando ? 1 : 0 };
        // andar pedido no plano: a locomoção manda enquanto anda (a pose da cena só volta quando para, ou poseParado)
        // poseAndando: pose de locomoção própria (com ciclo) no lugar do 'correndo' padrão
        if (s.andar) s._poseAuto = andando ? (s.poseAndando || (tipo === 'rastejar' ? 'rastejando' : tipo === 'correr' ? 'correndo' : 'andando')) : (s.poseParado || (tipo === 'rastejar' ? 'rastejando' : s.pose || 'em_pe'));
        else if (andando && !s.pose) s._poseAuto = 'andando';
      } else {
        const m = typeof s.em === 'string' ? cen.marcas[s.em] : null;
        if (typeof s.em === 'string' && !m && !this.elenco[s.em]) throw new Error(`marca "${s.em}" não existe na cena ${cen.nome} (marcas: ${Object.keys(cen.marcas).slice(0, 30).join(', ')}...)`);
        pos = m ? m.pos.clone() : new THREE.Vector3(...(s.em || [0, 0, 0]));
        if (gira === undefined) gira = m ? m.gira || 0 : 0;
        // sentado no assento da marca: pose por nome ('sentado*', 'dirigindo') OU pose objeto com a coxa levantada (coxaE x < -60°)
        // — sem isso a pose objeto deixava o quadril na altura de quem está em pé (o aluno "sentava" 30 cm acima da cadeira)
        const pz = s.pose, poseSentada = typeof pz === 'string' ? /sentad|dirig/.test(pz) : !!(pz && (pz.sentado || (Array.isArray(pz.coxaE) && pz.coxaE[0] < -60)));
        if (m && m.assento !== undefined && poseSentada) alturaQ = m.assento + 0.035;
      }
      if (s.desloca) pos.add(this._vetorChaves(s.desloca, pl, t)); // [dx,dy,dz] ou chaves no tempo (arrastar a cadeira, chegar perto)
      p._gira = gira;
      let pose = this._pose(s._poseAuto ? { ...s, pose: s._poseAuto } : s, t, pl);
      // alturaQuadril também em chaves (ex.: sentado no chão 0,12 → impulso → corpo esticado → agachado)
      const aqS = this._ehChaves(s.alturaQuadril) ? curva(s.alturaQuadril.map((k) => ({ t: this.T(k.t ?? k.em, pl), v: k.v, e: k.e })), t) : s.alturaQuadril;
      const origemOlhar = pos.clone().add(new THREE.Vector3(0, (aqS ?? alturaQ ?? p.alturaQuadril) + p.d.tronco + p.d.pescoco + p.d.R, 0));
      // olhaDesloca: soma um deslocamento ao alvo do olhar (olhar "o celular por cima do ombro de alguém" = cabeça dele + o mesmo
      // deslocamento da mão) — não dependa de adereço como alvo de olhar: ele só existe depois que os atores são posados
      const olhar = s.olha && s.olha !== 'cam' ? this._olhar(s, t, pl, cen, origemOlhar) : null;
      if (olhar && s.olhaDesloca) olhar.add(this._vetorChaves(s.olhaDesloca, pl, t));
      const ik = {};
      for (const lado of ['E', 'D']) {
        const m = s.mao && s.mao[lado]; if (!m) continue;
        const de = m.de !== undefined ? this.T(m.de, pl) : -1e9, ate = m.ate !== undefined ? this.T(m.ate, pl) : 1e9;
        // peso (número ou chaves): solta/retoma a mão aos poucos sem acabar a janela (no chão a mão desce natural)
        const pk = m.peso === undefined ? 1 : this._ehChaves(m.peso) ? clamp(curva(m.peso.map((k) => ({ t: this.T(k.t ?? k.em, pl), v: k.v, e: k.e })), t)) : clamp(m.peso);
        const peso = clamp((t - de) / (m.dur || 0.25)) * (1 - clamp((t - ate) / (m.dur || 0.25))) * pk;
        // alvo e desloca aceitam chaves no tempo: [{ t: '@0.2', v: 'mesa13_D' | [x,y,z] }] (acenar, escrever no quadro, pegar e levantar)
        if (peso > 0) ik[lado] = { alvo: this._pontoChaves(m.alvo, pl, cen, t).add(this._vetorChaves(m.desloca, pl, t)), peso, cotovelo: m.cotovelo ? new THREE.Vector3(...m.cotovelo) : undefined };
      }
      p._ikPeso = { E: ik.E ? ik.E.peso : 0, D: ik.D ? ik.D.peso : 0 }; // quanto cada mão está presa a um alvo agora (cam.maoSolta)
      // rosto: expressão + boca falada + piscar (variante do mesmo personagem — p.ex. a versão monstro — fala com a voz de cfg.fala)
      const expr = this._expr(s, t, pl);
      // fala pode ser lista (o mesmo corpo fala com uma voz e depois com outra)
      let boca = null; for (const f of [].concat(p.cfg.fala || id)) { boca = this.tempo.boca(f, t); if (boca) break; }
      // mola: [{ em, forca (0.12), dur (0.9), freq (2.6 Hz) }] — estica e assenta com amortecimento (corpo inteiro, volume constante)
      let estica = 0;
      for (const m of [].concat(s.estica || [])) {
        const t0 = this.T(m.em, pl), tau = t - t0, dur = m.dur ?? 0.9; if (tau < 0 || tau > dur) continue;
        const fr = m.freq ?? 2.6, amort = 4.2 / dur;
        estica += (m.forca ?? 0.12) * Math.exp(-amort * tau) * Math.sin(2 * Math.PI * fr * tau) * clamp(tau / 0.03) * (1 - clamp((tau - dur * 0.85) / (dur * 0.15)));
      }
      let piscar = 0;
      if (!expr.semPiscar && s.piscar !== false) for (const tp of p.piscadas) { if (Math.abs(t - tp) < 0.09) piscar = Math.max(piscar, 1 - Math.abs(t - tp) / 0.09); }
      const inclina = Array.isArray(s.inclina) ? curva(s.inclina.map((k) => ({ t: this.T(k.em ?? k.t, pl), v: k.v, e: k.e })), t) : s.inclina;
      const garras = Array.isArray(s.garras) ? curva(s.garras.map((k) => ({ t: this.T(k.em ?? k.t, pl), v: k.v, e: k.e })), t) : (s.garras ?? 0);
      // tomba: [x, 0, z] graus ou chaves (o corpo inteiro gira em volta dos pés) · apoio: true | 'quatro' | false
      const tomba = s.tomba ? this._vetorChaves(s.tomba, pl, t).toArray() : null;
      // cabecaEsc: número, [x,y,z] ou chaves (cabeça deformada)
      const cabecaEsc = s.cabecaEsc === undefined ? null : typeof s.cabecaEsc === 'number' ? [s.cabecaEsc, s.cabecaEsc, s.cabecaEsc] : this._vetorChaves(s.cabecaEsc, pl, t).toArray();
      // canais: { nome: número | chaves } livres — resolvidos no tempo e passados em e.canais
      p._spec = s; // antes do aplicar: subclasses leem campos próprios do ator no mesmo quadro
      p.aplicar({ cabecaEsc, pos, gira, pose, alturaQuadril: aqS ?? alturaQ, olharPara: olhar, pesoOlhar: this._ehChaves(s.pesoOlhar) ? curva(s.pesoOlhar.map((k) => ({ t: this.T(k.t ?? k.em, pl), v: k.v, e: k.e })), t) : s.pesoOlhar, ik, ciclo: s._ciclo, treme: s.treme || 0, respira: s.respira ?? 1, expr, piscar, boca, exprNome: this._exprNome(s, t, pl), t, dedos: s.dedos ? Object.fromEntries(Object.entries(s.dedos).map(([lado, v]) => [lado, this._ehChaves(v) ? curva(v.map((c) => ({ t: this.T(c.t ?? c.em, pl), v: c.v, e: c.e })), t) : v])) : s.dedos, inclinaCabeca: inclina, estica, garras, canais: s.canais ? Object.fromEntries(Object.entries(s.canais).map(([k, v]) => [k, this._ehChaves(v) ? curva(v.map((c) => ({ t: this.T(c.t ?? c.em, pl), v: c.v, e: c.e })), t) : v])) : null, desenharRosto: !this._semRosto, tomba, halo: s.halo, apoio: this._ehChaves(s.apoio) ? curva(s.apoio.map((k) => ({ t: this.T(k.t ?? k.em, pl), v: k.v, e: k.e })), t) : s.apoio });
      p._spec = s;
      if (s.soReflexo) { p.raiz.visible = false; this._soRef.push(p.raiz); } // existe só no espelho
    }
    return vis;
  }
  _ehChaves(v) { return Array.isArray(v) && v.length && v[0] && typeof v[0] === 'object' && !Array.isArray(v[0]) && !(v[0] instanceof THREE.Vector3) && ('t' in v[0] || 'em' in v[0]); }
  // ponto com chaves no tempo: cada chave é um nome/ponto; entre chaves interpola em linha reta com easing
  _pontoChaves(a, pl, cen, t) {
    if (!this._ehChaves(a)) return this.ponto(a, pl, cen);
    const ks = a.map((k) => ({ t: this.T(k.t ?? k.em, pl), v: k.v ?? k.para, e: k.e }));
    if (t <= ks[0].t) return this.ponto(ks[0].v, pl, cen);
    if (curvaPadrao() === 'spline' && ks.length > 2 && !ks.some((k) => k.e)) return catmull(ks.map((k) => ({ t: k.t, p: this.ponto(k.v, pl, cen) })), t);
    for (let i = 0; i < ks.length - 1; i++) if (t < ks[i + 1].t) { const k = easeDe(ks[i + 1].e || 'io')(inv(ks[i].t, ks[i + 1].t, t)); return this.ponto(ks[i].v, pl, cen).lerp(this.ponto(ks[i + 1].v, pl, cen), k); }
    return this.ponto(ks[ks.length - 1].v, pl, cen);
  }
  _vetorChaves(d, pl, t) {
    if (!d) return new THREE.Vector3();
    if (!this._ehChaves(d)) return new THREE.Vector3(...d);
    return new THREE.Vector3(...curva(d.map((k) => ({ t: this.T(k.t ?? k.em, pl), v: k.v, e: k.e })), t));
  }
  // legendas visíveis em t: some com meta.semLegenda (['F12', ...]) e com plano.semLegenda (true | ['desconhecido', 'F23'])
  // — p.ex. quando o próprio celular já mostra o texto na tela
  _blocosEm(t, pl) {
    const semM = new Set([].concat((this.P.meta || {}).semLegenda || []).map(String));
    const sp = pl && pl.semLegenda;
    return this.blocos.filter((b) => t >= b.ini && t < b.fim && !semM.has('F' + b.fala.id) && !(sp === true || (Array.isArray(sp) && (sp.includes(b.quem) || sp.includes('F' + b.fala.id)))));
  }

  // olhar com troca de alvo: gira a DIREÇÃO em arco em volta da cabeça (velocidade angular constante, curva 'suave'),
  // em vez de arrastar o ponto em linha reta — alvos a distâncias diferentes não fazem a cabeça acelerar e "estalar"
  _olhar(s, t, pl, cen, origem) {
    if (Array.isArray(s.olha) && s.olha.length && typeof s.olha[0] === 'object' && !Array.isArray(s.olha[0])) {
      let a = s.olha[0], prev = null;
      for (let i = 0; i < s.olha.length; i++) { const ti = this.T(s.olha[i].em ?? '@0', pl); if (t >= ti) { prev = s.olha[i - 1] || null; a = s.olha[i]; } }
      const pa = this.ponto(a.para, pl, cen); if (!prev) return pa;
      const pb = this.ponto(prev.para, pl, cen); const k = easeDe(a.e || 'suave')(clamp((t - this.T(a.em, pl)) / (a.dur || 0.45)));
      return arcoOlhar(pb, pa, k, origem);
    }
    return this.ponto(s.olha, pl, cen);
  }

  _props(pl, cen, t) {
    // adereços nas mãos (posicionados em mundo a cada quadro)
    const vivos = new Set();
    for (const [id, p] of Object.entries(this.elenco)) {
      if (!p.raiz.visible || !p._spec || !p._spec.segura) continue;
      for (const [lado, tipoK] of Object.entries(p._spec.segura)) {
        // segura com chaves no tempo (o adereço só aparece na mão depois que ele agarra): [{ t, v: 'lanterna' | false }]
        let tipo = tipoK; if (this._ehChaves(tipoK)) { tipo = false; for (const k of tipoK) if (t >= this.T(k.t ?? k.em, pl)) tipo = k.v; }
        if (!tipo) continue;
        const nome = `${id}_${lado}_${tipo}`; vivos.add(nome);
        if (!this.props[nome]) { const fab = ADERECOS[tipo]; if (!fab) throw new Error(`adereço desconhecido: ${tipo}`); const o = fab(cen, (p._spec.seguraOp || {})[tipo] || {}); this.cena.add(o); this.props[nome] = o; o.userData.tipo = tipo; if (o.userData.tela && !cen.telas.includes(o.userData.tela)) cen.telas.push(o.userData.tela); }
        const o = this.props[nome]; o.visible = true;
        const mao = p.ponto('mao' + lado);
        o.position.copy(mao);
        if (tipo.startsWith('celular')) { // a tela olha para quem segura — ou para miraCelular (mostrar a tela pra alguém, por cima do ombro)
          const mira = p._spec.miraCelular || ((p._spec.seguraOp || {})[tipo] || {}).mira;
          o.lookAt(mira ? this.ponto(mira, pl, cen) : p.ponto('olhos'));
          if (p._spec.giraCelular) o.rotateZ(p._spec.giraCelular * RAD);
        }
        else if (tipo === 'lanterna' || o.userData.lanterna) { const alvo = p._spec.mira ? this._pontoChaves(p._spec.mira, pl, cen, t) : p.ponto('olhos').add(new THREE.Vector3(0, -0.1, 2).applyAxisAngle(new THREE.Vector3(0, 1, 0), (p._gira || 0) * RAD)); o.lookAt(alvo); this._lanterna(cen, nome, o, alvo, p._spec.lanternaForca ?? 1, p._spec.lanternaOp); }
        else if (tipo === 'revolver' || o.userData.aponta) { // cano na direção da mira (chaves no tempo) ou do antebraço; cabo pra baixo (qualquer adereço com userData.aponta)
          const alvo = p._spec.miraArma ? this._pontoChaves(p._spec.miraArma, pl, cen, t) : mao.clone().add(mao.clone().sub(p.ponto('antebraco' + lado)).normalize());
          o.lookAt(alvo);
        }
        else { o.quaternion.copy(p.J['mao' + lado].getWorldQuaternion(new THREE.Quaternion())); }
      }
    }
    // adereço fora de cena: a lanterna dele apaga E fica apagada (zerar o estadoLuz; senão o luzes.aplicar logo depois religava
    // com a última força — facho fantasma nos planos seguintes, estouro de texturas do shader e luz diferente entre as metades do render paralelo)
    for (const [n, o] of Object.entries(this.props)) if (!vivos.has(n)) { o.visible = false; if (this._lanternas && this._lanternas[n]) { cen.luzes.nivel(this._lanternas[n], 0); cen.estadoLuz[this._lanternas[n]] = 0; } }
  }
  _lanterna(cen, nome, o, alvo, forca, op = {}) {
    this._lanternas = this._lanternas || {};
    const ln = 'lanterna_' + nome;
    // lanternaOp (no ator): { ang, coneComp, conePorc, forca, cor } — a lanterna da viatura alcança o telhado
    if (!cen.luzes.get(ln)) cen.luzes.spot({ nome: ln, cor: op.cor || '#fff3d6', forca: op.forca ?? 7, ang: op.ang ?? 17, pen: op.pen ?? 0.55, gobo: 'lanterna', cone: true, coneComp: op.coneComp ?? 5, conePorc: op.conePorc ?? 0.5, sombra: true, mapa: 1024 });
    this._lanternas[nome] = ln;
    { const o = cen.luzes.get(ln); if (o && op && op.conePorc !== undefined) o.op.conePorc = op.conePorc; }
    const ponta = o.localToWorld((o.userData.ponta || new THREE.Vector3(0, 0, 0.13)).clone()); // arma com lanterna na ponta do cano
    cen.luzes.apontar(ln, ponta, alvo); cen.estadoLuz[ln] = forca;
  }

  // ---------- estado completo da cena em t (chamado por amostra) ----------
  montar(t, op = {}) {
    // op.pl: as amostras do motion blur ficam no plano do centro do quadro (antes, um corte entre amostras misturava os dois
    // planos num quadro "fantasma")
    const pl = op.pl || this.planoEm(t); const cen = this.cenarios[pl.cena];
    if (!cen) throw new Error(`plano ${pl.id}: cena "${pl.cena}" não existe`);
    for (const c of Object.values(this.cenarios)) c.grupo.visible = c === cen;
    this.cena.userData.fundo = cen.fundo;
    this.cena.fog = cen.fog || null;
    // estado do cenário: valores fixos ou chaves no tempo [{ t: 'F3:porta' | '@0.4', v }] (número/vetor interpola; texto troca na chave)
    const est = {};
    for (const [k, v] of Object.entries({ ...(cen.def.estado || {}), ...(pl.estado || {}) })) {
      if (Array.isArray(v) && v.length && v[0] && typeof v[0] === 'object' && !Array.isArray(v[0]) && ('t' in v[0] || 'em' in v[0])) {
        const ks = v.map((c) => ({ t: this.T(c.t ?? c.em, pl), v: c.v, e: c.e }));
        if (typeof ks[0].v === 'string' || typeof ks[0].v === 'boolean') { let r = ks[0].v; for (const c of ks) if (t >= c.t) r = c.v; est[k] = r; }
        else est[k] = curva(ks, t);
      } else est[k] = v;
    }
    // objetos animados: todo quadro volta ao estado de origem antes de aplicar o plano (render puro de t, em qualquer ordem ou em paralelo)
    this._objBase = this._objBase || new Map();
    for (const [o, b] of this._objBase) { o.position.copy(b.pos); o.rotation.copy(b.rot); o.visible = b.vis; if (o.userData.puxar) o.userData.puxar(0); if (o.userData.abrir) o.userData.abrir(0); }
    cen.atualizar(t, est);
    // ocultar: objetos do cenário fora deste plano (a "parede falsa" da animação para câmeras impossíveis)
    for (const o of this._ocultosPl || []) o.visible = true;
    this._ocultosPl = (pl.ocultar || []).map((n) => { const o = cen.objetos[n]; if (!o) throw new Error(`ocultar: objeto "${n}" não existe na cena ${cen.nome}`); o.visible = false; return o; });
    // objetos animados: os da cena (tempo absoluto, valem em todos os planos — a carteira que foi arrastada continua lá) + os do plano
    for (const [nome, a] of Object.entries({ ...((cen.def && cen.def.objetos) || {}), ...(pl.objetos || {}) })) {
      const o = cen.objetos[nome]; if (!o) throw new Error(`objeto "${nome}" não existe na cena ${cen.nome}`);
      if (!this._objBase.has(o)) this._objBase.set(o, { pos: o.position.clone(), rot: o.rotation.clone(), vis: o.visible });
      for (const [k, chaves] of Object.entries(a)) {
        // chaves no tempo [{ t, v }] ou valor fixo ([x,y,z], número, booleano)
        const v = this._ehChaves(chaves) ? curva(chaves.map((c) => ({ t: this.T(c.t ?? c.em, pl), v: c.v, e: c.e })), t) : (typeof chaves === 'boolean' ? +chaves : chaves);
        if (k === 'puxar' && o.userData.puxar) o.userData.puxar(v);
        else if (k === 'abrir' && o.userData.abrir) o.userData.abrir(v);
        else if (k === 'visivel') o.visible = v > 0.5;
        else if (k === 'pos') o.position.set(...v); else if (k === 'rot') o.rotation.set(...v.map((x) => x * RAD));
        else if (k === 'desloca') o.position.copy(this._objBase.get(o).pos).add(new THREE.Vector3(...v)); // relativo à posição original
        else if (k === 'gira') o.rotation.copy(this._objBase.get(o).rot), o.rotateY(v * RAD);
      }
    }
    // atores (1ª passada), câmera, atores que olham pra câmera (2ª passada)
    this._semRosto = !!op.semRosto;
    const vis = this._atores(pl, cen, t);
    this._props(pl, cen, t); // adereços já na mão ANTES da câmera: um plano pode mirar o celular que alguém segura
    const ctx = { tempo: this.tempo, ini: pl.ini, dur: pl.dur, colisores: cen.colisores, cena: cen, semente: hashStr(pl.id || String(pl._i)) % 997, chave: 'p' + pl._i,
      alvo: (n, parte) => this.alvoCam(n, parte, pl, cen), ponto: (n) => this.ponto(n, pl, cen) };
    const camPl = pl.cam || { tipo: 'livre', pos: [0, 1.5, 3], olha: [0, 1.2, 0] };
    let rc = this.diretor.resolver(camPl, t, ctx);
    this.diretor.aplicar(this.camera, rc);
    // quem olha pra câmera: vira a cabeça, reenquadra com a cabeça já virada e vira de novo (2 voltas convergem)
    const olhamCam = Object.entries(this.elenco).filter(([, p]) => p.raiz.visible && p._spec && p._spec.olha === 'cam').map(([id]) => id);
    if (olhamCam.length) for (let volta = 0; volta < 2; volta++) {
      const at = { ...(pl.atores || {}) };
      for (const id of olhamCam) at[id] = { ...(at[id] || {}), olha: this.camera.position.clone() };
      this._atores({ ...pl, atores: at }, cen, t);
      rc = this.diretor.resolver(camPl, t, ctx); this.diretor.aplicar(this.camera, rc);
    }
    if (olhamCam.length) { const at = { ...(pl.atores || {}) }; for (const id of olhamCam) at[id] = { ...(at[id] || {}), olha: this.camera.position.clone() }; this._atores({ ...pl, atores: at }, cen, t); }
    // POV: esconde a cabeça de quem está "sendo" a câmera
    for (const p of Object.values(this.elenco)) { const pov = rc.pov === p.id; p.J.cabeca.visible = !pov; p.J.pescoco.children.forEach((c) => { if (c !== p.J.cabeca) c.visible = !pov; }); if (p._capuz) p._capuz.visible = !pov; }
    // cam.corpo:false — no POV some o corpo inteiro de quem é a câmera (virar pra trás sem o próprio ombro/capuz tapar a vista);
    // o ator continua posado (a câmera sai dos olhos dele), então o render em paralelo segue determinístico
    if (rc.pov && camPl.corpo === false && this.elenco[rc.pov]) this.elenco[rc.pov].raiz.visible = false;
    // cam.corpo:'bracos' (POV de jogo): de quem é a câmera só aparecem braços e mãos — olhar pra baixo não mostra
    // o próprio ombro por dentro nem o buraco do pescoço (defeito da v1). Estado refeito todo quadro (render puro de t).
    for (const p of Object.values(this.elenco)) {
      const quer = rc.pov === p.id && camPl.corpo === 'bracos';
      if (!p._naoBracos) {
        const bracos = new Set(); for (const sd of ['E', 'D']) for (const n of ['antebraco', 'mao']) if (p.J[n + sd]) bracos.add(p.J[n + sd]); // só antebraço e mão (o braço visto pelo ombro virava toco)
        p._naoBracos = []; p.raiz.traverse((o) => { if (!o.isMesh) return; let j = o.parent, ok = false; while (j && j !== p.raiz) { if (bracos.has(j)) { ok = true; break; } j = j.parent; } if (!ok) { o.userData._v0 = o.visible; p._naoBracos.push(o); } });
      }
      if (quer !== !!p._bracos) { for (const o of p._naoBracos) o.visible = quer ? false : (o.userData._v0 ?? true); p._bracos = quer; }
      // braço de cima só com o cotovelo acima do ombro (mão no alto: sem ele o antebraço virava "pau solto" com a ponta do cotovelo
      // em quadro); com o braço à frente ou baixo ele fica escondido (visto do ombro virava toco)
      if (quer) {
        if (!p._bracoCima) { p._bracoCima = {}; for (const sd of ['E', 'D']) { const B = p.J['braco' + sd], A = p.J['antebraco' + sd]; p._bracoCima[sd] = []; if (B) B.traverse((o) => { if (!o.isMesh) return; let j = o.parent; while (j && j !== B && j !== A) j = j.parent; if (j === B) p._bracoCima[sd].push(o); }); } }
        // cam.maoSolta:'esconde': no POV só aparece a mão que está tocando ou segurando algo (IK ligado). Solta, o braço
        // pendurado com a lente aberta olhando pra baixo virava mão boiando na borda do quadro.
        const esconde = camPl.maoSolta === 'esconde';
        if (esconde && !p._antebracoMalhas) { p._antebracoMalhas = {}; for (const sd of ['E', 'D']) { const A = p.J['antebraco' + sd]; p._antebracoMalhas[sd] = []; if (A) A.traverse((o) => { if (o.isMesh) p._antebracoMalhas[sd].push(o); }); } }
        for (const sd of ['E', 'D']) {
          const solta = esconde && ((p._ikPeso || {})[sd] || 0) <= 0.02;
          if (p._antebracoMalhas) for (const o of p._antebracoMalhas[sd]) o.visible = !solta;
          const B = p.J['braco' + sd], A = p.J['antebraco' + sd]; if (!B || !A) continue; const yo = new THREE.Vector3().setFromMatrixPosition(B.matrixWorld).y, yc = new THREE.Vector3().setFromMatrixPosition(A.matrixWorld).y; const ve = !solta && yc - yo > (camPl.bracoCima ?? 0.06); for (const o of p._bracoCima[sd]) o.visible = ve;
        }
      } else if (p._antebracoMalhas) for (const sd of ['E', 'D']) for (const o of p._antebracoMalhas[sd]) o.visible = true;
    }
    this._props(pl, cen, t);
    // quem aparece de fato no quadro (para a etiqueta de quem fala fora de quadro)
    const naTela = new Set();
    for (const id of vis) { const p = this.elenco[id]; if (rc.pov === id || !p.raiz.visible) continue; const c = p.ponto('cabeca'); if (this.camera.worldToLocal(c.clone()).z > 0) continue; const v = c.clone().project(this.camera); if (Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02) { naTela.add(id); if (p.cfg.fala) for (const f of [].concat(p.cfg.fala)) naTela.add(f); } }
    // luzes: base da cena + regras (cena, plano)
    const regras = [...cen.regrasLuz, ...((cen.def.luz || []).map((r) => this._regra(r, pl))), ...((pl.luz || []).map((r) => this._regra(r, pl)))];
    const base = { ...cen.estadoLuz, ...((cen.def.luzes) || {}), ...(pl.luzes || {}) };
    // luz de rosto: key suave que acompanha o sujeito do plano (rosto sempre legível); luzRosto:false desliga
    const lr = pl.luzRosto === false || (cen.def.luzRosto === false && !pl.luzRosto) ? null : { ...(cen.def.luzRosto || {}), ...(pl.luzRosto || {}) };
    if (lr && rc.sujeito && (rc.tipo !== 'pov' || pl.luzRosto)) { // no POV só quando o plano pede (ilumina quem a câmera olha)
      if (!cen.luzes.get('rosto')) cen.luzes.spot({ nome: 'rosto', cor: '#ffe6cc', forca: 1, ang: 16, pen: 0.85, sombra: false, poeira: false });
      const o = cen.luzes.get('rosto'); const S = rc.sujeito;
      const dir = this.camera.position.clone().sub(S); dir.y = 0; dir.normalize();
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (lr.lado ?? 38) * RAD); dir.y = Math.tan((lr.alt ?? 28) * RAD); dir.normalize();
      const dist = lr.dist ?? 1.3;
      cen.luzes.apontar('rosto', S.clone().addScaledVector(dir, dist), S);
      o.luz.color.set(lr.cor || cen.corRosto || '#ffe2c6'); o.luz.distance = dist * 1.9;
      base.rosto = (2.4 * dist * dist * (lr.forca ?? 0.7)) / 20;
    } else if (cen.luzes.get('rosto')) base.rosto = 0;
    cen.luzes.aplicar(t, regras, base);
    // efeitos
    if (cen.poeira) cen.poeira.atualizar([...cen.luzes.lista.values()].filter((o) => o.tipo === 'spot'));
    const em = this.respiros.filter((r) => t >= r.t0 && t < r.t0 + 1.6 && this.elenco[r.quem] && this.elenco[r.quem].raiz.visible).map((r) => { const p = this.elenco[r.quem]; return { t0: r.t0, pos: p.ponto('boca'), dir: new THREE.Vector3(0, 0.15, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), (p._gira || 0) * RAD).normalize(), forca: r.forca }; });
    this.respiro.atualizar(em, t);
    if (cen.chuva) cen.chuva.obj.position.copy(this.camera.position).add(new THREE.Vector3(0, -2, 0));
    // traço / cor / foco
    const N = this.nucleo;
    Object.assign(N.traco, { larg: 1.6, largPers: 2.6, forca: 1, mistura: 0.55, limProf: 0.06, limNorm: 0.42, nevoa: 0 }, cen.tracoPadrao || {}, cen.def.traco || {}, pl.traco || {});
    const cor = { expo: 1.0, contraste: 1.06, sat: 1.0, vinheta: 0.38, aberr: 0, flash: 0, preto: 0, tint: 0.2, sombra: '#5566dd', luz: '#ffd29e', ...(cen.corPadrao || {}), ...(cen.def.cor || {}), ...(pl.cor || {}) };
    N.cor.expo = cor.expo; N.cor.contraste = cor.contraste; N.cor.sat = cor.sat; N.cor.vinheta = cor.vinheta; N.cor.tint = cor.tint; N.cor.sombra.set(cor.sombra); N.cor.luz.set(cor.luz);
    const f = this._fx(pl, t, cor.aberr || 0);
    N.cor.expo *= f.expoMul;
    N.cor.flash = f.flash; N.cor.flashCor.set(f.flashCor); N.cor.preto = f.preto; N.cor.aberr = f.aberr; N.cor.vhs = f.vhs;
    N.cor.peixe = (pl.fx && pl.fx.peixe !== undefined) ? pl.fx.peixe : ((this.P.meta && this.P.meta.olhoPeixe) || 0);
    N.brilho.forca = (cen.def.brilho ?? 0.6) * (pl.brilho ?? 1);
    // foco físico: abertura 0..1 → f/1.4 (1) ... f/5.6 (0.25); CoC(px) = K·|1/d − 1/z|
    N.foco.ativo = rc.abertura > 0.01; N.foco.dist = Math.max(0.15, rc.foco || 3); N.foco.frente = rc.tipo === 'ombro' || rc.tipo === 'pov';
    { const fmm = 18 / Math.tan((this.camera.fov * RAD) / 2); const fN = 1.4 / Math.max(0.05, rc.abertura); N.foco.K = ((fmm / fN) / 1000) * (fmm / 1000) / 0.036 * this.nucleo.H; N.foco.abertura = rc.abertura; }
    if (N.cine) N.cine.cena(this.cena, cen, pl, this.camera);
    this._ultimo = { pl, cen, rc, vis, naTela };
    return this._ultimo;
  }
  _regra(r, pl) {
    const o = { ...r };
    for (const k of ['de', 'ate']) if (o[k] !== undefined) o[k] = this.T(o[k], pl);
    return o;
  }
  // efeitos de cor do plano em t: flash, preto, aberração, fita VHS (fx.vhs: número ou chaves [{ t, v }]) e multiplicador de exposição
  _fx(pl, t, aberr0 = 0) {
    let flash = 0, flashCor = '#ffffff', preto = 0, aberr = aberr0, vhs = 0, expoMul = 1;
    const fx = pl.fx || {};
    for (const f of [].concat(fx.flash || [])) { const t0 = this.T(f.em, pl); const k = pulso(t, t0, 0.0, f.dur || 0.14) * (f.forca ?? 0.85); if (k > flash) { flash = k; flashCor = f.cor || '#ffffff'; } }
    for (const f of [].concat(fx.preto || [])) { const a = this.T(f.de, pl), b = this.T(f.ate, pl), e = f.entra ?? 0.12; preto = Math.max(preto, t < a ? clamp(1 - (a - t) / e) * 0 : t > b ? 1 - clamp((t - b) / e) : clamp((t - a) / e)); }
    for (const f of [].concat(fx.aberr || [])) { const t0 = this.T(f.em, pl); aberr = Math.max(aberr, pulso(t, t0, 0.01, f.dur || 0.3) * (f.forca ?? 0.012)); }
    if (fx.expo) expoMul = Array.isArray(fx.expo) ? curva(fx.expo.map((k) => ({ t: this.T(k.t, pl), v: k.v })), t) : fx.expo;
    if (fx.vhs) vhs = typeof fx.vhs === 'number' ? fx.vhs : (curva(fx.vhs.map((k) => ({ t: this.T(k.t ?? k.em, pl), v: k.v, e: k.e })), t) || 0);
    return { flash, flashCor, preto, aberr, vhs, expoMul };
  }
  // eco: o plano mostra OUTRO trecho do próprio episódio — eco: { de, ate, ease } mapeia o tempo do plano para [de → ate].
  // ate antes de de = de trás pra frente (o rebobinar com os momentos que ainda vão acontecer); trecho curto num plano longo = câmera lenta.
  // atores, câmera, estado e luz vêm do plano que existe no instante mapeado; legenda, cartões, pálpebra e efeitos de cor são do plano real.
  _ecoMapa(pl) {
    const a = this.T(pl.eco.de, pl), b = this.T(pl.eco.ate, pl), e = easeDe(pl.eco.ease || 'lin');
    return (ts) => a + (b - a) * e(clamp((ts - pl.ini) / Math.max(1e-3, pl.dur)));
  }

  // ---------- quadro ----------
  renderFrame(t, op = {}) {
    const dt = 1 / this.fps;
    const plR = this.planoEm(t);
    const eco = plR.eco ? this._ecoMapa(plR) : null;
    const src = eco ? this.planoEm(eco(t)) : null;
    const monta = (ts, o = {}) => {
      if (!eco) return this.montar(ts, o);
      const r = this.montar(eco(ts), { ...o, pl: src });
      const f = this._fx(plR, ts, 0), N = this.nucleo;
      N.cor.flash = f.flash; N.cor.flashCor.set(f.flashCor); N.cor.preto = f.preto; N.cor.aberr = f.aberr; N.cor.vhs = f.vhs; N.cor.expo *= f.expoMul;
      return r;
    };
    const m = monta(t, op);
    const plL = eco ? plR : m.pl; // o plano que manda na camada 2D
    // camada 2D
    const blocos = op.capa ? [] : this._blocosEm(t, plL);
    const cartoes = op.capa ? (op.capa.limpa ? [] : [{ tipo: 'capa', ini: -1, fim: 1e9, ...op.capa }]) : this.cartoes.filter((c) => t >= c.ini && t <= c.fim && !(plL.semHud && c.tipo === 'hud'));
    const fx = plL.fx || {};
    let palp = 0;
    if (fx.palpebra) palp = curva(fx.palpebra.map((k) => ({ t: this.T(k.t ?? k.em, plL), v: k.v })), t) || 0;
    let bino = 0; // binóculo (máscara de dois círculos; 1 = no rosto, caindo pra 0 = abaixa e sai pela parte de baixo)
    if (fx.binoculo) bino = curva(fx.binoculo.map((k) => ({ t: this.T(k.t ?? k.em, plL), v: k.v, e: k.e })), t) || 0;
    if (!eco && m.rc.tipo === 'pov' && m.pl.cam.piscar !== false) { const pov = this.elenco[m.rc.pov]; if (pov) for (const tp of pov.piscadas) if (Math.abs(t - tp) < 0.08) palp = Math.max(palp, 1 - Math.abs(t - tp) / 0.08); }
    const caixasSujeito = op.debug ? this._caixasSujeito(m) : [];
    const visLeg = new Set(m.naTela); if (m.rc.pov) visLeg.add(m.rc.pov);
    this.tela.desenhar({ t, blocos, elenco: this.P.elenco, visiveis: visLeg, cartoes, palpebra: palp, binoculo: op.capa ? 0 : bino, debug: !!op.debug, caixasSujeito, plano: plR.id, legendaLigada: (this.P.meta || {}).legenda !== false, corDestaque: (this.P.meta || {}).corDestaque });
    // espelhos visíveis
    for (const e of m.cen.espelhos) if (e.visivelPara(this.camera)) { const esconder = Object.values(this.elenco).filter((p) => p.raiz.visible && p._spec && p._spec.naoReflete).map((p) => p.raiz); e.renderizar(this.cena, this.camera, esconder, this._soRef || []); }
    // amostras: adapta ao movimento (no eco: fixo, o rebobinar já borra pela fita)
    let N = op.amostras ?? this.amostrasBase;
    if (op.rapido) N = 1;
    else if (eco) N = plR.eco.amostras ?? 3;
    else {
      const px = this._movimentoPx(t, dt * 0.5, m.pl);
      if (px > 6) N = Math.min(op.maxAmostras || (this.P.meta && this.P.meta.maxAmostras) || 14, Math.max(N, Math.ceil(px / 5)));
    }
    const ob = (this.P.meta && this.P.meta.obturador) ?? 0.5;
    // cada amostra remonta a cena no seu instante (o rosto só é redesenhado no centro do quadro)
    this.nucleo.quadro(this.cena, this.camera, { t, amostras: N, obturador: ob * dt, atualizar: (ts) => monta(ts, { semRosto: Math.abs(ts - t) > 1e-6, pl: m.pl }) });

    return { plano: plR.id, amostras: N };
  }
  // quanto a imagem anda (px) no meio quadro: sujeito na tela + giro de câmera (pontos fixos no mundo)
  _movimentoPx(t, h, pl) {
    this.montar(t - h, { semRosto: true, pl }); const s0 = (this._ultimo.rc.sujeito || this._ultimo.rc.alvo).clone(); const w0 = [this.camera.localToWorld(new THREE.Vector3(0, 0, -2)), this.camera.localToWorld(new THREE.Vector3(0.5, 0.8, -2))];
    const c0 = this.camera.clone();
    this.montar(t + h, { semRosto: true, pl }); const c1 = this.camera.clone();
    let mx = 0;
    for (const w of [...w0, s0]) { const p0 = w.clone().project(c0), p1 = w.clone().project(c1); mx = Math.max(mx, Math.hypot((p1.x - p0.x) * 540, (p1.y - p0.y) * 960)); }
    return mx;
  }

  // caixa do ROSTO que importa (sobrancelhas, olhos e boca) — é ela que não pode ficar sob a interface do TikTok
  _caixasSujeito(m) {
    const out = [];
    for (const id of m.vis) {
      const p = this.elenco[id]; if (!p.J.cabeca.visible || !p.raiz.visible) continue;
      const c = p.ponto('cabeca'); if (this.camera.worldToLocal(c.clone()).z > 0) continue;
      const b = this._projEsfera(c, p.raioCabeca()); if (!b) continue;
      const pr = (v) => { const q = v.clone().project(this.camera); return [(q.x + 1) * 540, (1 - q.y) * 960]; };
      const [ox, oy] = pr(p.ponto('olhos')), [, by] = pr(p.ponto('boca'));
      const r = b.r;
      const rosto = { x0: ox - 0.56 * r, x1: ox + 0.56 * r, y0: Math.min(oy, by) - 0.42 * r, y1: Math.max(oy, by) + 0.18 * r };
      const sujeito = m.rc.sujeitoNome ? m.rc.sujeitoNome === id : (m.rc.sujeito && m.rc.sujeito.distanceTo(c) < 0.12);
      const f = dentroSafe(rosto);
      out.push({ ...rosto, cx: b.cx, cy: b.cy, r, nome: id, ok: !sujeito || f.length === 0, foraSafe: f, sujeito });
    }
    return out;
  }
  _projEsfera(c, R) {
    const v = c.clone().project(this.camera); if (v.z > 1) return null;
    const d = this.camera.position.distanceTo(c); const r = (R / (d * Math.tan((this.camera.fov * RAD) / 2))) * 960;
    const x = (v.x + 1) * 540, y = (1 - v.y) * 960;
    return { x0: x - r, x1: x + r, y0: y - r, y1: y + r, cx: x, cy: y, r };
  }

  // informações para a checagem (sem renderizar)
  info(t) {
    const m = this.montar(t);
    const sujeitos = this._caixasSujeito(m);
    // oclusão do rosto do sujeito (colisores entre câmera e cabeça)
    for (const s of sujeitos) { const p = this.elenco[s.nome]; const blo = m.cen.colisores.bloqueio(this.camera.position, p.ponto('olhos')); s.tapado = blo ? blo.nome : null; }
    const blocos = this._blocosEm(t, m.pl);
    const cartoes = this.cartoes.filter((c) => t >= c.ini && t <= c.fim && !(m.pl.semHud && c.tipo === 'hud'));
    this.tela.desenhar({ t, blocos, elenco: this.P.elenco, visiveis: m.naTela, cartoes, palpebra: 0, debug: false, caixasSujeito: [], plano: m.pl.id });
    const caixas = this.tela.caixas.map((b) => ({ ...b, fora: dentroSafe(b) }));
    const camDentro = m.cen.colisores.dentro(this.camera.position);
    return { t, plano: m.pl.id, cena: m.cen.nome, cam: { tipo: m.rc.tipo, pos: this.camera.position.toArray().map((x) => +x.toFixed(3)), fov: +this.camera.fov.toFixed(2), avisos: m.rc.avisos || [] }, camDentro: camDentro ? camDentro.userData.nome : null, sujeitos, caixas, visiveis: [...m.vis] };
  }
}

// pescoço: para cada ator visível, giro da cabeça em relação ao peito (graus) e velocidade angular da cabeça entre t e t+1/fps
// (graus por quadro). checar.cjs acusa estalo (velocidade alta) e pescoço preso no limite.
Motor.prototype.pescoco = function (t) {
  const ang = (q) => (2 * Math.acos(Math.min(1, Math.abs(q.w)))) / RAD;
  const ler = () => { const out = {}; for (const [id, p] of Object.entries(this.elenco)) { if (!p.raiz.visible || !p.J.cabeca.visible) continue; const qc = p.J.cabeca.getWorldQuaternion(new THREE.Quaternion()), qp = p.J.peito.getWorldQuaternion(new THREE.Quaternion()); const qr = qp.clone().invert().multiply(qc); out[id] = { qr, rel: ang(qr), olhar: p.ultimoOlhar || null, plano: this._ultimo.pl.id }; } return out; };
  this.montar(t, { semRosto: true }); const a = ler();
  this.montar(t + 1 / this.fps, { semRosto: true }); const b = ler();
  const r = [];
  // vel = quanto o pescoço (cabeça em relação ao peito) girou em 1 quadro — o "estalo" que quebra a animação
  for (const [id, x] of Object.entries(a)) { const y = b[id]; if (!y || x.plano !== y.plano) continue; const vel = ang(x.qr.clone().invert().multiply(y.qr)); r.push({ id, rel: +x.rel.toFixed(1), vel: +vel.toFixed(2), yaw: x.olhar ? +x.olhar.yaw.toFixed(1) : null, pedido: x.olhar ? +x.olhar.pedido.toFixed(1) : null, plano: x.plano }); }
  return r;
};

// deixas de som resolvidas no tempo (sons.cjs grava em audio/sons.json; som.py mixa)
Motor.prototype.sons = function () {
  const cues = [], camas = [], silencios = [];
  const auto = (this.P.meta || {}).somAuto !== false;
  for (const pl of this.planos) {
    const T = (a) => this.T(a, pl);
    for (const s of pl.sons || []) cues.push({ t: T(s.em ?? '@0'), cat: s.cat, arq: s.arq, vol: s.vol ?? 1, dur: s.dur, pan: s.pan ?? 0, plano: pl.id });
    const cam = pl.cam || {};
    if (auto) {
      if (cam.chicote) cues.push({ t: pl.ini - 0.08, cat: 'whoosh', vol: 0.75, plano: pl.id, auto: true });
      // soco de zoom sutil (k < 0.12) não ganha sub-grave: ênfase demais achata as batidas que importam
      for (const sc of [].concat(cam.soco || [])) if (sc.som !== false && (sc.k ?? 0.18) >= 0.12) cues.push({ t: T(sc.em), cat: 'impacto_grave', vol: 0.9, plano: pl.id, auto: true });
      for (const tr of [].concat(cam.tremor || [])) if (tr.som !== false) cues.push({ t: T(tr.em), cat: 'impacto', vol: 0.75 * (tr.forca || 1), plano: pl.id, auto: true });
      for (const f of [].concat((pl.fx || {}).flash || [])) if (f.som !== false) cues.push({ t: T(f.em), cat: 'stinger', vol: 0.9, plano: pl.id, auto: true });
      for (const a of Object.values(pl.atores || {})) for (const x of [].concat(a.exprs || a.transforma || [])) { const e = x.expr || x.para; if (x.som !== false && ['vazio', 'possuido', 'monstro', 'grito'].includes(e)) cues.push({ t: T(x.em), cat: 'stinger', vol: 1, plano: pl.id, auto: true }); }
      for (const [nome, a] of Object.entries(pl.objetos || {})) if (a.puxar) cues.push({ t: T(a.puxar[a.puxar.length - 1].t ?? a.puxar[a.puxar.length - 1].em), cat: 'alavanca', vol: 0.9, plano: pl.id, auto: true });
    }
    for (const s of [].concat((pl.fx || {}).silencio || [])) silencios.push({ de: T(s.de), ate: T(s.ate), manterDeixas: !!s.manterDeixas }); // manterDeixas: só as camas somem (a respiração fica no vácuo)
  }
  if (auto) {
    // cronômetro do HUD com tique: 0.2 (volume) — um tique por segundo enquanto corre. tiqueArq: UM tique curto
    // (os arquivos 'tique' do acervo são loops de 20–30 s; sem tiqueArq corta em 0,2 s)
    for (const c of this.cartoes) if (c.tipo === 'hud' && c.cronometro && c.tique) { const fim = c.congela != null ? Math.min(c.fim, c.congela) : c.fim; for (let t = c.ini + 1; t < fim - 0.05; t += 1) cues.push({ t: +t.toFixed(3), cat: 'tique', arq: c.tiqueArq, dur: c.tiqueArq ? undefined : 0.2, vol: c.tique, auto: true }); }
    for (const c of this.cartoes) { if (c.tipo === 'regra') cues.push({ t: c.ini, cat: 'regra', vol: 0.7, auto: true }); if (c.tipo === 'hora') cues.push({ t: c.ini, cat: 'relogio', vol: 0.55, auto: true }); if (c.tipo === 'contagem') cues.push({ t: c.ini, cat: 'tique', vol: 0.8, auto: true }); if (c.tipo === 'escolha') cues.push({ t: c.ini, cat: 'stinger', vol: 0.7, auto: true }); }
    for (const r of this.respiros) cues.push({ t: r.t0, cat: 'respiro_frio', vol: 0.3, auto: true });
  }
  // camas por cena (trechos contínuos)
  let atual = null;
  for (const pl of this.planos) {
    if (!atual || atual.cena !== pl.cena) { if (atual) camas.push(atual); atual = { cena: pl.cena, de: pl.ini, ate: pl.fim }; } else atual.ate = pl.fim;
  }
  if (atual) camas.push(atual);
  const camasOut = [];
  for (const c of camas) for (const a of ((this.cenarios[c.cena] && this.cenarios[c.cena].def.ambiente) || [])) camasOut.push({ cat: a.cat, arq: a.arq, vol: a.vol ?? 0.5, de: c.de, ate: c.ate, cena: c.cena });
  for (const a of (this.P.meta && this.P.meta.ambiente) || []) camasOut.push({ cat: a.cat, arq: a.arq, vol: a.vol ?? 0.4, de: this.tempo.t(a.de ?? 0), ate: a.ate !== undefined ? this.tempo.t(a.ate) : this.duracao });
  const realce = ((this.P.meta && this.P.meta.realceVoz) || []).map((r) => ({ de: this.tempo.t(r.de), ate: this.tempo.t(r.ate), db: r.db ?? 4 }));
  return { duracao: this.duracao, cues: cues.filter((c) => c.t >= -0.2).sort((a, b) => a.t - b.t), camas: camasOut, silencios, realce };
};

export function misturaPose(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b;
  const r = {};
  const chaves = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const n of chaves) {
    const va = a[n], vb = b[n];
    if (Array.isArray(va) || Array.isArray(vb)) { const A = va || [0, 0, 0], B = vb || [0, 0, 0]; r[n] = A.map((x, i) => lerp(x, B[i], k)); }
    else if (typeof va === 'number' || typeof vb === 'number') r[n] = lerp(va ?? (n === 'dedos' ? 0.35 : 0), vb ?? (n === 'dedos' ? 0.35 : 0), k);
    else r[n] = k < 0.5 ? va : vb;
  }
  return r;
}
