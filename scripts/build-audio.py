#!/usr/bin/env python3
"""
Builds public/audio/ from the downloaded source packs. The originals are not in the repo (see CREDITS.md for where each
one comes from). Re-run after changing a recipe:

  python3 -I scripts/build-audio.py <folder with the unpacked sources> [--only name,name]

`--only` rebuilds just the named effects and tracks (AAC encodes are repeatable, so a full run changes nothing that did not change).

The folder holds: kenney_interfaceSounds/, sci-fi_sounds/, RPGsounds_Kenney/ (the unpacked Kenney zips, from OpenGameArt),
fs/ (the Freesound previews, named by their ids as in the recipes below) and the music MP3s: Penumbra.mp3, Unraveling.mp3, AndThenWeRest.mp3.
Needs ffmpeg. Every effect is trimmed, filtered gently and peak-normalised to -3 dBFS, then written as mono AAC (.m4a).
Music is loudness-normalised and written as 128 kbps stereo AAC.
"""
import os, re, subprocess, sys

SRC = os.path.abspath(sys.argv[1])
ONLY = set(sys.argv[sys.argv.index('--only') + 1].split(',')) if '--only' in sys.argv else None
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio')
K = lambda n: f'{SRC}/kenney_interfaceSounds/Audio/{n}.ogg'
S = lambda n: f'{SRC}/sci-fi_sounds/Audio/{n}.ogg'
R = lambda n: f'{SRC}/RPGsounds_Kenney/OGG/{n}.ogg'
F = lambda n: f'{SRC}/fs/{n}'

# name: (source, start s, length s or None, extra filter, fade-out s)
SFX = {
    # recorded instruments, played at different pitches (playbackRate) for the chimes and the stars
    'chime':      (F('691805_5309408-hq.mp3'), 0, 2.4, 'lowpass=f=6000', 0.9),     # Freesound 691805, kalimba G4
    'glock':      (F('693357_5309408-hq.mp3'), 0, 2.2, 'lowpass=f=6500', 0.8),     # Freesound 693357, glockenspiel G4
    'bowl':       (F('398285_2351866-hq.mp3'), 12.9, 7.0, 'lowpass=f=5000', 2.5),  # Freesound 398285, singing bowl
    'harp':       (F('490831_10350281-hq.mp3'), 0, 0.62, 'lowpass=f=6000', 0.15),  # Freesound 490831, harp glissando
    'thud':       (F('512241_7704891-hq.mp3'), 0, 0.8, 'lowpass=f=1100', 0.35),    # Freesound 512241
    'boing':      (F('34852_229898-hq.mp3'), 3.0, 0.9, 'lowpass=f=3000', 0.25),    # Freesound 34852
    'whoosh':     (F('816261_5287430-hq.mp3'), 0, 0.47, 'lowpass=f=3500', 0.12),   # Freesound 816261
    'whoosh-rev': (F('816261_5287430-hq.mp3'), 0, 0.47, 'lowpass=f=3500,areverse', 0.04),
    # Kenney Interface Sounds
    'button':     (K('back_002'), 0, None, 'lowpass=f=3000', 0),
    'select':     (K('select_004'), 0, None, 'lowpass=f=2500', 0.1),
    'settle':     (K('select_005'), 0, None, 'lowpass=f=2500', 0.1),
    'open':       (K('maximize_008'), 0, None, 'lowpass=f=3000', 0.05),
    'close':      (K('minimize_008'), 0, None, 'lowpass=f=3000', 0.05),
    'up':         (K('maximize_009'), 0, None, 'lowpass=f=3500', 0.05),
    'down':       (K('minimize_009'), 0, None, 'lowpass=f=3500', 0.05),
    'tock':       (K('click_002'), 0, None, 'lowpass=f=1500', 0),
    'glass':      (K('glass_001'), 0, None, 'lowpass=f=4000', 0.1),
    'glass2':     (K('glass_003'), 0, None, 'lowpass=f=4000', 0.05),
    'ripple':     (K('glass_004'), 0, None, 'lowpass=f=2800', 0.3),
    'pluck':      (K('pluck_002'), 0, None, 'lowpass=f=3500', 0.05),
    'confirm':    (K('confirmation_001'), 0, None, 'lowpass=f=3500', 0.1),
    'drop':       (K('drop_002'), 0, None, 'lowpass=f=2500', 0.05),
    'drop2':      (K('drop_003'), 0, None, 'lowpass=f=2500', 0.05),
    'question':   (K('question_004'), 0, None, 'lowpass=f=3000', 0.1),
    'nope':       (K('error_005'), 0, None, 'lowpass=f=1800', 0.2),
    # Kenney RPG Audio
    'cloth':      (R('cloth3'), 0, None, 'lowpass=f=4000', 0.05),
    'step1':      (R('footstep04'), 0, 0.25, 'lowpass=f=2500', 0.05),
    'step2':      (R('footstep08'), 0, 0.25, 'lowpass=f=2500', 0.05),
    'latch':      (R('metalLatch'), 0, None, 'lowpass=f=3500', 0.05),
    # Kenney Sci-fi Sounds, looped by the kit with a crossfade: the soft hum near the nucleus
    'hum':        (S('spaceEngineLow_000'), 0, 5.0, 'lowpass=f=900', 0),
    # Freesound 482167, an underwater recording, looped by the kit: the swim
    'swim':       (F('482167_4838691-hq.mp3'), 20, 8.0, 'lowpass=f=1800', 0),
    # Matter 1 (the states of matter). The loops are short and steady; the kit crossfades them at the seam.
    'bubbles':    (F('370217_5051822-hq.mp3'), 2.0, 8.0, 'lowpass=f=3500', 0),    # Freesound 370217, boiling water loop
    'steam':      (F('453462_612689-hq.mp3'), 6.0, 8.0, 'lowpass=f=4500', 0),     # Freesound 453462, steam pipes hiss
    'wind':       (F('697217_7678208-hq.mp3'), 10.0, 8.0, 'lowpass=f=2500', 0),   # Freesound 697217, gentle wind: the rising air
    'crackle':    (F('814061_16787921-hq.mp3'), 0.5, 7.0, 'highpass=f=90,lowpass=f=3000,acompressor=threshold=-32dB:ratio=6:attack=3:release=60', 0),   # Freesound 814061, hum and crackle: the plasma
    'icecrack':   (F('262635_3175560-hq.mp3'), 0, 1.1, 'lowpass=f=3200', 0.3),    # Freesound 262635, ice cracking
    'zap':        (F('136542_1206321-hq.mp3'), 0, 0.75, 'lowpass=f=2400', 0.4),   # Freesound 136542, a small electric zap, softened
}


def run(args):
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"{' '.join(args[:6])}...\n{r.stderr[-600:]}")
    return r.stderr


def peak_db(pre, path, af):
    out = run(['ffmpeg', '-hide_banner', *pre, '-i', path, '-af', af + ',volumedetect', '-f', 'null', '-'])
    return float(re.search(r'max_volume: (-?[\d.]+) dB', out).group(1))


def length_of(pre, path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', '-i', path], capture_output=True, text=True).stdout
    return float(out.strip())


os.makedirs(f'{OUT}/sfx', exist_ok=True)
os.makedirs(f'{OUT}/music', exist_ok=True)
for name, (src, start, length, flt, fade) in SFX.items():
    if ONLY and name not in ONLY:
        continue
    pre = ['-ss', str(start)] + (['-t', str(length)] if length else [])
    chain = f'aformat=channel_layouts=mono,{flt}' if flt else 'aformat=channel_layouts=mono'
    # measure the peak of the filtered clip, then bring it to -3 dBFS and fade the end
    dur = length or length_of(pre, src) - start
    pk = peak_db(pre, src, chain)
    gain = -3.0 - pk
    af = f'{chain},volume={gain:.2f}dB' + (f',afade=t=out:st={max(0, dur - fade):.3f}:d={fade}' if fade else '') + ',alimiter=limit=0.7'
    run(['ffmpeg', '-y', '-hide_banner', *pre, '-i', src, '-af', af, '-ar', '44100', '-ac', '1', '-c:a', 'aac', '-b:a', '80k', f'{OUT}/sfx/{name}.m4a'])
    print(f'sfx/{name}.m4a  {os.path.getsize(f"{OUT}/sfx/{name}.m4a") / 1024:.1f} KB  (peak was {pk:.1f} dB)')

for name, src in (('penumbra', 'Penumbra.mp3'), ('unraveling', 'Unraveling.mp3'), ('and-then-we-rest', 'AndThenWeRest.mp3')):
    if ONLY and name not in ONLY:
        continue
    # about -23 LUFS: the kit sets how loud the music sits under the effects
    run(['ffmpeg', '-y', '-hide_banner', '-i', f'{SRC}/{src}', '-vn', '-map_metadata', '-1', '-af', 'loudnorm=I=-23:TP=-2:LRA=11', '-ar', '44100', '-ac', '2', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', f'{OUT}/music/{name}.m4a'])
    print(f'music/{name}.m4a  {os.path.getsize(f"{OUT}/music/{name}.m4a") / 1048576:.2f} MB')
