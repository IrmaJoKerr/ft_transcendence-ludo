import { useTranslation } from 'react-i18next';
import type { PlayerColor } from '../types';
import { CLASH_COLORS } from './clashPhase';

const CLASH_BAR_WIDTH_PX = 168;

// Chunky bar: black track that fills with the side's color, whole pixels per press.
export function Bar({
  color,
  presses,
  target,
}: {
  color: PlayerColor;
  presses: number;
  target: number;
}) {
  const fullAt = Math.max(1, target);
  const safe = Number.isFinite(presses) ? presses : 0;
  const widthPx = Math.min(CLASH_BAR_WIDTH_PX, Math.round((safe / fullAt) * CLASH_BAR_WIDTH_PX));
  return (
    <div
      style={{
        position: 'relative',
        margin: '10px auto 0',
        height: 50,
        width: CLASH_BAR_WIDTH_PX,
        overflow: 'hidden',
        borderRadius: 10,
        border: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
      }}
    >
      <div
        style={{
          height: '100%',
          borderRadius: 8,
          width: `${widthPx}px`,
          background: CLASH_COLORS[color],
          boxShadow: `0 0 12px color-mix(in srgb, ${CLASH_COLORS[color]} 40%, transparent)`,
          transition: 'width 90ms linear',
        }}
      />
    </div>
  );
}

// Name-plate: Defender sits LEFT (QWESADZXC), Attacker RIGHT (UIOHJKNBM).
function Plate({
  role,
  color,
  isMe,
}: {
  role: 'defender' | 'attacker';
  color: PlayerColor;
  isMe: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div style={{ textAlign: 'center' }}>
      <div
        style={{
          margin: '0 auto 8px',
          display: 'grid',
          placeItems: 'center',
          height: 76,
          width: 120,
          borderRadius: 18,
          padding: '0 12px',
          fontSize: 28,
          fontWeight: 900,
          letterSpacing: '0.12em',
          color: '#12100a',
          background: CLASH_COLORS[color],
          boxShadow: `0 0 18px color-mix(in srgb, ${CLASH_COLORS[color]} 33%, transparent)`,
        }}
      >
        {color.slice(0, 2).toUpperCase() || '?'}
      </div>
      <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-main)' }}>
        {role === 'defender' ? t('game.clashDefenderRole') : t('game.clashAttackerRole')}
      </div>
      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          color: isMe ? 'var(--accent-yellow)' : 'var(--text-muted)',
        }}
      >
        {isMe ? t('game.clashYou') : color.toUpperCase()}
      </div>
    </div>
  );
}

export function RoundBadge({ round, total }: { round: number; total: number }) {
  const { t } = useTranslation();
  if (total <= 1) return null;
  return (
    <div
      style={{
        display: 'inline-block',
        padding: '3px 14px',
        borderRadius: 999,
        border: '1px solid var(--accent-yellow)',
        background: 'rgba(255, 214, 0, 0.08)',
        fontFamily: 'var(--font-mono)',
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: '.16em',
        color: 'var(--accent-yellow)',
      }}
    >
      {t('game.clashRoundBadge', { round, total })}
    </div>
  );
}

// Persistent "who's fighting" header: Defender LEFT / Attacker RIGHT,
// mirroring the split the key sets already use.
export function ClashPlatesHeader({
  clash,
  defenderIsMe,
  attackerIsMe,
}: {
  clash: { defender: PlayerColor; attacker: PlayerColor };
  defenderIsMe: boolean;
  attackerIsMe: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 28 }}>
      <Plate role="defender" color={clash.defender} isMe={defenderIsMe} />
      <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--text-muted)' }}>
        {t('game.clashVersus')}
      </div>
      <Plate role="attacker" color={clash.attacker} isMe={attackerIsMe} />
    </div>
  );
}
