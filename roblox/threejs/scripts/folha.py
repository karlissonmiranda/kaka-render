"""Folha de contato: junta quadros (jpg/png) numa grade com rótulo (nome do arquivo ou tempo).
uso: python -E -P folha.py <pasta_ou_padrao> <saida.jpg> [--colunas 4] [--largura 360] [--seguranca]
  --seguranca  desenha a safe zone do TikTok por cima de cada quadro
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace'); _s.stderr.reconfigure(encoding='utf-8', errors='replace')
import glob
import os
import re
import sys

from PIL import Image, ImageDraw, ImageFont

args = sys.argv[1:]
def opt(nome, padrao):
    if nome in args:
        i = args.index(nome); v = args[i + 1]; del args[i:i + 2]; return v
    return padrao
cols = int(opt('--colunas', 4)); larg = int(opt('--largura', 360))
seg = '--seguranca' in args
if seg: args.remove('--seguranca')
fonte, saida = args[0], args[1]
arqs = sorted(glob.glob(os.path.join(fonte, '*.jpg')) + glob.glob(os.path.join(fonte, '*.png'))) if os.path.isdir(fonte) else sorted(glob.glob(fonte))
arqs = [a for a in arqs if os.path.abspath(a) != os.path.abspath(saida) and 'folha' not in os.path.basename(a)]
if not arqs:
    sys.exit('nenhuma imagem em ' + fonte)
alt = int(larg * 16 / 9)
try:
    f = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', max(14, larg // 16))
except Exception:
    f = ImageFont.load_default()
linhas = (len(arqs) + cols - 1) // cols
S = Image.new('RGB', (cols * larg + (cols - 1) * 6, linhas * alt + (linhas - 1) * 6), (28, 28, 30))
for k, a in enumerate(arqs):
    im = Image.open(a).convert('RGB').resize((larg, alt), Image.LANCZOS)
    d = ImageDraw.Draw(im, 'RGBA')
    if seg:
        s = larg / 1080
        for r in [(0, 0, 1080, 240), (0, 1260, 1080, 1920), (0, 240, 120, 1260), (960, 240, 1080, 1260), (780, 840, 960, 1260)]:
            d.rectangle([r[0] * s, r[1] * s, r[2] * s, r[3] * s], fill=(239, 68, 68, 60))
    m = re.search(r'_(\d+\.\d+)s', os.path.basename(a))
    rot = (m.group(1) + 's') if m else os.path.splitext(os.path.basename(a))[0][:22]
    d.rectangle([0, 0, larg, max(18, larg // 12)], fill=(0, 0, 0, 170))
    d.text((5, 1), rot, fill=(255, 230, 0), font=f)
    S.paste(im, ((k % cols) * (larg + 6), (k // cols) * (alt + 6)))
S.save(saida, quality=88)
print('ok', saida, S.size, len(arqs), 'quadros')
