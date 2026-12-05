import type { ReactNode } from 'react';
import { MINI_BOARD_CSS } from '../MiniBoard';
import { DICE_PIPS, FRAME, RULES_VISUALS_CSS, SUBLABEL } from './styles';

export function Arrow() {
  return (
    <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
      →
    </span>
  );
}

export function SequenceArrow() {
  return (
    <span
      aria-hidden="true"
      className="rules-seq-arrow"
      style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}
    >
      →
    </span>
  );
}

export function Diagram({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" style={FRAME}>
      <style>{MINI_BOARD_CSS + RULES_VISUALS_CSS}</style>
      {children}
    </div>
  );
}

export function DiceFace({
  value,
  size = 34,
  tone = 'var(--accent-yellow)',
}: {
  value: number;
  size?: number;
  tone?: string;
}) {
  const pips = new Set(DICE_PIPS[value] ?? []);
  const pad = Math.max(3, Math.round(size * 0.13));
  const gap = Math.max(2, Math.round(size * 0.06));
  return (
    <span
      style={{
        width: size,
        height: size,
        padding: pad,
        boxSizing: 'border-box',
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gridTemplateRows: 'repeat(3, 1fr)',
        gap,
        flex: '0 0 auto',
        borderRadius: Math.max(4, Math.round(size * 0.16)),
        border: `1.5px solid ${tone}`,
        background: 'rgb(var(--bg-void-rgb) / 0.88)',
        boxShadow: `0 0 8px color-mix(in srgb, ${tone} 36%, transparent), inset 0 0 6px rgb(255 255 255 / 0.04)`,
      }}
    >
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} style={{ display: 'grid', placeItems: 'center' }}>
          {pips.has(index) && (
            <span
              style={{
                display: 'block',
                width: '78%',
                aspectRatio: '1',
                borderRadius: '50%',
                background: tone,
                boxShadow: `0 0 3px ${tone}`,
              }}
            />
          )}
        </span>
      ))}
    </span>
  );
}

export function SubLabel({ children, color }: { children: ReactNode; color?: string }) {
  return <span style={{ ...SUBLABEL, ...(color ? { color } : {}) }}>{children}</span>;
}
