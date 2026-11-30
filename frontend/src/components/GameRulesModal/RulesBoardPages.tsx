import { useTranslation } from 'react-i18next';
import { RulePage } from './RulePage';
import { RulesBlockadeDiagram, RulesHomeDiagram, RulesStarDiagram } from './RulesVisuals';

export function RulesStarPage() {
  return (
    <RulePage
      headerKey="gameExtra.rulesStarHeader"
      tone="accent-cyan"
      titleKey="gameExtra.rulesStarTitle"
      bodyKeys={['gameExtra.rulesStarBody']}
      borderLeft
    >
      <RulesStarDiagram />
    </RulePage>
  );
}

export function RulesBlockadePage() {
  return (
    <RulePage
      headerKey="gameExtra.rulesBlockadeHeader"
      tone="state-on"
      titleKey="gameExtra.rulesBlockadeTitle"
      bodyKeys={['gameExtra.rulesBlockadeBody']}
      borderLeft
    >
      <RulesBlockadeDiagram />
    </RulePage>
  );
}

export function RulesHomePage() {
  const { t } = useTranslation();

  return (
    <RulePage headerKey="gameExtra.rulesHomeHeader" tone="accent-purple" bodyGap={12}>
      <RulesHomeDiagram />
      <p style={{ margin: 0, color: '#f0f0f0', fontSize: '0.95rem' }}>
        {t('gameExtra.rulesHomeLine1')}
      </p>
      <p
        style={{
          margin: 0,
          color: 'var(--accent-yellow)',
          fontWeight: 'bold',
          fontSize: '1.05rem',
          letterSpacing: '0.5px',
        }}
      >
        {t('gameExtra.rulesHomeLine2')}
      </p>
    </RulePage>
  );
}
