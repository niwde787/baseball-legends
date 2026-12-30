import type { PlayEvent } from '../../engine/types';
import type { files } from './files';

export type SoundName = keyof typeof files;
/** `at` is seconds from now. */
export interface Cue { name: SoundName; at: number; gain: number }

const cue = (name: SoundName, at: number, gain: number): Cue => ({ name, at, gain });

/**
 * What a play sounds like. The home crowd is the loud one: visitors get a smaller cheer from their own fans, over a groan.
 * `quick` drops the bat and glove, which would pile up at the fastest speed.
 */
export function cuesFor(event: PlayEvent, { quick = false, homeWon = false } = {}): Cue[] {
  if (event.kind === 'final') return homeWon ? [cue('cheerBig', 0, 1)] : [cue('groan', 0, 0.8), cue('cheerMedium', 0.3, 0.45)];
  const home = !event.top;
  const cues: Cue[] = [];
  const crowd = (big: SoundName, at: number, gain = 1) => cues.push(...(home ? [cue(big, at, gain)] : [cue('groan', at, 0.7 * gain), cue(big === 'cheerBig' ? 'cheerMedium' : 'cheerSmall', at + 0.1, 0.6 * gain)]));
  // Good news for whoever is pitching.
  const stop = (big: SoundName, at: number, gain = 1) => cues.push(...(home ? [cue('cheerSmall', at, 0.35 * gain), cue('groan', at, 0.6 * gain)] : [cue(big, at, gain)]));

  if (event.kind === 'steal') {
    if (event.outs === 3 || event.bases.every((b) => b === null)) stop('cheerSmall', 0.2, 0.8); else crowd('cheerSmall', 0.2, 0.8);
    return cues;
  }
  if (event.kind === 'wild') { crowd(event.runs ? 'cheerMedium' : 'cheerSmall', 0.2, 0.7); return cues; }
  if (event.kind !== 'play') return cues;
  const { outcome } = event;
  const runs = event.runs ?? 0;
  if (!quick) {
    if (outcome === 'homer') cues.push(cue('crackBig', 0, 1));
    else if (outcome === 'walk' || outcome === 'strikeout' || outcome === 'hitByPitch') cues.push(cue('glove', 0, 0.7));
    else cues.push(cue('crack', 0, outcome === 'double' || outcome === 'triple' ? 0.95 : 0.75));
    if (outcome === 'out' || outcome === 'sacFly' || outcome === 'fieldersChoice') cues.push(cue('glove', 0.6, 0.4));
    if (outcome === 'doublePlay') cues.push(cue('glove', 0.45, 0.5), cue('glove', 0.85, 0.6));
  }
  if (outcome === 'homer') crowd('cheerBig', 0.35);
  else if (outcome === 'doublePlay') stop('cheerMedium', 0.95, 0.85);
  else if (runs > 0) crowd(runs > 1 ? 'cheerBig' : 'cheerMedium', 0.4, runs > 1 ? 0.85 : 0.9);
  else if (outcome === 'double' || outcome === 'triple') crowd('cheerMedium', 0.3, 0.8);
  else if (outcome === 'single') crowd('cheerSmall', 0.3, 0.6);
  else if (outcome === 'strikeout') stop('cheerSmall', 0.15, event.outs === 3 ? 0.8 : 0.5);
  return cues;
}

/** The murmur rises when it's late and close, and more so with men on. From 0.6 to 1. */
export function tension(event: PlayEvent): number {
  const close = Math.abs(event.score.home - event.score.away) <= 2;
  const late = event.inning >= 7;
  return 0.6 + (close && late ? 0.2 : 0) + (close && event.bases[1] ? 0.1 : 0) + (close && event.bases[2] ? 0.1 : 0);
}
