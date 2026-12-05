import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ClashCardMock } from './clashDiagram';
import { Diagram, SubLabel } from './shared';
import { CLASH_BLUE, CLASH_RED, SUBLABEL } from './styles';

const PANEL: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  minWidth: 0,
  padding: '10px 12px',
  borderRadius: 7,
  border: '1px solid rgb(var(--accent-cyan-rgb) / 0.24)',
  background: 'rgb(var(--bg-void-rgb) / 0.5)',
};
const DEFENDER_KEY_SET = new Set(['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C']);
const ATTACKER_KEY_SET = new Set(['U', 'I', 'O', 'H', 'J', 'K', 'B', 'N', 'M']);
const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
] as const;

function KeyboardKey({ label }: { label: string }) {
  const defender = DEFENDER_KEY_SET.has(label);
  const attacker = ATTACKER_KEY_SET.has(label);
  const color = defender ? CLASH_RED : attacker ? CLASH_BLUE : 'var(--text-muted)';
  const active = defender || attacker;
  return (
    <span
      style={{
        flex: '1 1 0',
        maxWidth: 30,
        minWidth: 16,
        aspectRatio: '1.35',
        display: 'grid',
        placeItems: 'center',
        borderRadius: 3,
        border: `1px solid ${active ? color : 'rgb(var(--ink-rgb) / 0.2)'}`,
        background: active
          ? `color-mix(in srgb, ${color} 12%, transparent)`
          : 'rgb(var(--bg-void-rgb) / 0.6)',
        color: active ? color : 'var(--text-muted)',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.55rem',
        fontWeight: active ? 900 : 600,
        boxShadow: active ? `0 0 5px color-mix(in srgb, ${color} 28%, transparent)` : 'none',
      }}
    >
      {label}
    </span>
  );
}

function KeyboardMock() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
      {KEYBOARD_ROWS.map((row, index) => (
        <div key={index} style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
          {row.map((key) => (
            <KeyboardKey key={key} label={key} />
          ))}
        </div>
      ))}
    </div>
  );
}

function KeyLegend({ role, keys, color }: { role: string; keys: string; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
      <span
        style={{
          width: 7,
          height: 7,
          flex: '0 0 auto',
          borderRadius: '50%',
          background: color,
          boxShadow: `0 0 5px ${color}`,
        }}
      />
      <span
        style={{
          ...SUBLABEL,
          color,
          fontSize: '0.68rem',
          fontWeight: 700,
          letterSpacing: '0.12em',
        }}
      >
        {role}
      </span>
      <span
        style={{
          color: 'var(--text-main)',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.8rem',
          fontWeight: 700,
          letterSpacing: '0.06em',
          whiteSpace: 'nowrap',
        }}
      >
        {keys}
      </span>
    </div>
  );
}

function TouchCircle({ label, active = false }: { label: string; active?: boolean }) {
  return (
    <span
      style={{
        width: 30,
        height: 30,
        display: 'grid',
        placeItems: 'center',
        borderRadius: '50%',
        border: `1.5px solid ${active ? 'var(--accent-yellow)' : CLASH_RED}`,
        background: active ? CLASH_RED : 'rgb(var(--bg-primary-rgb) / 0.85)',
        color: active ? '#12100a' : 'var(--text-main)',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.62rem',
        fontWeight: 900,
        lineHeight: 1,
        boxShadow: active ? `0 0 10px ${CLASH_RED}` : 'none',
      }}
    >
      {label}
    </span>
  );
}

function TabletMock() {
  const { t } = useTranslation();
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: 350,
        aspectRatio: '16 / 10',
        margin: '0 auto',
        padding: 10,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        borderRadius: 22,
        border: '2px solid rgb(var(--accent-cyan-rgb) / 0.55)',
        background:
          'linear-gradient(150deg, rgb(var(--bg-card-rgb) / 0.95), rgb(var(--bg-void-rgb) / 0.95))',
        boxShadow:
          '0 0 20px rgb(var(--accent-cyan-rgb) / 0.12), inset 0 0 18px rgb(var(--accent-cyan-rgb) / 0.05)',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 5,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 22,
          height: 2,
          borderRadius: 999,
          background: 'rgb(var(--ink-rgb) / 0.35)',
        }}
      />
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 9,
          padding: '10px 10px 14px',
          boxSizing: 'border-box',
          overflow: 'hidden',
          borderRadius: 13,
          border: '1px solid rgb(var(--ink-rgb) / 0.16)',
          background: 'rgb(var(--bg-void-rgb) / 0.84)',
        }}
      >
        <div
          style={{
            flex: '0 0 auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <SubLabel color={CLASH_RED}>{t('game.clashDefenderRole')}</SubLabel>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 30px)',
              gap: 7,
              padding: 7,
              borderRadius: 12,
              border: '1px solid rgb(var(--accent-cyan-rgb) / 0.2)',
              background: 'rgb(var(--bg-card-rgb) / 0.7)',
            }}
          >
            {['Q', 'W', 'E', 'A'].map((key) => (
              <TouchCircle key={key} label={key} active={key === 'Q'} />
            ))}
          </div>
          <SubLabel color="var(--accent-yellow)">{t('game.clashYou')}</SubLabel>
        </div>
        <div className="rules-tablet-card" style={{ flex: '1 1 auto', minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
            <ClashCardMock touch />
          </div>
        </div>
      </div>
    </div>
  );
}

// The split that pairs the keyboard layout with the tablet card. The pads are
// drawn rather than photographed so both themes and both input methods agree.
export function RulesClashControlsDiagram() {
  const { t } = useTranslation();
  return (
    <Diagram>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'stretch',
          justifyContent: 'center',
          gap: 10,
        }}
      >
        <div style={{ ...PANEL, flex: '1 1 300px', maxWidth: 520 }}>
          <SubLabel color="var(--accent-yellow)">{t('gameExtra.rulesClashKeyboardTitle')}</SubLabel>
          <KeyboardMock />
          <div
            style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}
          >
            <KeyLegend
              role={t('game.clashDefenderRole')}
              keys="Q W E A S D Z X C"
              color={CLASH_RED}
            />
            <KeyLegend
              role={t('game.clashAttackerRole')}
              keys="U I O H J K B N M"
              color={CLASH_BLUE}
            />
          </div>
        </div>
        <div style={{ ...PANEL, flex: '1 1 240px', maxWidth: 380 }}>
          <SubLabel color="var(--accent-cyan)">{t('gameExtra.rulesClashTabletTitle')}</SubLabel>
          <TabletMock />
        </div>
      </div>
    </Diagram>
  );
}
