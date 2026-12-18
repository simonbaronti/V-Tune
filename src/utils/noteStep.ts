import { NOTE_NAMES } from './notes';
import type { HandpanScale } from '../data/scales';

export interface NotePick {
  name: string;
  octave: number;
}

/** The picker's octave range (OCT −/+ stops at 0 and 8). */
const MIN_MIDI = 12; // C0
const MAX_MIDI = 119; // B8

const midiOf = (n: NotePick) => (n.octave + 1) * 12 + NOTE_NAMES.indexOf(n.name);
const fromMidi = (midi: number): NotePick => ({
  name: NOTE_NAMES[midi % 12],
  octave: Math.floor(midi / 12) - 1,
});

/**
 * The note one step above (dir 1) or below (dir -1) the current target.
 *
 * Chromatic: the next semitone. With a scale chosen: the next note *of that
 * scale*, in pitch order — bottom notes included, because they're notes you
 * tune like any other. If the current target isn't in the scale (picked with
 * the letter keys, say), the step lands on the nearest scale note in the
 * direction pressed, so the first press always takes you onto the scale.
 *
 * Returns null at either end rather than wrapping: jumping from the top of a
 * 17-note scale to the ding is a big, surprising leap for a key that means
 * "one step".
 */
export function stepNote(
  current: NotePick | null,
  dir: 1 | -1,
  scale: HandpanScale | null,
): NotePick | null {
  if (scale) {
    const notes = [...scale.notes].sort((a, b) => midiOf(a) - midiOf(b));
    if (!current) return scale.notes[scale.dingIndex] ?? notes[0] ?? null;
    const cur = midiOf(current);
    const next =
      dir > 0
        ? notes.find((n) => midiOf(n) > cur)
        : [...notes].reverse().find((n) => midiOf(n) < cur);
    return next ? { name: next.name, octave: next.octave } : null;
  }
  if (!current) return { name: 'A', octave: 4 };
  const midi = midiOf(current) + dir;
  if (midi < MIN_MIDI || midi > MAX_MIDI) return null;
  return fromMidi(midi);
}
