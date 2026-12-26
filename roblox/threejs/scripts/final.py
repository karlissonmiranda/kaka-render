"""Modo Three.js — junta o render (render/video.mp4, sem som) e a mixagem (audio/mix.wav) no MP4 de entrega.
uso: python final.py <pasta do episódio> [--nome NN_slug]
saída: <episódio>/video/final/<nome>.mp4 (1080×1920, 30 fps, H.264 + AAC) — depois: scripts/capa.py e scripts/postagem.py
confere: duração do vídeo = do áudio, loudness final (alvo -14 LUFS) e quadros soltos (scripts/varredura.py)."""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace'); _s.stderr.reconfigure(encoding='utf-8', errors='replace')
import json
import subprocess
import sys
from pathlib import Path

args = sys.argv[1:]
def opt(n, d=None):
    if n in args:
        i = args.index(n); v = args[i + 1]; del args[i:i + 2]; return v
    return d
nome = opt('--nome')
if not args: sys.exit(__doc__)
ep = Path(args[0]).resolve()
video, mix = ep / 'render' / 'video.mp4', ep / 'audio' / 'mix.wav'
if not video.exists(): sys.exit(f'sem {video}: rode o render.cjs antes')
if not mix.exists():
    mix = ep / 'audio' / 'dialogo.wav'
    print('AVISO: sem audio/mix.wav (rode sons.cjs + som.py) — usando só a narração')
nome = nome or ep.name
final = ep / 'video' / 'final' / f'{nome}.mp4'; final.parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(video), '-i', str(mix), '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
                '-ar', '48000', '-shortest', '-movflags', '+faststart', str(final)], check=True)
pr = lambda f: float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)], capture_output=True, text=True).stdout.strip() or 0)
lu = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(final), '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], capture_output=True, text=True).stderr
lufs = next((l.split('I:')[1].strip() for l in lu.splitlines() if l.strip().startswith('I:')), '?')
var = Path(__file__).resolve().parents[2] / 'scripts' / 'varredura.py'
soltos = subprocess.run([sys.executable, str(var), str(final)], capture_output=True, text=True, encoding='utf-8', errors='replace') if var.exists() else None
print(json.dumps({'final': str(final), 'duracao_video': round(pr(video), 2), 'duracao_audio': round(pr(mix), 2), 'duracao_final': round(pr(final), 2), 'loudness': lufs,
                  'varredura': (soltos.stdout.strip().splitlines() or ['?'])[-1] if soltos else 'varredura.py não encontrado'}, ensure_ascii=False, indent=1))
