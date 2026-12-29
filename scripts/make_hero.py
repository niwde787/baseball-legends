"""Cuts three film clips into the short, fast loop behind the front page.

Usage: python scripts/make_hero.py <pitch.mp4> <swing.mp4> <slide.mp4>        (needs ffmpeg)

The footage in the game is from Mixkit, under its Stock Video Free License: https://mixkit.co/license/#videoFree
  pitch  https://mixkit.co/free-stock-video/baseball-player-pitching-the-ball-856/
  swing  https://mixkit.co/free-stock-video/batter-hits-a-baseball-853/
  slide  https://mixkit.co/free-stock-video/baseball-player-slides-into-base-855/
Only swap in footage you have a license for: the game and this repository are public.

It writes wide.mp4, tall.mp4 (for phones, following the player) and hits.json to src/ui/hero.
Delete that folder and the drawn stadium plays instead.
"""
import json, os, subprocess, sys

PITCH, SWING, SLIDE = range(3)
# Each cut: which clip, from and to in the source, and how much to speed it up.
CUTS = [
    (PITCH, 7.55, 9.15, 2.0), (PITCH, 9.15, 10.35, 1.15),
    (SWING, 3.75, 4.5, 1.25), (SWING, 4.5, 6.45, 1.35),
    (SLIDE, 10.3, 12.0, 2.3), (SLIDE, 12.0, 15.0, 1.6),
]
# The logo takes a hit when the ball is let go, when the batted ball gets to it, and when the dirt buries the camera.
SLAMS = [(PITCH, 9.6), (SWING, 5.0), (SLIDE, 13.5)]
# The picture jolts at contact, and when the slide starts.
KICKS = [(SWING, 4.52), (SLIDE, 12.1)]
# The swing is mirrored so the ball flies at the logo.
MIRROR = {SWING}
# For wide screens: how much of the frame to keep, starting from the left, so the player stands clear of the headline.
KEEP = {PITCH: 1.0, SWING: 0.88, SLIDE: 0.84}
# For phones: where the player is, left to right, at moments in the source (before mirroring).
FOLLOW = {
    PITCH: [(7.4, .70), (8.2, .72), (8.7, .67), (9.15, .60), (9.6, .53), (10.4, .51)],
    SWING: [(3.7, .40), (4.4, .45), (5.0, .41), (5.6, .42), (6.2, .48), (6.5, .50)],
    SLIDE: [(10.0, .46), (15.0, .47)],
}
# Day for night: down and blue, with the whites still bright.
NIGHT = "curves=all='0/0.03 0.16/0.18 0.5/0.45 0.8/0.80 1/1',eq=saturation=0.85:contrast=1.06,colorbalance=rs=-0.05:gs=0.0:bs=0.14:rm=-0.06:bm=0.10:bh=0.02,vignette=PI/7"

files, out = sys.argv[1:4], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'ui', 'hero')
os.makedirs(out, exist_ok=True)

def path(points):
    """An ffmpeg expression that glides through (time, value) points."""
    text = str(points[-1][1])
    for (t0, a), (t1, b) in reversed(list(zip(points, points[1:]))): text = f'if(lt(t,{t1}),{a}+({b - a:.4f})*max(0,(t-{t0}))/{t1 - t0:.3f},{text})'
    return text

def build(name, size, frame, crf):
    chains = []
    for i, (clip, start, end, speed) in enumerate(CUTS):
        flip = 'hflip,' if clip in MIRROR else ''
        chains.append(f'[{clip}:v]trim={start}:{end},{frame(clip)},{flip}scale={size}:flags=lanczos,setsar=1,setpts=(PTS-STARTPTS)/{speed},fps=30,{NIGHT}[v{i}]')
    joined = ''.join(f'[v{i}]' for i in range(len(CUTS)))
    inputs = [a for f in files for a in ('-i', f)]
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', ';'.join(chains) + f';{joined}concat=n={len(CUTS)}:v=1,fade=t=in:d=0.2[out]', '-map', '[out]', '-an',
                    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', str(crf), '-g', '60', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'{out}/{name}.mp4'], check=True)
    print(f'{name}: {os.path.getsize(f"{out}/{name}.mp4") / 1e6:.1f} MB')

def wide(clip):
    k = KEEP[clip]
    left = 1 - k if clip in MIRROR else 0  # the side that ends up on the left
    return f"crop=iw*{k}:ih*{k}:iw*{left}:ih*{(1 - k) * 0.6}"

build('wide', '1280:720', wide, 27)
build('tall', '768:1024', lambda clip: f"crop=810:1080:x='min(1110,max(0,1920*({path(FOLLOW[clip])})-405))':y=0", 27)

def when(moments):
    """Turns moments in the source clips into seconds in the finished loop."""
    found, at = [], 0.0
    for clip, start, end, speed in CUTS:
        found += [round(at + (m - start) / speed, 2) for c, m in moments if c == clip and start <= m < end]
        at += (end - start) / speed
    return sorted(found), at
slams, length = when(SLAMS)
json.dump({'slam': slams, 'kick': when(KICKS)[0]}, open(f'{out}/hits.json', 'w'))
print(f'{length:.1f} seconds, logo hit at {slams}, jolts at {when(KICKS)[0]}')
