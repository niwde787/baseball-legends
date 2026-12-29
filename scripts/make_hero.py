"""Cuts a film clip into the short, fast loop behind the front page.

Usage: python scripts/make_hero.py <video file>        (needs ffmpeg)

Only use footage you have a license for: the game and this repository are public.
It writes src/ui/hero/clip.mp4 and hits.json. Delete that folder to go back to the drawn stadium.
"""
import json, os, subprocess, sys

# Each cut: start and end in the source, in seconds, how much to speed it up, and the moment something is hit.
CUTS = [
    (41.2, 44.5, 2.8, 44.1),  # the pitcher winds up and lets go
    (2.3, 3.6, 1.7, None),    # the ball comes in
    (3.6, 6.2, 1.5, 3.62),    # contact, and the follow-through
    (14.4, 16.0, 2.2, None),  # the slide
    (16.0, 20.5, 2.4, 16.05), # foot on the plate, dust everywhere
]

source, out = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'src', 'ui', 'hero')
os.makedirs(out, exist_ok=True)
parts, hits, at = [], [], 0.0
for i, (start, end, speed, hit) in enumerate(CUTS):
    parts.append(f'[0:v]trim={start}:{end},setpts=(PTS-STARTPTS)/{speed},fps=25,scale=1280:-2:flags=lanczos,setsar=1[v{i}]')
    if hit is not None: hits.append(round(at + (hit - start) / speed, 2))
    at += (end - start) / speed
joined = ''.join(f'[v{i}]' for i in range(len(CUTS)))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', source, '-filter_complex', ';'.join(parts) + f';{joined}concat=n={len(CUTS)}:v=1[out]', '-map', '[out]', '-an',
                '-c:v', 'libx264', '-preset', 'slow', '-crf', '29', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'{out}/clip.mp4'], check=True)
json.dump(hits, open(f'{out}/hits.json', 'w'))
print(f'{at:.1f} seconds, {os.path.getsize(out + "/clip.mp4") / 1e6:.1f} MB, hits at {hits}')
