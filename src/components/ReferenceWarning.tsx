import { useTunerStore } from '../store/tunerStore';
import { updateWorkletTargets } from '../audio/AudioEngine';

/** Concert pitch. Anything else gets flagged on the main screen. */
export const STANDARD_A4 = 440;

/**
 * A header chip that appears whenever A4 isn't 440 Hz.
 *
 * The reference lives in the menu, and the +/− keys change it from anywhere
 * with no other sign that anything happened. Three stray presses put a
 * desktop user at 443 Hz without noticing, and every target moved with it.
 * Once before, a reference nobody could see got a handpan tuned to the wrong
 * pitch and sent back to its maker (1.3.6). So whenever A4 is off 440 it is
 * said on the main screen, in the warning colour, with a one-tap way back —
 * and the chip pops each time the value changes, so a keypress that moved
 * it is seen at the moment it happens.
 *
 * Deliberately not an alarm: someone tuning to 432 or 442 on purpose just
 * sees, all the time, which pitch they're working to.
 */
export function ReferenceWarning() {
  const referenceFreq = useTunerStore((s) => s.referenceFreq);
  if (Math.abs(referenceFreq - STANDARD_A4) < 1e-9) return null;

  const reset = () => {
    useTunerStore.getState().setReferenceFreq(STANDARD_A4);
    updateWorkletTargets();
  };

  return (
    <div
      role="status"
      // Keyed on the value: each change remounts it, which replays the pop.
      key={referenceFreq}
      className="ref-warning flex items-center gap-1.5 rounded-full pl-2.5 pr-1 py-0.5 shrink-0"
      style={{
        color: 'var(--accent-yellow)',
        background: 'color-mix(in srgb, var(--accent-yellow) 14%, transparent)',
        border: '1px solid color-mix(in srgb, var(--accent-yellow) 60%, transparent)',
      }}
      title={`The reference pitch is A4 = ${referenceFreq.toFixed(1)} Hz, not ${STANDARD_A4}. Every target is built from it.`}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
      <span className="text-xs font-semibold tabular-nums whitespace-nowrap">
        A4 = {referenceFreq.toFixed(1)} Hz
      </span>
      <button
        onClick={reset}
        className="text-[11px] font-semibold rounded-full px-2 py-0.5 whitespace-nowrap"
        style={{ background: 'var(--accent-yellow)', color: '#000' }}
        aria-label={`Reset reference pitch to ${STANDARD_A4} hertz`}
      >
        Reset to {STANDARD_A4}
      </button>
    </div>
  );
}
