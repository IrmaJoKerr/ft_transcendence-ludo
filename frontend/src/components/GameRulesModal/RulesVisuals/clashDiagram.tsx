import { useTranslation } from 'react-i18next';
import { Diagram, SequenceArrow, SubLabel } from './shared';
import { CLASH_BLUE, CLASH_CARD, CLASH_RED, SUBLABEL } from './styles';

function ClashPlate({
  role,
  code,
  colorName,
  color,
  isMe = false,
}: {
  role: string;
  code: string;
  colorName: string;
  color: string;
  isMe?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
      <span
        style={{
          width: 44,
          height: 28,
          display: 'grid',
          placeItems: 'center',
          borderRadius: 8,
          background: color,
          color: '#12100a',
          fontFamily: 'var(--font-heading)',
          fontSize: '0.72rem',
          fontWeight: 900,
          letterSpacing: '0.1em',
          boxShadow: `0 0 10px color-mix(in srgb, ${color} 32%, transparent)`,
        }}
      >
        {code}
      </span>
      <span
        style={{
          fontFamily: 'var(--font-heading)',
          fontSize: '0.48rem',
          fontWeight: 800,
          lineHeight: 1.1,
          textAlign: 'center',
          color: 'var(--text-main)',
        }}
      >
        {role}
      </span>
      <span
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '0.38rem',
          fontWeight: 700,
          lineHeight: 1,
          letterSpacing: '0.08em',
          color: isMe ? 'var(--accent-yellow)' : 'var(--text-muted)',
        }}
      >
        {isMe ? t('game.clashYou') : colorName}
      </span>
    </div>
  );
}

function ClashPlates() {
  const { t } = useTranslation();
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <ClashPlate
        role={t('game.clashDefenderRole')}
        code="RD"
        colorName="RED"
        color={CLASH_RED}
        isMe
      />
      <span
        style={{
          ...SUBLABEL,
          alignSelf: 'center',
          color: 'var(--accent-pink)',
          fontSize: '0.62rem',
        }}
      >
        {t('game.clashVersus')}
      </span>
      <ClashPlate
        role={t('game.clashAttackerRole')}
        code="BL"
        colorName="BLUE"
        color={CLASH_BLUE}
      />
    </div>
  );
}

function ClashKey({ label, emphasized = false }: { label: string; emphasized?: boolean }) {
  return (
    <span
      style={{
        width: 36,
        height: 32,
        display: 'grid',
        placeItems: 'center',
        borderRadius: 7,
        border: `1.5px solid ${emphasized ? 'var(--accent-yellow)' : 'var(--text-muted)'}`,
        background: 'rgb(var(--bg-void-rgb) / 0.72)',
        color: emphasized ? 'var(--text-main)' : 'var(--text-muted)',
        fontFamily: 'var(--font-heading)',
        fontSize: '1.55rem',
        fontWeight: 700,
        lineHeight: 1,
        textTransform: 'uppercase',
        boxShadow: emphasized ? '0 0 12px var(--accent-yellow)' : 'none',
      }}
    >
      {label}
    </span>
  );
}

function ClashBar({ value, color }: { value: number; color: string }) {
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '168 / 50',
        overflow: 'hidden',
        borderRadius: 7,
        border: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
      }}
    >
      <span
        style={{
          display: 'block',
          width: `${value}%`,
          height: '100%',
          borderRadius: 5,
          background: color,
          boxShadow: `0 0 9px color-mix(in srgb, ${color} 40%, transparent)`,
        }}
      />
      <span
        style={{
          position: 'absolute',
          left: `calc(${value}% - 3px)`,
          top: '50%',
          transform: 'translateY(-50%)',
          color: 'var(--accent-yellow)',
          fontSize: '0.48rem',
          lineHeight: 1,
          textShadow: '0 0 4px var(--accent-yellow)',
        }}
      >
        ▶
      </span>
    </div>
  );
}

function ClashRace({
  defenderValue,
  attackerValue,
}: {
  defenderValue: number;
  attackerValue: number;
}) {
  const { t } = useTranslation();
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', gap: 8 }}>
      <div
        style={{
          flex: '1 1 0',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <ClashKey label="Q" emphasized />
        <ClashBar value={defenderValue} color={CLASH_RED} />
      </div>
      <span
        style={{
          ...SUBLABEL,
          alignSelf: 'center',
          color: 'var(--text-muted)',
          fontSize: '0.62rem',
        }}
      >
        {t('game.clashVersus')}
      </span>
      <div
        style={{
          flex: '1 1 0',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <ClashKey label="U" />
        <ClashBar value={attackerValue} color={CLASH_BLUE} />
      </div>
    </div>
  );
}

export function ClashCardMock({ touch = false }: { touch?: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      style={{
        ...CLASH_CARD,
        width: '100%',
        maxWidth: touch ? 220 : 250,
        gap: touch ? 5 : 7,
        padding: touch ? '7px 8px' : '9px 10px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <SubLabel color="var(--accent-yellow)">{t('game.clashFight')}</SubLabel>
      </div>
      <ClashPlates />
      <ClashRace defenderValue={68} attackerValue={44} />
    </div>
  );
}

function CountdownCard() {
  const { t } = useTranslation();
  return (
    <div
      style={{
        ...CLASH_CARD,
        maxWidth: 158,
        minWidth: 150,
        alignItems: 'center',
        gap: 5,
        padding: '7px 8px',
      }}
    >
      <SubLabel color="var(--accent-yellow)">{t('game.clashAnnounceTitle')}</SubLabel>
      <ClashPlates />
      <span
        className="rules-clash-countdown"
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '2.2rem',
          fontWeight: 900,
          lineHeight: 1,
          color: 'var(--accent-yellow)',
          textShadow: '0 0 16px var(--accent-yellow)',
        }}
      >
        3
      </span>
      <SubLabel>{t('game.clashGetReady')}</SubLabel>
    </div>
  );
}

function LettersCard() {
  const { t } = useTranslation();
  return (
    <div
      style={{
        ...CLASH_CARD,
        maxWidth: 200,
        alignItems: 'center',
        gap: 5,
        padding: '7px 8px',
      }}
    >
      <SubLabel color="var(--accent-yellow)">{t('game.clashFight')}</SubLabel>
      <ClashPlates />
      <ClashRace defenderValue={0} attackerValue={0} />
    </div>
  );
}

// The three beats of a clash: the countdown, the key race at zero, and the same
// race mid-fill. The body copy names the same beats.
export function RulesClashDiagram() {
  return (
    <Diagram>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        <CountdownCard />
        <SequenceArrow />
        <LettersCard />
        <SequenceArrow />
        <ClashCardMock />
      </div>
    </Diagram>
  );
}
