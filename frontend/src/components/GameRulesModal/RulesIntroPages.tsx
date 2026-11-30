import { useTranslation } from 'react-i18next';
import { RulePage, RulesHeader } from './RulePage';
import { RulesCaptureDiagram, RulesDiceDiagram, RulesRouteDiagram } from './RulesVisuals';

const ROW = { display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.95rem' } as const;

export function RulesObjectivePage() {
  const { t } = useTranslation();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        fontSize: '0.95rem',
        lineHeight: 1.6,
      }}
    >
      <RulesHeader>{t('gameExtra.rulesObjectiveHeader')}</RulesHeader>
      <p style={{ margin: 0, color: '#f0f0f0', fontSize: '0.95rem' }}>
        {t('gameExtra.rulesObjectiveBody')}
      </p>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          background: 'rgba(5, 2, 18, 0.65)',
          padding: 14,
          borderRadius: 6,
          border: '1px solid rgb(var(--accent-pink-rgb) / 0.3)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            gap: '4px 10px',
          }}
        >
          <span
            style={{
              color: 'var(--accent-cyan)',
              fontWeight: 'bold',
              fontSize: '0.85rem',
              letterSpacing: '0.5px',
            }}
          >
            {t('gameExtra.rulesCombatControls')}
          </span>
          <span
            style={{
              flex: '1 1 320px',
              minWidth: 0,
              color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.74rem',
              lineHeight: 1.45,
            }}
          >
            {t('gameExtra.rulesCombatHint')}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            {t('gameExtra.rulesRollDiceLabel')}
          </span>
          <span
            style={{
              color: 'var(--text-main)',
              fontFamily: 'var(--font-mono)',
              background: 'rgb(var(--accent-cyan-rgb) / 0.2)',
              padding: '3px 10px',
              borderRadius: 4,
              border: '1px solid var(--accent-cyan)',
              fontWeight: 'bold',
              fontSize: '0.85rem',
            }}
          >
            {t('gameExtra.spacebarKey')}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            {t('gameExtra.rulesSelectWarpLabel')}
          </span>
          <span
            style={{
              color: 'var(--text-main)',
              fontFamily: 'var(--font-mono)',
              background: 'rgb(var(--accent-pink-rgb) / 0.2)',
              padding: '3px 10px',
              borderRadius: 4,
              border: '1px solid var(--accent-pink)',
              fontWeight: 'bold',
              fontSize: '0.85rem',
            }}
          >
            {t('gameExtra.leftClickKey')}
          </span>
        </div>
      </div>
      <RulesRouteDiagram />
    </div>
  );
}

export function RulesSixPage() {
  const { t } = useTranslation();

  return (
    <RulePage headerKey="gameExtra.rulesSixHeader" tone="accent-yellow" borderLeft bodyGap={12}>
      <RulesDiceDiagram />
      <div style={ROW}>
        <span style={{ color: 'var(--accent-yellow)', fontSize: '1.2rem' }}>⚡</span>
        <span>{t('gameExtra.rulesSixLine1')}</span>
      </div>
      <div style={ROW}>
        <span style={{ color: 'var(--accent-yellow)', fontSize: '1.2rem' }}>🚀</span>
        <span>{t('gameExtra.rulesSixLine2')}</span>
      </div>
      <div style={ROW}>
        <span style={{ color: 'var(--state-off)', fontSize: '1.2rem' }}>⛔</span>
        <span>{t('gameExtra.rulesSixLine3')}</span>
      </div>
    </RulePage>
  );
}

export function RulesCapturePage() {
  const { t } = useTranslation();

  return (
    <RulePage
      headerKey="gameExtra.rulesCaptureHeader"
      tone="accent-pink"
      introKey="gameExtra.rulesCaptureIntro"
      borderLeft
      bodyGap={12}
    >
      <RulesCaptureDiagram />
      <div style={ROW}>
        <span style={{ color: 'var(--state-on)', fontSize: '1.2rem' }}>✓</span>
        <span>{t('gameExtra.rulesCaptureLine1')}</span>
      </div>
      <div style={ROW}>
        <span style={{ color: 'var(--state-off)', fontSize: '1.2rem' }}>✕</span>
        <span>{t('gameExtra.rulesCaptureLine2')}</span>
      </div>
      <div style={ROW}>
        <span style={{ color: 'var(--accent-yellow)', fontSize: '1.2rem' }}>🧨</span>
        <span>{t('gameExtra.rulesCaptureClashNote')}</span>
      </div>
    </RulePage>
  );
}
