// voo das casas: função pura do tempo desde a meia-noite (tau, em s). Usada pela cena e pelo planos.js (quem está na janela sobe junto)
export function voo(tau, f = 0, op = {}) { // → {x,y,z, rx,ry,rz}
  if (tau <= 0) { const k = Math.max(0, 1 + tau / 0.9) * (tau > -0.9 ? 1 : 0); return { x: Math.sin(tau * 71 + f) * 0.035 * k, y: Math.abs(Math.sin(tau * 53 + f)) * 0.045 * k, z: Math.cos(tau * 64 + f) * 0.03 * k, rx: 0, ry: 0, rz: Math.sin(tau * 47 + f) * 0.006 * k }; }
  const a = op.a ?? 0.8, y = Math.min(70, 0.35 * tau + a * tau * tau), k = Math.min(1, tau / 2.5);
  return { x: (op.dx ?? 0) * tau * tau * 0.12, y, z: (op.dz ?? 0) * tau * tau * 0.12, rx: Math.sin(tau * 1.1 + f) * 0.05 * k, ry: Math.sin(tau * 0.5 + f * 2) * 0.12 * k * (op.giro ?? 1), rz: Math.sin(tau * 1.35 + f * 1.7) * 0.055 * k };
}
// onde fica a minha casa em cada dia: [x, z, giro em graus]
export const SZ = 11, X = 9.4;
export const MINHA = { seg: [-X, -5 * SZ, 90], ter: [-X, -2 * SZ, 90], qua: [-X, 0, 90], qui: [X, -8.45, -90], sex: [X, -8.45, -90], niver: [-X, -3 * SZ, 90], vo: [-X, -3 * SZ, 90], troca1: [X, -4 * SZ, -90], troca2: [-X, -6 * SZ, 90], troca3: [X, -6 * SZ, -90] };
export const W = (dia, lx, y, lz) => { const [x, z, g] = MINHA[dia]; return g > 0 ? [x + lz, y, z - lx] : [x - lz, y, z + lx]; };   // local da minha casa → mundo
export const A = (lx, y, lz) => [X - lz, y, lx];                                                                       // local da casa azul → mundo
