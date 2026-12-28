import type { Cue, SoundName } from './cues';

const AMBIENCE = 0.34;
const EFFECTS = 0.8;

let context: AudioContext | null = null;
let master: GainNode;
let sounds: Promise<Record<SoundName, AudioBuffer>> | null = null;
let ambience: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let voices: { gain: GainNode; source: AudioBufferSourceNode; crowd: boolean }[] = [];
let on = true;
/** Until then, a big cheer has the floor and small reactions wait their turn. */
let cheeringUntil = 0;
/** The murmur someone wants right now. It may still be loading. */
let wanted = 0;
let goingHome: ReturnType<typeof setTimeout> | undefined;

const decode = async (uri: string) => {
  const bytes = Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  return context!.decodeAudioData(bytes.buffer);
};

/** Browsers only allow sound after a tap, so this runs from one. */
function wake() {
  if (!on) return;
  try {
    if (!context) {
      // Play alongside the user's own music, and respect the phone's silent switch.
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'ambient';
      context = new AudioContext();
      master = context.createGain();
      // Keeps a grand slam from distorting.
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.ratio.value = 12;
      master.connect(limiter).connect(context.destination);
      sounds = import('./files').then(async ({ files }) => Object.fromEntries(await Promise.all(Object.entries(files).map(async ([name, uri]) => [name, await decode(uri)]))) as Record<SoundName, AudioBuffer>);
      sounds.catch(() => { /* no sound, and the game carries on */ });
    }
    if (context.state !== 'running' && !document.hidden) void context.resume().catch(() => {});
  } catch { context = null; }
}

const fade = (gain: GainNode, to: number, seconds: number) => {
  const t = context!.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setTargetAtTime(to, t, seconds / 3);
};

export const sound = {
  /** Call once. Any tap wakes the sound up, and a hidden tab goes quiet. */
  listen() {
    const pause = () => { if (!context) return; if (document.hidden) void context.suspend(); else if (on) void context.resume().catch(() => {}); };
    addEventListener('click', wake, true);
    addEventListener('keydown', wake, true);
    document.addEventListener('visibilitychange', pause);
    return () => { removeEventListener('click', wake, true); removeEventListener('keydown', wake, true); document.removeEventListener('visibilitychange', pause); };
  },

  setOn(value: boolean) {
    on = value;
    if (on) wake();
    if (context) fade(master, on ? 1 : 0, 0.15);
  },

  /** Sets the crowd murmur, 0 to 1. Zero sends everyone home. */
  murmur(level: number, seconds = 1.2) {
    wanted = level;
    if (!context || !sounds) return;
    clearTimeout(goingHome);
    if (ambience) {
      fade(ambience.gain, level * AMBIENCE, seconds);
      // Once it has faded out, stop it for real so it costs no battery.
      if (level === 0) goingHome = setTimeout(() => { ambience?.source.stop(); ambience = null; }, seconds * 2000);
      return;
    }
    if (level === 0) return;
    void sounds.then(({ ambience: buffer }) => {
      if (ambience || !context || wanted === 0) return;
      const source = new AudioBufferSourceNode(context, { buffer, loop: true, loopStart: 1, loopEnd: 17 });
      const gain = new GainNode(context, { gain: 0 });
      source.connect(gain).connect(master);
      source.start(0, 1 + Math.random() * 15);
      ambience = { source, gain };
      fade(gain, wanted * AMBIENCE, 1.2);
    }).catch(() => {});
  },

  play(all: readonly Cue[]) {
    if (!on || !context || !sounds || context.state !== 'running' || all.length === 0) return;
    const asked = context.currentTime;
    void sounds.then((buffers) => {
      // Sounds that took too long to load would land on the wrong play.
      if (!context || context.currentTime - asked > 0.5) return;
      const now = context.currentTime;
      const isCrowd = (name: SoundName) => !name.startsWith('crack') && name !== 'glove';
      const floor = all.some((c) => c.name === 'cheerBig') ? 3.5 : all.some((c) => c.name === 'cheerMedium') ? 2 : 0;
      const cues = floor === 0 && now < cheeringUntil ? all.filter((c) => !isCrowd(c.name)) : all;
      if (floor > 0) cheeringUntil = now + floor;
      // A new reaction takes over from the last one, so they never stack up.
      if (cues.some((c) => isCrowd(c.name))) for (const v of voices) if (v.crowd) { fade(v.gain, 0, 0.7); v.source.stop(now + 1.4); }
      for (const { name, at, gain: level } of cues) {
        // Nobody hits or catches two balls exactly alike.
        const source = new AudioBufferSourceNode(context, { buffer: buffers[name], playbackRate: 0.96 + Math.random() * 0.08 });
        const gain = new GainNode(context, { gain: level * EFFECTS });
        source.connect(gain).connect(master);
        source.start(now + at);
        const voice = { source, gain, crowd: isCrowd(name) };
        voices.push(voice);
        source.onended = () => { voices = voices.filter((v) => v !== voice); };
      }
    }).catch(() => {});
  },
};
