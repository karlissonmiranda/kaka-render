"""Som do episódio: índice do acervo de efeitos (dados/config.json → sfx), efeito de voz por personagem, deixas no tempo, camas com ducking sob a fala,
silêncios cortados (o silêncio antes do susto) e loudness final (-14 LUFS, -1 dBTP).
uso:
  python -E -P som.py --indexar                 (uma vez, ou quando o acervo mudar) → dados/sfx_indice.json
  python -E -P som.py <pasta_ep> [--listar]     → audio/mix.wav   (precisa de audio/tempos.json, audio/falas/*.wav e audio/sons.json)
categorias (cat) em CATS abaixo; ou use arq: caminho direto. vol 1 = nível padrão da categoria.
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace'); _s.stderr.reconfigure(encoding='utf-8', errors='replace')
import hashlib
import json
import os
import re
import subprocess
import sys
import unicodedata
import wave
from pathlib import Path

import numpy as np

RAIZ = Path(__file__).resolve().parents[2]   # a pasta da skill (dados/config.json e o índice do acervo ficam lá)
cfg = json.loads((RAIZ / 'dados' / 'config.json').read_text(encoding='utf-8-sig'))
IDX = RAIZ / 'dados' / 'sfx_indice.json'
SR = 48000
# categoria → conjuntos de palavras (basta um conjunto bater inteiro no caminho do arquivo) e ganho padrão (dB).
# As palavras são as dos nomes de arquivo dos bancos de efeitos comuns (em inglês) ou de pastas em português; categoria
# nova = uma linha aqui (ou use arq: caminho direto no planos.js).
CATS = {
    'whoosh': ([['whoosh'], ['swoosh'], ['swipe']], -10), 'impacto': ([['impact'], ['hit', 'cinematic'], ['boom']], -8),
    'impacto_grave': ([['bass', 'drop'], ['sub', 'drop'], ['boom', 'low']], -6), 'stinger': ([['braam'], ['boom', 'cinematic'], ['impact', 'dark']], -6),
    'riser': ([['riser'], ['reverse', 'cymbal']], -10), 'regra': ([['ui', 'pop'], ['ui', 'click'], ['notification']], -12),
    'relogio': ([['clock'], ['ticking']], -12), 'tique': ([['tick'], ['counter']], -10), 'respiro_frio': ([['breath'], ['respiracao']], -16),
    'coracao': ([['heartbeat']], -10), 'passos': ([['footsteps'], ['passos']], -10), 'porta': ([['door']], -10), 'rangido': ([['creak'], ['rangendo']], -12),
    'drone': ([['drone'], ['dark', 'horror']], -20), 'zumbido': ([['fluorescent'], ['buzz']], -24), 'motor_onibus': ([['motor'], ['engine'], ['onibus']], -22),
    'chuva': ([['chuva'], ['rain']], -20), 'vento': ([['wind'], ['vento']], -22), 'trem': ([['train'], ['trem'], ['trilho']], -8), 'alarme': ([['alarm'], ['alarme']], -12),
    'estatica': ([['static'], ['radio', 'noise'], ['glitch']], -14), 'celular': ([['phone'], ['celular'], ['notification']], -12), 'sussurro': ([['whisper']], -14),
    'grito': ([['scream']], -8), 'choro': ([['crying']], -14), 'vidro': ([['glass']], -10), 'interruptor': ([['switch']], -12), 'lanterna': ([['flashlight']], -10),
    'alavanca': ([['alavanca'], ['lever'], ['handle']], -8), 'carro': ([['car', 'pass'], ['carro']], -14), 'cantiga': ([['lullaby'], ['humming']], -16),
    'noite': ([['night', 'crickets'], ['crickets'], ['grilos']], -24), 'trovao': ([['thunder'], ['trovao']], -9), 'vibracao': ([['phone', 'vibrate'], ['vibration']], -7),
    'glitch': ([['glitch']], -15), 'digita': ([['typing'], ['keyboard']], -18),
}
FX_VOZ = {
    'radio': 'highpass=f=320,lowpass=f=3200,acompressor=threshold=-20dB:ratio=6:attack=5:release=60,acrusher=bits=10:mix=0.2,volume=1.5',
    'telefone': 'highpass=f=400,lowpass=f=3000,acompressor=threshold=-18dB:ratio=4,volume=1.3',
    'monstro': 'asetrate=48000*0.86,aresample=48000,atempo=1.1628,aecho=0.6:0.45:55:0.22,bass=g=4',
    'fantasma': 'aecho=0.7:0.55:85|170:0.28|0.16,highpass=f=170,volume=1.15',
    'sussurro': 'highpass=f=140,acompressor=threshold=-26dB:ratio=3,volume=1.35',
    # mensagem de texto "lida" por uma voz automática: limpa, perto, com um ar digital curtinho (não é ligação, não leva filtro de telefone)
    'mensagem': 'highpass=f=110,acompressor=threshold=-24dB:ratio=3:attack=4:release=80,aecho=0.85:0.5:23|47:0.16|0.08,treble=g=2:f=6000,volume=1.15',
    # voz que vem de longe (telhado, quintal escuro): um pouco de ar e de reflexo, sem perder a clareza no celular
    'longe': 'highpass=f=120,lowpass=f=7800,aecho=0.8:0.35:48|96:0.16|0.08,volume=1.08',
    # videochamada no viva-voz do celular: banda de alto-falante pequeno, presença em 2,6 kHz e reflexo curto (entende-se bem)
    'video': 'highpass=f=190,lowpass=f=7400,equalizer=f=2600:t=q:w=1.1:g=4,acompressor=threshold=-22dB:ratio=3.5:attack=4:release=80,aecho=0.85:0.25:14|29:0.07|0.035,volume=1.3',
    # a mesma chamada com o sinal ruim: mais estreita e picotada
    'video_ruim': 'highpass=f=330,lowpass=f=4300,acrusher=bits=9:mix=0.22,acompressor=threshold=-20dB:ratio=4,aecho=0.85:0.3:14:0.1,volume=1.35',
}

def sem_acento(s): return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')
def tokens(p): return set(re.findall(r'[a-z0-9]+', sem_acento(p)))

if '--indexar' in sys.argv:
    base = Path(os.path.expanduser(cfg.get('sfx') or '')); itens = []
    if not cfg.get('sfx') or not base.is_dir(): sys.exit(f'pasta do acervo não encontrada: "{cfg.get("sfx")}" — aponte dados/config.json → sfx para a sua pasta de efeitos sonoros')
    for raiz, _, arqs in os.walk(base):
        for a in arqs:
            if a.lower().endswith(('.mp3', '.wav', '.ogg', '.flac', '.m4a')):
                p = Path(raiz) / a; rel = str(p.relative_to(base))
                itens.append({'arq': str(p), 'rel': rel, 'tok': sorted(tokens(rel))})
    IDX.write_text(json.dumps({'base': str(base), 'n': len(itens), 'itens': itens}, ensure_ascii=False), encoding='utf-8')
    print(f'ok: {len(itens)} sons indexados → {IDX}'); sys.exit(0)

ep = Path(sys.argv[1]).resolve()
idx = json.loads(IDX.read_text(encoding='utf-8')) if IDX.exists() else {'itens': []}
if not IDX.exists(): print('AVISO: sem dados/sfx_indice.json — rode som.py --indexar (sem ele só entram os sons com arq: direto)')
for it in idx['itens']: it['_t'] = set(it['tok'])
def achar(cat, semente):
    if cat not in CATS: raise SystemExit(f'categoria de som desconhecida: {cat} (use uma de: {", ".join(CATS)}) ou arq:')
    for conj in CATS[cat][0]:
        c = sorted([it['arq'] for it in idx['itens'] if all(w in it['_t'] for w in conj)])
        if c: return c[int(hashlib.md5(f'{cat}{semente}'.encode()).hexdigest(), 16) % len(c)]
    return None

def ler(arq):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(arq), '-ac', '2', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32).reshape(-1, 2) / 32768.0
def filtrar(x, filtro):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', filtro, '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, np.float32).reshape(-1, 2)
def db(g): return 10 ** (g / 20)
def media_movel(x, w):
    # = np.convolve(x, np.ones(w) / w, mode='same'), em O(N) com soma acumulada (a convolução direta de 0,45 s levava ~6 min num vídeo de 98 s)
    c = np.concatenate([[0.0], np.cumsum(x, dtype=np.float64)]); i = np.arange(len(x)); h = (w - 1) // 2
    return ((c[np.minimum(i + h, len(x) - 1) + 1] - c[np.maximum(i + h - (w - 1), 0)]) / w).astype(np.float32)

tempos = json.loads((ep / 'audio' / 'tempos.json').read_text(encoding='utf-8'))
sons = json.loads((ep / 'audio' / 'sons.json').read_text(encoding='utf-8')) if (ep / 'audio' / 'sons.json').exists() else {'cues': [], 'camas': [], 'silencios': []}
rot = json.loads((ep / 'roteiro.json').read_text(encoding='utf-8')) if (ep / 'roteiro.json').exists() else {'elenco': {}}
vz = json.loads((RAIZ / 'dados' / 'vozes.json').read_text(encoding='utf-8-sig')) if (RAIZ / 'dados' / 'vozes.json').exists() else {'presets': {}}
if (ep / 'vozes.json').exists(): vz['presets'].update(json.loads((ep / 'vozes.json').read_text(encoding='utf-8-sig')).get('presets', {}))
dur = sons.get('duracao') or tempos['duracao']  # exatamente a duração do vídeo (o motor manda em sons.json)
N = int(dur * SR)
# 1) diálogo com efeito por personagem
voz = np.zeros((N, 2), np.float32)
for f in tempos['falas']:
    arq = ep / 'audio' / 'falas' / f.get('arquivo', f"F{f['id']:02d}.wav")
    if not arq.exists(): continue
    x = ler(arq)
    preset = vz['presets'].get(rot.get('elenco', {}).get(f['quem'], {}).get('voz', ''), {})
    efeito = preset.get('efeito') or ('sussurro' if f.get('estilo') == 'sussurro' else None)
    if f.get('estilo') in ('radio', 'telefone', 'mensagem'): efeito = f['estilo']
    if f.get('efeito'): efeito = f['efeito']   # {efeito longe} na fala (vozes.py) manda
    if efeito in FX_VOZ: x = filtrar(x, FX_VOZ[efeito])
    # nivela a fala: RMS só dos trechos com voz → -20 dBFS (grito +3,5 dB, sussurro −2,5 dB). Vozes do TTS saem com níveis
    # muito diferentes entre personagens; sem isso um personagem some e o outro estoura.
    w = int(0.03 * SR); e = np.sqrt(np.maximum(media_movel(x[:, 0] ** 2, w), 0))
    ativo = e > max(10 ** (-45 / 20), 0.08 * float(e.max()))
    if ativo.any():
        rms = float(np.sqrt((x[ativo, 0] ** 2).mean())); alvo = -20 + (3.5 if f.get('estilo') == 'grito' else -2.5 if f.get('estilo') == 'sussurro' else 0)
        x = x * db(float(np.clip(alvo - 20 * np.log10(rms + 1e-9), -10, 14)))
    if f.get('pan'):   # {pan -0.3}: estéreo de potência constante (centro = 1,0 nos dois lados)
        pn = float(np.clip(f['pan'], -1, 1)); x = x * np.array([np.sqrt((1 - pn) / 2) * np.sqrt(2), np.sqrt((1 + pn) / 2) * np.sqrt(2)], np.float32)
    i = int(f['ini'] * SR); j = min(N, i + len(x)); voz[i:j] += x[:j - i]
# realce de palavra (meta.realceVoz no planos.js): sobe só aquele trecho da voz, com rampa de 30 ms
for r in sons.get('realce', []):
    i, j = int(r['de'] * SR), min(N, int(r['ate'] * SR))
    if j - i > 8:
        g = np.full(j - i, db(r.get('db', 4))); rp = min((j - i) // 2, int(0.03 * SR)); g[:rp] = np.linspace(1, g[0], rp); g[-rp:] = np.linspace(g[0], 1, rp)
        voz[i:j] *= g[:, None]
# 2) camas (loop), com ducking pela fala e corte nos silêncios
camas = np.zeros((N, 2), np.float32)
for c in sons['camas']:
    arq = c.get('arq') or achar(c['cat'], c['de'])
    if not arq: print(f'  sem som para cama {c.get("cat")}'); continue
    x = ler(arq); i, j = int(c['de'] * SR), min(N, int(c['ate'] * SR)); L = j - i
    if L <= 0: continue
    rep = np.tile(x, (L // len(x) + 1, 1))[:L]
    g = db(CATS.get(c.get('cat'), ([], -20))[1]) * c.get('vol', 1)
    fade = np.minimum(1, np.minimum(np.arange(L) / (0.8 * SR), (L - np.arange(L)) / (0.8 * SR)))[:, None]
    camas[i:j] += rep * g * fade
# envelope da fala → ducking (−9 dB sob a voz, ataque 30 ms, soltura 450 ms)
env = np.sqrt(np.maximum(media_movel(voz[:, 0] ** 2, int(0.03 * SR)), 0))
falando = (env > 0.01).astype(np.float32)
sol = int(0.45 * SR); duck = media_movel(falando, sol); duck = np.clip(duck * 3, 0, 1)
camas *= (1 - duck * (1 - db(-9)))[:, None]
# 3) deixas
cues = np.zeros((N, 2), np.float32); usados = []
for c in sons['cues']:
    arq = c.get('arq') or achar(c['cat'], round(c['t'], 2))
    if not arq: print(f'  sem som para {c.get("cat")} em {c["t"]:.2f}s'); continue
    x = ler(arq)
    if c.get('dur'): x = x[:int(c['dur'] * SR)]
    if len(x) > int(4.0 * SR) and not c.get('dur'): x = x[:int(4.0 * SR)]
    k = np.ones(len(x)); fo = min(len(x), int(0.12 * SR)); k[-fo:] = np.linspace(1, 0, fo)
    g = db(CATS.get(c.get('cat'), ([], -10))[1]) * c.get('vol', 1)
    pan = c.get('pan', 0); pl, pr = np.sqrt((1 - pan) / 2) * 1.414, np.sqrt((1 + pan) / 2) * 1.414
    i = int(max(0, c['t']) * SR); j = min(N, i + len(x))
    cues[i:j, 0] += x[:j - i, 0] * k[:j - i] * g * pl; cues[i:j, 1] += x[:j - i, 1] * k[:j - i] * g * pr
    usados.append({'t': round(c['t'], 2), 'cat': c.get('cat'), 'arq': Path(arq).name})
# 4) silêncios: corta camas e deixas (a voz fica) — o "vácuo" antes do susto
for s in sons['silencios']:
    i, j = int(s['de'] * SR), min(N, int(s['ate'] * SR))
    if j - i > 4:
        r = np.zeros(j - i); e = max(1, min((j - i) // 2, int(0.04 * SR)))
        r[:e] = np.linspace(1, 0, e); r[-e:] = np.linspace(0, 1, e)
        camas[i:j] *= r[:, None]
        if not s.get('manterDeixas'): cues[i:j] *= r[:, None]
mix = voz + camas + cues
fo = int(0.12 * SR); mix[-fo:] *= np.linspace(1, 0, fo)[:, None]  # fim sem estalo
pre = ep / 'audio' / 'mix_pre.wav'
with wave.open(str(pre), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())
# 5) loudness previsível: mede (EBU R128), ganho fixo, limitador de pico com sobreamostragem (≈ true peak), confere e corrige 1 vez
L = cfg['loudness']
def medir(arq):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(arq), '-af', 'ebur128=framelog=quiet:peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    i = next((float(l.split('I:')[1].split()[0]) for l in e.splitlines() if l.strip().startswith('I:')), None)
    p = next((float(l.split('Peak:')[1].split()[0]) for l in e.splitlines() if l.strip().startswith('Peak:')), None)
    return i, p
lim = 10 ** (L['TP'] / 20)
final = ep / 'audio' / 'mix.wav'
i0, _ = medir(pre); fonte, ganho = pre, L['I'] - i0
for volta in range(3):
    tmp = ep / 'audio' / f'_mix{volta}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(fonte), '-af', f'volume={ganho:.2f}dB,aresample=192000,alimiter=limit={lim:.4f}:attack=2:release=80:level=disabled,aresample={SR}', '-ar', str(SR), str(tmp)], check=True)
    i1, p1 = medir(tmp)
    if fonte != pre: fonte.unlink()
    fonte = tmp
    if abs(i1 - L['I']) <= 0.5: break
    ganho = L['I'] - i1
fonte.replace(final); pre.unlink()
(ep / 'audio' / 'sons_usados.json').write_text(json.dumps(usados, ensure_ascii=False, indent=1), encoding='utf-8')
print(f"ok: audio/mix.wav ({dur:.1f} s, {len(usados)} deixas, {len(sons['camas'])} camas) loudness {i0:.1f} → {i1:.1f} LUFS, pico {p1:.1f} dBTP")
if abs(i1 - L['I']) > 1: print(f"AVISO: loudness {i1:.1f} longe do alvo {L['I']}: picos de efeito dominando (sem voz ou impacto alto demais) — baixe o vol dos impactos ou confira a voz")
