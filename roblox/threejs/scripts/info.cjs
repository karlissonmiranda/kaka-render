// info.cjs — imprime o que o motor sabe em cada instante (plano, câmera, avisos, sujeitos, caixas da camada 2D).
// uso: node info.cjs <pasta_ep> <t1,t2,...> [--planos planos.js]
const path = require('path');
const { abrir, argv } = require('./_servidor.cjs');
(async () => {
  const op = argv(process.argv.slice(2));
  const s = await abrir(path.resolve(op._[0] || '.'), { planos: op.planos });
  for (const t of String(op._[1] || '0').split(',').map(Number)) {
    const i = await s.page.evaluate((t) => window.info(t), t);
    console.log(JSON.stringify(i));
  }
  await s.fechar();
})().catch((e) => { console.error(e); process.exit(1); });
