// roblox.js — atalhos do formato para o planos.js do modo Three.js: câmera do chão, mergulho de drone, recuo, close, ombro,
// detalhe, pontes de chicote entre lugares e as reações/escadas do rosto em PNG.
//   import { baixa, mergulho, recuo, close, medio, ombro, detalhe, pontes, reacao, escada } from '/motor/roblox.js';

// câmera do chão: baixa (joelho), lente 18, o boneco inteiro no meio, o céu ou o prédio em cima; um movimento contínuo (arco/avanço)
export const baixa = (alvo, op = {}) => ({ alvo, parte: op.parte || 'peito', tam: op.tam || 'inteiro', alt: op.alt ?? 'mbaixo', lado: op.giro ?? 0, lente: op.lente ?? 18,
  tela: op.tela || [540, 880], mov: { orbita: op.arco ?? 0, empurra: op.avanco ?? 0.06, ease: op.ease || 'suave' }, ...(op.cam || {}) });

// mergulho: do alto (o lugar inteiro) até o assunto pequeno em ~dur s — quadro 0 e chegada em lugar novo
// alvo: [x, y, z] (de onde olhar e para onde descer); olha: marca, ator ('nome' ou 'nome.olhos') ou [x, y, z]
export function mergulho(alvo, op = {}) {
  const [x, y, z] = alvo, d = op.de || [0, 55, -60], p = op.perto || [0, 3.2, -9], dur = op.dur ?? 1.1, olha = op.olha || [x, y + 1.6, z];
  return { tipo: 'livre', chaves: [
    { t: '@0', pos: [x + d[0], y + d[1], z + d[2]], olha, lente: op.lente0 ?? 24 },
    { t: '@' + dur, pos: [x + p[0], y + p[1], z + p[2]], olha, lente: op.lente1 ?? 26, e: 'out' },
  ], ...(op.cam || {}) };
}
// recuo de drone: começa perto do assunto e sobe/abre revelando a escala (o monstro, a horda, a cidade)
export function recuo(alvo, op = {}) {
  const [x, y, z] = alvo, p = op.perto || [0, 2.2, -5], d = op.longe || [0, 28, -42], dur = op.dur ?? 1.6, olha = op.olha || [x, y + 2, z];
  return { tipo: 'livre', chaves: [
    { t: '@0', pos: [x + p[0], y + p[1], z + p[2]], olha, lente: op.lente0 ?? 28 },
    { t: '@' + dur, pos: [x + d[0], y + d[1], z + d[2]], olha, lente: op.lente1 ?? 22, e: 'out' },
  ], ...(op.cam || {}) };
}
// rosto: close e médio com os olhos na terça de cima (fora da legenda e da coluna de ícones)
export const close = (alvo, op = {}) => ({ alvo, parte: 'olhos', tam: 'close', lado: op.lado ?? 18, alt: op.alt ?? 'olho', lente: op.lente ?? 40, tela: op.tela || [480, 600], mov: { empurra: op.empurra ?? 0.1 }, ...(op.cam || {}) });
export const medio = (alvo, op = {}) => ({ alvo, parte: 'olhos', tam: op.tam || 'medio', lado: op.lado ?? 24, alt: op.alt ?? 'baixo', lente: op.lente ?? 30, tela: op.tela || [500, 640], mov: { empurra: op.empurra ?? 0.08, orbita: op.arco ?? 0 }, ...(op.cam || {}) });
// ação de dois: por cima do ombro de quem faz, em quem recebe
export const ombro = (de, para, op = {}) => ({ tipo: 'ombro', de, para, tam: op.tam || 'mcu', lado: op.lado || 'esq', ...(op.cam || {}) });
// inserto de objeto (placa, relógio, celular): parado e de frente, câmera calma para ler
export const detalhe = (alvo, op = {}) => ({ tipo: 'detalhe', alvo, frac: op.frac ?? 0.5, lente: op.lente ?? 45, ...(op.lado !== undefined ? { lado: op.lado } : {}), mov: { empurra: op.empurra ?? 0.04 }, ...(op.cam || {}) });

// pontes: troca de lugar/assunto com chicote — o plano que acaba sai girando e o seguinte chega girando (o borrão faz a transição)
// pontes(planos, ['p08', 'p15']) → chicoteSai no plano anterior a cada id e chicote no próprio plano
export function pontes(planos, ids, op = {}) {
  const g = op.graus ?? 40;
  for (const id of ids) {
    const i = planos.findIndex((p) => p.id === id); if (i < 0) continue;
    const s = i % 2 ? 1 : -1;
    planos[i].cam = { ...planos[i].cam, chicote: { de: s * g, dur: op.dur ?? 0.3 } };
    if (i > 0) planos[i - 1].cam = { ...planos[i - 1].cam, chicoteSai: -s * g };
  }
  return planos;
}

// reações prontas do rosto (sequências do acervo) e escadas de intensidade
export const SEQUENCIAS = {"susto": [[0.0, "congelado"], [0.13, "sobressalto"], [0.5, "panico"]], "descoberta": [[0.0, "curioso"], [0.45, "incredulo"], [0.9, "espanto"]], "medo_crescente": [[0.0, "tensao"], [0.6, "medo"], [1.2, "terror_paralisante"]], "grito": [[0.0, "congelado"], [0.2, "grito"]], "segurar_choro": [[0.0, "magoado"], [0.5, "quase_chorando"], [1.0, "choro_contido"]], "desabar": [[0.0, "quase_chorando"], [0.45, "choro"], [1.0, "choro_alto"]], "raiva_subindo": [[0.0, "irritado"], [0.45, "raiva_contida"], [0.9, "furioso"]], "alivio": [[0.0, "tensao"], [0.35, "aliviado"], [0.9, "contente"]], "flagrado": [[0.0, "normal"], [0.13, "flagrado"], [0.6, "nervoso_disfarcando"]], "mentira": [[0.0, "fingindo_calma"], [0.7, "suando_frio"]], "virada_vilao": [[0.0, "normal"], [0.4, "cumplice"], [0.9, "riso_sinistro"]], "deboche": [[0.0, "cetico"], [0.4, "sarcastico"], [0.8, "deboche"]], "acordar": [[0.0, "dormindo"], [0.6, "recem_acordado"], [1.1, "surpreso"]], "ideia": [[0.0, "pensativo"], [0.5, "surpreso"], [0.75, "radiante"]], "desmaio": [[0.0, "atordoado"], [0.35, "desmaiado"]]};
export const ESCADAS = {"medo": ["tensao", "em_alerta", "medo", "susto", "panico", "terror_paralisante"], "tristeza": ["decepcao", "magoado", "quase_chorando", "choro", "choro_alto", "choro_desesperado"], "raiva": ["irritado", "raiva_contida", "raiva", "revoltado", "furioso"], "alegria": ["contente", "satisfacao", "feliz", "radiante", "gargalhada"], "surpresa": ["curioso", "surpreso", "impressionado", "espanto", "choque_mudo"], "vergonha": ["sem_jeito", "envergonhado", "vergonha_disfarcada", "vergonha_intensa"], "cansaco": ["entediado", "cansado", "com_sono", "exausto", "dormindo"], "vilania": ["desconfiado", "malvado", "sinistro", "riso_sinistro"]};
// exprs: reacao('susto', 'F3:porta') → [{ em: 'F3:porta', expr: 'congelado' }, { em: 'F3:porta+0.13', expr: 'sobressalto' }, ...]
export function reacao(nome, em, op = {}) {
  const s = SEQUENCIAS[nome]; if (!s) throw new Error('reação desconhecida: ' + nome + ' (use: ' + Object.keys(SEQUENCIAS).join(', ') + ')');
  const k = op.ritmo ?? 1;
  return s.map(([dt, expr]) => ({ em: dt === 0 ? em : (typeof em === 'number' ? em + dt * k : `${em}+${(dt * k).toFixed(2)}`), expr, dur: op.dur ?? 0.08 }));
}
// escada('medo', ['F2', 'F5', 'F9']) → sobe um degrau a cada âncora (do 1º degrau em diante, ou a partir de op.de)
export function escada(nome, ems, op = {}) {
  const e = ESCADAS[nome]; if (!e) throw new Error('escada desconhecida: ' + nome + ' (use: ' + Object.keys(ESCADAS).join(', ') + ')');
  const de = op.de ?? 0;
  return ems.map((em, i) => ({ em, expr: e[Math.min(e.length - 1, de + i)], dur: op.dur ?? 0.12 }));
}
