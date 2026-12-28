import type { Cue, SoundName } from './cues';

const AMBIENCE = 0.5;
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

/** What the speaker button shows. `waiting` means the browser wants a tap first. */
export type SoundStatus = 'off' | 'waiting' | 'on' | 'failed';
let failure = '';
let status: SoundStatus = 'waiting';
const listeners = new Set<() => void>();
function report() {
  const next: SoundStatus = !on ? 'off' : failure ? 'failed' : context?.state === 'running' ? 'on' : 'waiting';
  if (next === status) return;
  status = next;
  for (const tell of listeners) tell();
}
const fail = (error: unknown) => { failure = error instanceof Error ? `${error.name}: ${error.message}` : String(error); report(); };

/**
 * iPhones mute Web Audio when the phone is on silent, but not an <audio> element. While one is playing, the whole page counts
 * as media and is heard. This one loops two seconds of noise far too faint to hear. Setting the audio session type does the same job
 * on its own page, but may be ignored inside another app's frame, so both are used.
 */
let carrier: HTMLAudioElement | null = null;
function makeCarrier(): HTMLAudioElement {
  const rate = 8000;
  const samples = rate * 2;
  const wav = new DataView(new ArrayBuffer(44 + samples * 2));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) wav.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); wav.setUint32(4, 36 + samples * 2, true); text(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true);
  text(36, 'data'); wav.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) wav.setInt16(44 + i * 2, i % 2 ? 1 : -1, true);
  const audio = new Audio(URL.createObjectURL(new Blob([wav.buffer], { type: 'audio/wav' })));
  audio.loop = true;
  audio.setAttribute('playsinline', '');
  audio.disableRemotePlayback = true;
  return audio;
}
/** Only runs while there's a game to hear, so it doesn't hold on to the phone's speaker. */
function carry() {
  if (on && wanted > 0 && !document.hidden) { carrier ??= makeCarrier(); void carrier.play().catch(() => { /* the next tap tries again */ }); } else carrier?.pause();
}

/** Browsers only allow sound after a tap, so this runs from one, never on its own. */
function wake() {
  if (!on) return;
  try {
    if (!context) {
      failure = '';
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
      context = new AudioContext();
      context.onstatechange = report;
      master = context.createGain();
      // Keeps a grand slam from distorting.
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.ratio.value = 12;
      master.connect(limiter).connect(context.destination);
      sounds = import('./files').then(async ({ files }) => Object.fromEntries(await Promise.all(Object.entries(files).map(async ([name, uri]) => [name, await decode(uri)]))) as Record<SoundName, AudioBuffer>);
      sounds.catch(fail);
    }
    // Besides `suspended`, iPhones have `interrupted`, after a call or an alarm.
    if (context.state !== 'running' && !document.hidden) void context.resume().then(report, () => {});
    carry();
  } catch (error) { context = null; fail(error); }
  report();
}

/** Starts over with a new sound system. A phone call can leave the old one silent for good. */
function rebuild() {
  const level = wanted;
  void context?.close().catch(() => {});
  clearTimeout(goingHome);
  context = null; sounds = null; ambience = null; voices = []; cheeringUntil = 0;
  wake();
  sound.murmur(level);
}

const fade = (gain: GainNode, to: number, seconds: number) => {
  const t = context!.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setTargetAtTime(to, t, seconds / 3);
};

export const sound = {
  /** Call once. Any tap wakes the sound up, and a hidden tab goes quiet. */
  listen() {
    const taps = ['click', 'touchend', 'keydown'] as const;
    const pause = () => { carry(); if (!context) return; if (document.hidden) void context.suspend().catch(() => {}); else if (on) void context.resume().catch(() => {}); };
    for (const tap of taps) addEventListener(tap, wake, true);
    document.addEventListener('visibilitychange', pause);
    return () => { for (const tap of taps) removeEventListener(tap, wake, true); document.removeEventListener('visibilitychange', pause); };
  },

  setOn(value: boolean) {
    on = value;
    carry();
    if (context) fade(master, on ? 1 : 0, 0.15);
    report();
  },

  /** The speaker button. Turning sound on answers with a cheer, so you know right away that it works. */
  greet() {
    on = true;
    rebuild();
    const now = context;
    void sounds?.then(() => { if (context === now && on) sound.play([{ name: 'cheerMedium', at: 0, gain: 0.9 }]); }).catch(() => {});
  },

  status: () => status,
  failure: () => failure,
  subscribe(tell: () => void) { listeners.add(tell); return () => { listeners.delete(tell); }; },

  /** Sets the crowd murmur, 0 to 1. Zero sends everyone home. */
  murmur(level: number, seconds = 1.2) {
    wanted = level;
    if (level > 0) carry(); else setTimeout(() => { if (wanted === 0) carry(); }, seconds * 1000);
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
    }).catch(fail);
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
    }).catch(fail);
  },
};
