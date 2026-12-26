// sons.cjs — grava audio/sons.json com todas as deixas de som resolvidas no tempo (do planos.js + automáticas do motor).
// uso: node sons.cjs <pasta_ep> [--planos planos.js]
const path = require('path');
const fs = require('fs');
const { abrir, argv } = require('./_servidor.cjs');
(async () => {
  const op = argv(process.argv.slice(2));
  const ep = path.resolve(op._[0] || '.');
  const s = await abrir(ep, { planos: op.planos });
  const r = await s.page.evaluate(() => window.M.sons());
  await s.fechar();
  fs.mkdirSync(path.join(ep, 'audio'), { recursive: true });
  fs.writeFileSync(path.join(ep, 'audio', 'sons.json'), JSON.stringify(r, null, 1));
  console.log(`ok: ${r.cues.length} deixas, ${r.camas.length} camas, ${r.silencios.length} silêncios → audio/sons.json`);
})().catch((e) => { console.error(e); process.exit(1); });
