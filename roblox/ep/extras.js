import { ELENCO } from './elenco.js';
const r6 = (pele, cab, cor, calca, roupa = {}, x = {}) => ({ corpo: 'r6', esc: 0.92, pele, cabelo: cab, roupa: { cor, calca, sapato: '#3a2c26', ...roupa }, ...x });
const pij = (c1, c2) => ({ cor: c1, total: { tipo: 'riscas', cor: c1, cor2: c2, n: 8 }, manga: 'longa', calca: c1, sapato: '#8a5a3a' });
const jur = { cor: '#6fb08a', total: { tipo: 'riscas', cor: '#6fb08a', cor2: '#dff0e4', n: 8 }, manga: 'longa', calca: '#6fb08a', sapato: '#a8623d' };
export const TODOS = { ...ELENCO, duca: { ...ELENCO.duca, fala: 'duca' },
  jurandir: { corpo: 'r6', esc: 0.92, pele: '#c98c62', cabelo: { estilo: 'curto', cor: '#2a1c16' }, roupa: jur },
  jurandir_velho: { corpo: 'r6', esc: 0.92, pele: '#c98c62', cabelo: { estilo: 'longo', cor: '#8d857c' }, adereco: [{ tipo: 'barbona', cor: '#8d857c' }], roupa: { ...jur, cor: '#5f8f73', total: { tipo: 'riscas', cor: '#5f8f73', cor2: '#b9c9bd', n: 8 }, calca: '#5f8f73' } },
  viz1: r6('#8d5a3a', { estilo: 'cacheado', cor: '#1d1410' }, '#e8623d', '#3c4668'), viz2: r6('#f0c9a4', { estilo: 'rabo', cor: '#b8622e' }, '#5aa65a', '#7a5a44', {}, { esc: 0.88 }), viz3: r6('#d9a078', { estilo: 'franja', cor: '#6b4024' }, '#f0a530', '#4a4a55', { manga: 'longa' }, { esc: 0.89 }), viz4: r6('#a96b45', { estilo: 'careca' }, '#8a5a9a', '#54483c', {}, { barba: 'capitao', corBarba: '#1d1410', esc: 0.97 }),
  // Dona Zuleica: caminhoneira aposentada. Cabelo curto prateado, boné vermelho, pijama vinho listrado, pantufa. Nada da Vó Neusa (coque branco, vestido florido).
  zuleica: { corpo: 'r6', esc: 0.87, pele: '#b9805a', cabelo: { estilo: 'chanel', cor: '#bdb8b4' }, adereco: [{ tipo: 'bone', cor: '#b8322c' }], roupa: { ...pij('#7d3348', '#d9a9a0'), sapato: '#e0b84a' } },
  // Parte 1: dela só se vê o vulto (quem é aparece na Parte 2)
  vulto: { corpo: 'r6', esc: 0.87, pele: '#04050a', cabelo: { estilo: 'chanel', cor: '#04050a' }, roupa: { cor: '#04050a', manga: 'longa', calca: '#04050a', sapato: '#04050a' }, rostoFn: () => {}, fala: 'ninguem' } };
