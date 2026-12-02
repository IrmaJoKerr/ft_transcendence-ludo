import type { CSSProperties } from 'react';
import { CLASH_SWITCH_FLIP_MS } from '../timing';

// Static clash key box: identical for every key so the border never hugs the glyph.
// Sized from Atkinson Hyperlegible Bold at 54px, with 2mm clearance from the 2px
// border on all sides. Width 67px, height 61px; the game doc carries the derivation.
export const KEY_BADGE_W = 67;
export const KEY_BADGE_H = 61;

// Large bold key chip — fixed static border, highlighted for the owning player, dimmed otherwise.
export function KeyBadge({
  label,
  emphasized,
  flipping = false,
  flash = false,
}: {
  label: string;
  emphasized: boolean;
  flipping?: boolean;
  // One border flash as the new letter lands.
  flash?: boolean;
}) {
  const face: CSSProperties = {
    display: 'grid',
    placeItems: 'center',
    borderRadius: 10,
    fontSize: 54,
    fontWeight: 700,
    textTransform: 'uppercase',
    lineHeight: 1,
    width: KEY_BADGE_W,
    height: KEY_BADGE_H,
    fontFamily: "'Atkinson Hyperlegible Next', sans-serif",
    border: `2px solid ${emphasized ? 'var(--accent-yellow)' : 'var(--text-muted)'}`,
    color: emphasized ? 'var(--text-main)' : 'var(--text-muted)',
    boxShadow: flash || emphasized ? '0 0 14px var(--accent-yellow)' : 'none',
    // The return leg uses an overshooting curve, so the incoming face lands just past its resting size
    // and settles: the "1.06 and back" bounce, in one transition.
    transition: `transform ${CLASH_SWITCH_FLIP_MS}ms cubic-bezier(.3, 1.5, .5, 1), opacity ${CLASH_SWITCH_FLIP_MS}ms linear, box-shadow 160ms linear`,
    transform: `rotateY(${flipping ? 90 : 0}deg) scale(${flipping ? 0.96 : 1})`,
    opacity: flipping ? 0.45 : 1,
  };
  return (
    <div
      style={{
        marginTop: 12,
        display: 'inline-block',
        width: KEY_BADGE_W,
        height: KEY_BADGE_H,
        perspective: 600,
      }}
    >
      <div style={face}>{label === 'Space' ? 'SPACE' : label.toUpperCase()}</div>
    </div>
  );
}

