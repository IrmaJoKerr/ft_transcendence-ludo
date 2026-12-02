import { useTranslation } from 'react-i18next';
import { COL } from '../../../theme';
import { type Cell } from '../../../game/boardGeometry';
import { WALL_BREAKER_TOKEN_CAP } from '../../../__shared__/clash.constants';
import { MiniBoard, MiniExample, type MiniCrop, type MiniPiece } from '../MiniBoard';
import { Diagram, DiceFace, SubLabel } from './shared';
import { ATTACKER_CELL, SUBLABEL, TARGET_CELL } from './styles';

const NO_SAFE_CROP: MiniCrop = { r: 7, c: 1, size: 4 };
const NO_SAFE_ATTACKER_CELL: Cell = { r: 8, c: 4 };
const NO_SAFE_TARGET_CELL: Cell = { r: 8, c: 2 };
const HOME_STRETCH_CROP: MiniCrop = { r: 7, c: 5, size: 7 };
const WALL_BREAKER_CROP: MiniCrop = { r: 4, c: 1, size: 5 };
const WALL_DEFENDERS = 2;

export function RulesNoSafeDiagram() {
  const { t } = useTranslation();
  return (
    <Diagram>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'center',
          gap: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
            flex: '1 1 220px',
            maxWidth: 300,
          }}
        >
          <MiniExample verdict="valid" roll={2}>
            <MiniBoard
              crop={NO_SAFE_CROP}
              maxWidth={280}
              starMode="defeated"
              pieces={[
                { color: 'blue', cell: NO_SAFE_ATTACKER_CELL },
                { color: 'red', cell: NO_SAFE_TARGET_CELL },
              ]}
              paths={[
                {
                  points: [NO_SAFE_ATTACKER_CELL, NO_SAFE_TARGET_CELL],
                  color: COL.blue.base,
                  width: 0.12,
                },
              ]}
              rings={[{ cell: NO_SAFE_TARGET_CELL, color: 'var(--state-on)' }]}
            />
          </MiniExample>
          <SubLabel color="var(--state-off)">{t('gameExtra.rulesNoSafeRouteLabel')}</SubLabel>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
            flex: '1 1 220px',
            maxWidth: 300,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 24 }}>
            <span
              style={{
                width: 24,
                height: 24,
                display: 'grid',
                placeItems: 'center',
                borderRadius: 4,
                border: '1px solid var(--state-on)',
                background: 'rgb(var(--state-on-rgb) / 0.1)',
                color: 'var(--state-on)',
                fontSize: '0.78rem',
              }}
            >
              🛡
            </span>
            <SubLabel color="var(--state-on)">{t('gameExtra.rulesNoSafeHomeLabel')}</SubLabel>
          </div>
          <MiniBoard
            crop={HOME_STRETCH_CROP}
            maxWidth={280}
            goal
            starMode="off"
            pieces={[
              { color: 'blue', cell: { r: 13, c: 7 } },
              { color: 'blue', cell: { r: 11, c: 7 } },
            ]}
            paths={[
              {
                points: [
                  { r: 13, c: 7 },
                  { r: 12, c: 7 },
                  { r: 11, c: 7 },
                  { r: 10, c: 7 },
                  { r: 9, c: 7 },
                  { r: 7, c: 7 },
                ],
                color: COL.blue.base,
                width: 0.13,
              },
            ]}
          />
        </div>
      </div>
    </Diagram>
  );
}

function ExitModePanel({
  title,
  caption,
  dice,
  tone,
  diceTone,
}: {
  title: string;
  caption: string;
  dice: number[];
  tone: string;
  diceTone: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 7,
        padding: '9px 12px',
        borderRadius: 6,
        border: `1px solid color-mix(in srgb, ${tone} 30%, transparent)`,
        background: 'rgb(var(--bg-void-rgb) / 0.48)',
      }}
    >
      <SubLabel color={tone}>{title}</SubLabel>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
        {dice.map((value) => (
          <DiceFace key={value} value={value} size={34} tone={diceTone} />
        ))}
      </div>
      <span style={{ ...SUBLABEL, fontSize: '0.56rem', textAlign: 'center' }}>{caption}</span>
    </div>
  );
}

export function RulesFreeExitDiagram() {
  const { t } = useTranslation();
  return (
    <Diagram>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          width: '100%',
          maxWidth: 460,
          margin: '0 auto',
        }}
      >
        <ExitModePanel
          title={t('gameExtra.rulesFreeExitNormalTitle')}
          caption={t('gameExtra.rulesFreeExitNormalCaption')}
          dice={[6]}
          tone="var(--text-main)"
          diceTone="var(--accent-yellow)"
        />
        <ExitModePanel
          title={t('gameExtra.rulesFreeExitModeTitle')}
          caption={t('gameExtra.rulesFreeExitModeCaption')}
          dice={[1, 2, 3, 4, 5, 6]}
          tone="var(--accent-cyan)"
          diceTone="var(--accent-cyan)"
        />
      </div>
    </Diagram>
  );
}

function WallCostBadge({ count }: { count: number }) {
  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 7px 2px 5px',
        borderRadius: 999,
        border: '1.5px solid var(--accent-yellow)',
        background: 'rgb(var(--bg-void-rgb) / 0.94)',
        boxShadow: '0 0 12px rgb(var(--accent-yellow-rgb) / 0.45)',
        color: 'var(--accent-yellow)',
        lineHeight: 1,
        whiteSpace: 'nowrap',
      }}
    >
      <span
        style={{
          fontSize: '0.95rem',
          filter: 'drop-shadow(0 0 4px rgb(var(--accent-yellow-rgb) / 0.8))',
        }}
      >
        🧨
      </span>
      <span
        style={{
          ...SUBLABEL,
          color: 'var(--accent-yellow)',
          fontSize: '0.68rem',
          letterSpacing: '0.04em',
        }}
      >
        ×{count}
      </span>
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: -5,
          left: '50%',
          width: 0,
          height: 0,
          transform: 'translateX(-50%)',
          borderLeft: '5px solid transparent',
          borderRight: '5px solid transparent',
          borderTop: '5px solid var(--accent-yellow)',
        }}
      />
    </span>
  );
}

function TokenPanel({ armed, tokens }: { armed: boolean; tokens: number }) {
  const { t } = useTranslation();
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        flex: '1 1 170px',
        maxWidth: 230,
        padding: '8px 10px',
        borderRadius: 6,
        border: `1.5px solid ${armed ? 'var(--accent-yellow)' : 'rgb(var(--ink-rgb) / 0.18)'}`,
        background: armed ? 'rgb(var(--accent-yellow-rgb) / 0.1)' : 'rgb(var(--bg-void-rgb) / 0.5)',
        boxShadow: armed ? '0 0 14px rgb(var(--accent-yellow-rgb) / 0.28)' : 'none',
      }}
    >
      <SubLabel color={armed ? 'var(--accent-yellow)' : 'var(--text-muted)'}>
        {t('game.wallBreakerColumnHeader')}
      </SubLabel>
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: 5,
          fontSize: '1.1rem',
          lineHeight: 1,
        }}
      >
        {Array.from({ length: WALL_BREAKER_TOKEN_CAP }, (_, slot) => (
          <span
            key={slot}
            style={{
              opacity: slot < tokens ? 1 : 0.18,
              filter: armed && slot < tokens ? 'drop-shadow(0 0 4px var(--accent-yellow))' : 'none',
            }}
          >
            🧨
          </span>
        ))}
      </div>
      <div
        style={{
          position: 'relative',
          height: 7,
          borderRadius: 999,
          border: '1px solid rgb(var(--ink-rgb) / 0.12)',
          background: 'rgb(var(--bg-void-rgb) / 0.8)',
        }}
      >
        <span
          style={{
            position: 'absolute',
            top: -2,
            left: armed ? 'calc(100% - 11px)' : 2,
            width: 10,
            height: 10,
            borderRadius: '50%',
            background: armed ? 'var(--accent-yellow)' : 'var(--text-muted)',
            boxShadow: armed ? '0 0 7px var(--accent-yellow)' : 'none',
          }}
        />
      </div>
      <div
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}
      >
        <span
          style={{
            ...SUBLABEL,
            fontSize: '0.52rem',
            color: armed ? 'var(--accent-yellow)' : 'var(--text-muted)',
          }}
        >
          {armed ? t('game.wallBreakerArmedCaption') : t('game.wallBreakerToggleHint')}
        </span>
        <span style={{ ...SUBLABEL, fontSize: '0.52rem', whiteSpace: 'nowrap' }}>
          {tokens} / {WALL_BREAKER_TOKEN_CAP}
        </span>
      </div>
    </div>
  );
}

export function RulesWallBreakerDiagram() {
  const { t } = useTranslation();
  const pieces: MiniPiece[] = [
    { color: 'blue', cell: ATTACKER_CELL },
    ...Array.from(
      { length: WALL_DEFENDERS },
      (): MiniPiece => ({ color: 'red', cell: TARGET_CELL }),
    ),
  ];
  return (
    <Diagram>
      <div className="rules-wall-breaker-layout">
        <div className="rules-wall-breaker-board">
          <MiniBoard
            crop={WALL_BREAKER_CROP}
            maxWidth={300}
            pieces={pieces}
            paths={[
              {
                points: [ATTACKER_CELL, TARGET_CELL],
                color: 'var(--accent-yellow)',
                width: 0.12,
              },
            ]}
            rings={[{ cell: ATTACKER_CELL, color: 'var(--accent-yellow)' }]}
            annotations={[
              {
                cell: ATTACKER_CELL,
                placement: 'above',
                offset: 8,
                children: <WallCostBadge count={WALL_DEFENDERS} />,
              },
            ]}
          />
        </div>
        <div className="rules-wall-breaker-panels">
          <div className="rules-wall-breaker-state rules-wall-breaker-state--off">
            <TokenPanel armed={false} tokens={1} />
          </div>
          <div className="rules-wall-breaker-toggle">
            <span
              aria-hidden="true"
              className="rules-wall-breaker-arrow"
              style={{ fontSize: '1.2rem', lineHeight: 1 }}
            >
              ↓
            </span>
            <span style={{ ...SUBLABEL, fontSize: '0.5rem' }}>
              {t('gameExtra.rulesWallBreakerPanelCaption')}
            </span>
          </div>
          <div className="rules-wall-breaker-state rules-wall-breaker-state--on">
            <TokenPanel armed tokens={1} />
          </div>
        </div>
      </div>
    </Diagram>
  );
}
