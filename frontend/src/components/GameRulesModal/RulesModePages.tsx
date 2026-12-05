import { useTranslation } from 'react-i18next';
import { RulePage } from './RulePage';
import {
  RulesClashControlsDiagram,
  RulesClashDiagram,
  RulesFreeExitDiagram,
  RulesNoSafeDiagram,
  RulesWallBreakerDiagram,
} from './RulesVisuals';

export function RulesClashPage() {
  const { t } = useTranslation();

  return (
    <RulePage
      headerKey="gameExtra.rulesClashHeader"
      tone="accent-yellow"
      titleKey="gameExtra.rulesClashTitle"
      bodyKeys={['gameExtra.rulesClashBody']}
    >
      <RulesClashDiagram />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          borderLeft: '3px solid rgb(var(--accent-yellow-rgb) / 0.35)',
          paddingLeft: 10,
        }}
      >
        {[1, 2, 3, 4].map((step) => (
          <div key={step} style={{ fontSize: '0.9rem', color: '#f0f0f0' }}>
            {t(`gameExtra.rulesClashStep${step}`)}
          </div>
        ))}
      </div>
      <RulesClashControlsDiagram />
      {['rulesClashChain', 'rulesClashKeyShift'].map((key) => (
        <p key={key} style={{ margin: 0, color: '#f0f0f0', fontSize: '0.9rem' }}>
          {t(`gameExtra.${key}`)}
        </p>
      ))}
    </RulePage>
  );
}

export function RulesNoSafePage() {
  return (
    <RulePage
      headerKey="gameExtra.rulesNoSafeHeader"
      tone="state-off"
      titleKey="gameExtra.rulesNoSafeTitle"
      bodyKeys={['gameExtra.rulesNoSafeBody', 'gameExtra.rulesNoSafeBody2']}
      borderAlpha="0.25"
    >
      <RulesNoSafeDiagram />
    </RulePage>
  );
}

export function RulesFreeExitPage() {
  return (
    <RulePage
      headerKey="gameExtra.rulesFreeExitHeader"
      tone="accent-cyan"
      titleKey="gameExtra.rulesFreeExitTitle"
      bodyKeys={['gameExtra.rulesFreeExitBody', 'gameExtra.rulesFreeExitBody2']}
      borderAlpha="0.25"
    >
      <RulesFreeExitDiagram />
    </RulePage>
  );
}

export function RulesWallBreakerPage() {
  return (
    <RulePage
      headerKey="gameExtra.rulesWallBreakerHeader"
      tone="accent-cyan"
      titleKey="gameExtra.rulesWallBreakerTitle"
      bodyKeys={['gameExtra.rulesWallBreakerBody', 'gameExtra.rulesWallBreakerBody2']}
      borderAlpha="0.25"
    >
      <RulesWallBreakerDiagram />
    </RulePage>
  );
}
