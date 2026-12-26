// tempo.js — âncoras de tempo (F3, F3.fim, F3:palavra, F3:palavra#2.fim, +0.2, @0.5, %0.5), blocos de legenda e visemas.
import { normal, clamp, lerp, smooth, inv } from './util.js';

export class Tempo {
  constructor(tempos) {
    this.dados = tempos || { duracao: 10, falas: [] };
    this.falas = this.dados.falas || [];
    this.porId = new Map(this.falas.map((f) => [String(f.id), f]));
    this.duracao = this.dados.duracao || (this.falas.length ? this.falas[this.falas.length - 1].fim + 0.6 : 10);
    for (const f of this.falas) {
      f.palavras = f.palavras || [];
      for (const p of f.palavras) p.n = normal(p.w);
      f.visemas = visemasDaFala(f);
    }
  }

  // resolve uma âncora para segundos. ctx = {ini, dur} do plano (para @ e %)
  t(anc, ctx = null) {
    if (anc === undefined || anc === null) return undefined;
    if (typeof anc === 'number') return ctx && ctx.relativo ? ctx.ini + anc : anc;
    let s = String(anc).trim();
    let off = 0;
    const m = s.match(/^(.*?)([+-]\d+(?:\.\d+)?)$/);
    if (m && m[1] !== '') { s = m[1]; off = parseFloat(m[2]); }
    if (s.startsWith('@')) { if (!ctx) throw new Error(`âncora ${anc} fora de plano`); return ctx.ini + parseFloat(s.slice(1)) + off; }
    if (s.startsWith('%')) { if (!ctx) throw new Error(`âncora ${anc} fora de plano`); return ctx.ini + ctx.dur * parseFloat(s.slice(1)) + off; }
    if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s) + off;
    const mf = s.match(/^F(\d+)(?:\.(fim|ini))?(?::([^#.]+)(?:#(\d+))?(?:\.(fim|ini))?)?$/i);
    if (!mf) throw new Error(`âncora inválida: ${anc}`);
    const f = this.porId.get(mf[1]);
    if (!f) throw new Error(`fala F${mf[1]} não existe (âncora ${anc})`);
    if (!mf[3]) return (mf[2] === 'fim' ? f.fim : f.ini) + off;
    const alvo = normal(mf[3]);
    const n = parseInt(mf[4] || '1', 10);
    let k = 0;
    for (const p of f.palavras) {
      if (p.n === alvo || (alvo.length >= 4 && p.n.startsWith(alvo))) {
        k++;
        if (k === n) return (mf[5] === 'fim' ? p.fim : p.ini) + off;
      }
    }
    throw new Error(`palavra "${mf[3]}"${n > 1 ? '#' + n : ''} não achada em F${mf[1]}: "${f.texto}"`);
  }

  falaEm(t) { // fala tocando em t (a última que começou)
    let r = null;
    for (const f of this.falas) if (t >= f.ini - 0.02 && t <= f.fim + 0.05) r = f;
    return r;
  }
  falandoAgora(quem, t) { return this.falas.find((f) => f.quem === quem && t >= f.ini - 0.03 && t <= f.fim + 0.06) || null; }

  // abertura de boca (0..1) e forma do visema para quem em t
  boca(quem, t) {
    const f = this.falandoAgora(quem, t);
    if (!f) return null;
    let env = 0.75;
    if (f.env && f.env.length) {
      const i = (t - f.ini) * (f.envHz || 30);
      const a = f.env[clamp(Math.floor(i), 0, f.env.length - 1)] || 0, b = f.env[clamp(Math.floor(i) + 1, 0, f.env.length - 1)] || 0;
      env = clamp(lerp(a, b, i - Math.floor(i)) * 1.25);
    }
    const v = visemaEm(f.visemas, t);
    return { forma: v.forma, abre: v.abre * (0.35 + 0.65 * env), quem, fala: f.id };
  }
}

// ---------- visemas (grafema -> forma da boca) para português ----------
// formas: A (aberta), E (média larga), I (estreita larga), O (redonda), U (bico), M (fechada apertada), F (lábio no dente), C (consoante entreaberta), R (repouso)
const VOGAL = { a: 'A', á: 'A', â: 'A', ã: 'A', à: 'A', e: 'E', é: 'E', ê: 'E', i: 'I', í: 'I', y: 'I', o: 'O', ó: 'O', ô: 'O', õ: 'O', u: 'U', ú: 'U' };
function grafemas(w) {
  const s = w.toLowerCase().replace(/[^a-záâãàéêíóôõúçy]/g, '');
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i], d = s[i + 1];
    if (VOGAL[c]) { out.push({ f: VOGAL[c], p: 1.0, v: true }); continue; }
    if ((c === 'c' || c === 's') && d === 'h') { out.push({ f: 'U', p: 0.7 }); i++; continue; }
    if ((c === 'l' || c === 'n') && d === 'h') { out.push({ f: 'C', p: 0.6 }); i++; continue; }
    if ('mbp'.includes(c)) { out.push({ f: 'M', p: 0.55 }); continue; }
    if ('fv'.includes(c)) { out.push({ f: 'F', p: 0.6 }); continue; }
    if ('jxg'.includes(c)) { out.push({ f: 'U', p: 0.5 }); continue; }
    if (c === 'h') continue;
    out.push({ f: 'C', p: 0.45 });
  }
  return out;
}
export const FORMAS = { // abertura base, largura, redondo
  A: { abre: 1.0, larg: 0.75, red: 0.15 }, E: { abre: 0.62, larg: 0.9, red: 0.0 }, I: { abre: 0.38, larg: 1.0, red: 0.0 },
  O: { abre: 0.78, larg: 0.45, red: 0.9 }, U: { abre: 0.45, larg: 0.3, red: 1.0 }, M: { abre: 0.0, larg: 0.6, red: 0.1 },
  F: { abre: 0.18, larg: 0.75, red: 0.0, dente: true }, C: { abre: 0.3, larg: 0.7, red: 0.1, dente: true }, R: { abre: 0.0, larg: 0.6, red: 0.0 },
};
function visemasDaFala(f) {
  const tl = []; // {ini, fim, forma}
  for (const p of f.palavras || []) {
    const g = grafemas(p.w);
    if (!g.length) continue;
    const tot = g.reduce((s, x) => s + x.p, 0);
    let t = p.ini;
    const dur = Math.max(0.06, p.fim - p.ini);
    for (const x of g) { const d = (dur * x.p) / tot; tl.push({ ini: t, fim: t + d, forma: x.f }); t += d; }
  }
  return tl;
}
function visemaEm(tl, t) {
  if (!tl.length) return { forma: 'R', abre: 0 };
  let i = tl.findIndex((v) => t >= v.ini && t < v.fim);
  if (i < 0) return { forma: 'R', abre: 0 };
  const v = tl[i];
  const k = inv(v.ini, v.fim, t);
  const base = FORMAS[v.forma].abre;
  // coarticulação: entra e sai suave
  const env = Math.sin(Math.PI * clamp(k * 0.9 + 0.05)) ** 0.6;
  return { forma: v.forma, abre: base * (0.55 + 0.45 * env) };
}

// ---------- blocos de legenda ----------
// divide cada fala em blocos de até maxPalavras / maxChars; *palavra* = destaque
export function blocosLegenda(tempo, op = {}) {
  const maxP = op.maxPalavras || 3, maxC = op.maxChars || 18;
  const blocos = [];
  for (const f of tempo.falas) {
    if (f.semLegenda) continue;
    const ws = f.palavras;
    if (!ws.length) continue;
    const destaques = new Set((f.destaques || []).map(normal));
    let atual = [];
    const fecha = () => { if (atual.length) { blocos.push({ fala: f, quem: f.quem, estilo: f.estilo || null, palavras: atual, ini: atual[0].ini, fim: null }); atual = []; } };
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      const txt = atual.map((x) => x.w).join(' ');
      if (atual.length >= maxP || (atual.length && (txt + ' ' + w.w).length > maxC)) fecha();
      atual.push({ w: w.w, ini: w.ini, fim: w.fim, destaque: destaques.has(w.n) });
      if (/[.!?…]$/.test(w.w) && i < ws.length - 1) fecha();
    }
    fecha();
  }
  for (let i = 0; i < blocos.length; i++) {
    const b = blocos[i];
    // o eco (fala com 'eco' = id da original) convive na tela com a original: o bloco da original não corta
    // quando o eco começa — a tela empilha os dois (tela.js)
    let prox = null;
    for (let j = i + 1; j < blocos.length; j++) { const c = blocos[j]; if (c.fala !== b.fala && (c.fala.eco === b.fala.id || b.fala.eco === c.fala.id) && c.fala.ini < b.fala.fim) continue; prox = c; break; }
    const fimFala = b.fala.fim + 0.25;
    const ultimo = b.palavras[b.palavras.length - 1].fim + 0.35;
    b.fim = prox ? Math.min(prox.ini, Math.max(ultimo, prox.fala === b.fala ? prox.ini : Math.min(fimFala, prox.ini))) : fimFala;
    if (prox && prox.fala === b.fala) b.fim = prox.ini;
  }
  return blocos;
}
