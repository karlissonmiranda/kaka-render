import { ELENCO } from './elenco.js';
const v = (pos, olha, lente) => ({ tipo: 'livre', pos, olha, lente });
const p = (i, cena, cam, estado = {}, x = {}) => ({ id: 't' + i, de: i, cena, cam, estado, ...x });
export default { meta: { titulo: 'teste', fps: 30, amostras: 2, cinema: true, legenda: false, somAuto: false }, elenco: ELENCO,
  cenas: { dia: { arquivo: 'cenas/vila.js', op: { hora: 'dia' }, brilho: 0.14, traco: { forca: 0 }, poeiraN: 0, atores: {} }, noite: { arquivo: 'cenas/vila.js', op: { hora: 'noite' }, brilho: 0.75, traco: { forca: 0 }, poeiraN: 0, atores: {} } },
  planos: [ p(0, 'dia', v([-3, 1.8, -34], [4, 4, 10], 24), { dia: 'seg' }), p(1, 'dia', v([-6, 24, -34], [3, 0, 6], 24), { dia: 'qui' }), p(2, 'dia', v([1.5, 1.6, -3.5], [9.4, 2.4, -3.5], 18), { dia: 'qui' }), p(3, 'dia', v([10.9, 1.75, -5], [4, 1.6, -7.4], 20), { dia: 'qui', cao: [9.2, 1.35, -6.5, -90], caoModo: 'sentado' }),
    p(4, 'noite', v([-1.5, 1.0, -30], [1, 9, 8], 18), { dia: 'qui', voo: 2.6, frota: 1 }), p(5, 'noite', v([0, 46, -70], [2, 4, 0], 24), { dia: 'qui', voo: 3.5, frota: 1 }), p(6, 'noite', v([15, 1.7, -0.4], [11, 1.2, 3], 16), { dia: 'qui', portaAzul: 1 }), p(7, 'dia', v([1.5, 2.2, -30], [-9.4, 3, -27], 18), { dia: 'niver', o_festa: [-5.6, 0, -33, 90] }) ], cartoes: [] };
