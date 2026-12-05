import type { CSSProperties } from 'react';
import type { Cell } from '../../../game/boardGeometry';

export const FRAME: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '10px 12px',
  borderRadius: 6,
  border: '1px solid rgb(var(--accent-cyan-rgb) / 0.22)',
  background: 'rgba(5, 2, 18, 0.55)',
};

export const ROW: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 6,
  fontFamily: 'var(--font-mono)',
  fontSize: '0.78rem',
  lineHeight: 1,
};

export const CELL: CSSProperties = {
  minWidth: 32,
  height: 32,
  padding: '0 8px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 4,
  border: '1px solid rgb(var(--accent-cyan-rgb) / 0.35)',
  background: 'rgb(var(--accent-cyan-rgb) / 0.1)',
  color: 'var(--text-main)',
  fontWeight: 'bold',
  whiteSpace: 'nowrap',
};

export const MUTED: CSSProperties = {
  ...CELL,
  border: '1px solid rgb(var(--ink-rgb) / 0.16)',
  background: 'rgb(var(--ink-rgb) / 0.04)',
  color: 'var(--text-muted)',
};

export const STAR: CSSProperties = {
  ...CELL,
  border: '1px solid var(--accent-yellow)',
  background: 'rgb(var(--accent-yellow-rgb) / 0.14)',
  color: 'var(--accent-yellow)',
};

export const RULES_VISUALS_CSS = `
@keyframes rulesSixMove {
  0%, 100% { transform: translateX(0); }
  50% { transform: translateX(4px); }
}
@keyframes rulesClashPulse {
  0%, 100% { opacity: 0.72; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.07); }
}
.rules-six-move { animation: rulesSixMove 0.9s ease-in-out infinite; }
.rules-clash-countdown { animation: rulesClashPulse 1.1s ease-in-out infinite; }
@media (max-width: 600px) {
  .rules-seq-arrow { display: none; }
}
@media (max-width: 420px) {
  .rules-tablet-card { display: none; }
}
.rules-wall-breaker-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 0.62fr);
  align-items: center;
  column-gap: 1cm;
  row-gap: 14px;
  width: 100%;
  max-width: 500px;
  margin: 0 auto;
}
.rules-wall-breaker-board {
  width: 100%;
  min-width: 0;
}
.rules-wall-breaker-panels {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.rules-wall-breaker-state {
  min-width: 0;
}
.rules-wall-breaker-state--off { order: 1; }
.rules-wall-breaker-toggle { order: 2; }
.rules-wall-breaker-state--on { order: 3; }
.rules-wall-breaker-toggle {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  color: var(--accent-yellow);
  text-align: center;
}
.rules-wall-breaker-arrow { display: block; }
@media (max-width: 520px) {
  .rules-wall-breaker-layout {
    grid-template-columns: minmax(0, 1fr);
    max-width: 320px;
    gap: 10px;
  }
  .rules-wall-breaker-panels {
    flex-flow: row wrap;
    justify-content: center;
    align-items: stretch;
  }
  .rules-wall-breaker-state {
    flex: 1 1 120px;
    max-width: 160px;
  }
  .rules-wall-breaker-state--off { order: 1; }
  .rules-wall-breaker-state--on { order: 2; }
  .rules-wall-breaker-toggle {
    order: 3;
    flex: 0 0 100%;
  }
  .rules-wall-breaker-arrow { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .rules-six-move,
  .rules-clash-countdown { animation: none; }
}
`;

export const SUBLABEL: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: '0.6rem',
  letterSpacing: '0.14em',
  lineHeight: 1.2,
  textTransform: 'uppercase',
  color: 'var(--text-muted)',
};

export const CLASH_RED = 'var(--clash-red, #e05050)';
export const CLASH_BLUE = 'var(--clash-blue, #4a92e0)';

// A scaled-down version of the real ClashOverlay card: the same card surface, the
// same top plate row, and the two bars side by side under their own key badges.
export const CLASH_CARD: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  gap: 7,
  minWidth: 0,
  padding: '9px 10px',
  borderRadius: 12,
  border: 'var(--card-border-style)',
  background: 'var(--bg-card)',
  boxShadow: 'var(--box-shadow)',
};

export const DICE_PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export const ATTACKER_CELL: Cell = { r: 6, c: 2 };
export const TARGET_CELL: Cell = { r: 6, c: 4 };
