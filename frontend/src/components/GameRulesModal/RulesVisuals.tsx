import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { COL } from '../../theme';
import { stepToCell, type Cell } from '../../game/boardGeometry';
import { WALL_BREAKER_TOKEN_CAP } from '../../__shared__/clash.constants';
import { MINI_BOARD_CSS, MiniBoard, MiniExample, type MiniCrop, type MiniPiece } from './MiniBoard';

// Compact visual examples for the rules deck. The boards are drawn from the
// game's real 15×15 geometry rather than screenshots, so they inherit the active
// theme, stay readable at the modal's narrowest width, and cannot drift from the
// board rules. The body copy carries the same facts; these rows are hidden from
// assistive technology to avoid repeating it.

const FRAME: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '10px 12px',
  borderRadius: 6,
  border: '1px solid rgb(var(--accent-cyan-rgb) / 0.22)',
  background: 'rgba(5, 2, 18, 0.55)',
};

const ROW: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 6,
  fontFamily: 'var(--font-mono)',
  fontSize: '0.78rem',
  lineHeight: 1,
};

const CELL: CSSProperties = {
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

const MUTED: CSSProperties = {
  ...CELL,
  border: '1px solid rgb(var(--ink-rgb) / 0.16)',
  background: 'rgb(var(--ink-rgb) / 0.04)',
  color: 'var(--text-muted)',
};

const STAR: CSSProperties = {
  ...CELL,
  border: '1px solid var(--accent-yellow)',
  background: 'rgb(var(--accent-yellow-rgb) / 0.14)',
  color: 'var(--accent-yellow)',
};

function Arrow() {
  return (
    <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
      →
    </span>
  );
}

function SequenceArrow() {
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

const RULES_VISUALS_CSS = `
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

function Diagram({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" style={FRAME}>
      <style>{MINI_BOARD_CSS + RULES_VISUALS_CSS}</style>
      {children}
    </div>
  );
}

const SUBLABEL: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: '0.6rem',
  letterSpacing: '0.14em',
  lineHeight: 1.2,
  textTransform: 'uppercase',
  color: 'var(--text-muted)',
};

const CLASH_RED = 'var(--clash-red, #e05050)';
const CLASH_BLUE = 'var(--clash-blue, #4a92e0)';

// A scaled-down version of the real ClashOverlay card: the same card surface, the
// same top plate row, and the two bars side by side under their own key badges.
const CLASH_CARD: CSSProperties = {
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

const DICE_PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DiceFace({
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

function SubLabel({ children, color }: { children: ReactNode; color?: string }) {
  return <span style={{ ...SUBLABEL, ...(color ? { color } : {}) }}>{children}</span>;
}

const BLUE_BASE_PIECES: MiniPiece[] = [
  { color: 'blue', cell: { r: 10, c: 1 } },
  { color: 'blue', cell: { r: 10, c: 4 } },
  { color: 'blue', cell: { r: 13, c: 1 } },
  { color: 'blue', cell: { r: 13, c: 4 } },
];

const LANDING_CROP: MiniCrop = { r: 3, c: 0, size: 5 };
const ATTACKER_CELL: Cell = { r: 6, c: 2 };
const TARGET_CELL: Cell = { r: 6, c: 4 };
const SAFE_TARGET_CELL: Cell = { r: 6, c: 1 };
const SAFE_ATTACKER_CELL: Cell = { r: 6, c: 0 };
const NO_SAFE_CROP: MiniCrop = { r: 7, c: 1, size: 4 };
const NO_SAFE_ATTACKER_CELL: Cell = { r: 8, c: 4 };
const NO_SAFE_TARGET_CELL: Cell = { r: 8, c: 2 };
const HOME_STRETCH_CROP: MiniCrop = { r: 7, c: 5, size: 7 };
const WALL_BREAKER_CROP: MiniCrop = { r: 4, c: 1, size: 5 };
const WALL_DEFENDERS = 2;

// Base → start square → 51 track squares → 5 home-lane squares → Home Triangle.
function blueRoutePoints(): Cell[] {
  const points: Cell[] = [{ r: 11.5, c: 2.5 }];
  for (let step = 1; step <= 56; step++) {
    const cell = stepToCell('blue', step);
    if (cell) points.push(cell);
  }
  points.push({ r: 7, c: 7 });
  return points;
}

export function RulesRouteDiagram() {
  return (
    <Diagram>
      <div style={{ width: '100%', maxWidth: 320, margin: '0 auto' }}>
        <MiniBoard
          maxWidth={320}
          pieces={BLUE_BASE_PIECES}
          goal
          paths={[
            {
              points: blueRoutePoints(),
              color: COL.blue.base,
              width: 0.16,
              startDot: true,
              animated: true,
            },
          ]}
        />
      </div>
      <div style={{ ...ROW, justifyContent: 'center' }}>
        <span style={MUTED}>0</span>
        <Arrow />
        <span style={CELL}>1–51</span>
        <Arrow />
        <span style={CELL}>52–56</span>
        <Arrow />
        <span style={STAR}>57</span>
      </div>
    </Diagram>
  );
}

export function RulesDiceDiagram() {
  const { t } = useTranslation();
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
        {[1, 2, 3].map((step) => (
          <div key={step} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ color: 'var(--accent-pink)', fontSize: '1rem', lineHeight: 1 }}>🎲</span>
            <DiceFace value={6} size={34} />
            <span
              style={{
                color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                lineHeight: 1,
              }}
            >
              ➜
            </span>
            <span
              className="rules-six-move"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
            >
              <span
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: COL.blue.base,
                  border: '1px solid #ffffff',
                  boxShadow: `0 0 5px ${COL.blue.base}`,
                }}
              />
              <span style={{ color: 'var(--accent-cyan)', fontSize: '0.82rem', lineHeight: 1 }}>
                ➜
              </span>
            </span>
            {step < 3 && <Arrow />}
          </div>
        ))}
        <Arrow />
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '4px 8px',
            borderRadius: 4,
            border: '1px solid var(--state-off)',
            background: 'rgb(var(--state-off-rgb) / 0.08)',
            color: 'var(--state-off)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.66rem',
            fontWeight: 900,
            letterSpacing: '0.07em',
            lineHeight: 1.2,
          }}
        >
          <span style={{ fontSize: '0.95rem' }}>⛔</span>
          {t('gameExtra.rulesSixForfeit')}
        </span>
      </div>
    </Diagram>
  );
}

export function RulesCaptureDiagram() {
  const { t } = useTranslation();
  const scenes: Array<{
    verdict: 'valid' | 'invalid';
    roll: number;
    from: Cell;
    to: Cell;
    pieces: MiniPiece[];
    token?: number;
    note?: string;
  }> = [
    {
      verdict: 'valid',
      roll: 2,
      from: ATTACKER_CELL,
      to: TARGET_CELL,
      pieces: [
        { color: 'blue', cell: ATTACKER_CELL },
        { color: 'red', cell: TARGET_CELL },
      ],
    },
    {
      verdict: 'invalid',
      roll: 1,
      from: SAFE_ATTACKER_CELL,
      to: SAFE_TARGET_CELL,
      pieces: [
        { color: 'blue', cell: SAFE_ATTACKER_CELL },
        { color: 'red', cell: SAFE_TARGET_CELL },
      ],
    },
    {
      verdict: 'invalid',
      roll: 2,
      from: ATTACKER_CELL,
      to: TARGET_CELL,
      pieces: [
        { color: 'blue', cell: ATTACKER_CELL },
        { color: 'red', cell: TARGET_CELL },
        { color: 'red', cell: TARGET_CELL },
      ],
      token: 1,
      note: t('gameExtra.rulesCaptureClashNote'),
    },
  ];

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
        {scenes.map((scene, index) => (
          <MiniExample
            key={`${scene.verdict}-${scene.roll}-${index}`}
            verdict={scene.verdict}
            roll={scene.roll}
            token={scene.token}
            note={scene.note}
          >
            <MiniBoard
              crop={LANDING_CROP}
              pieces={scene.pieces}
              maxWidth={240}
              paths={[
                {
                  points: [scene.from, scene.to],
                  color: COL.blue.base,
                  width: 0.12,
                  dashed: scene.verdict === 'invalid',
                },
              ]}
              rings={[
                {
                  cell: scene.to,
                  color: scene.verdict === 'valid' ? 'var(--state-on)' : 'var(--state-off)',
                  dashed: scene.verdict === 'invalid',
                },
              ]}
            />
          </MiniExample>
        ))}
      </div>
    </Diagram>
  );
}

const SHARED_STAR: Cell = { r: 6, c: 1 };
const SHARED_STAR_PIECES: MiniPiece[] = [
  { color: 'red', cell: SHARED_STAR },
  { color: 'green', cell: SHARED_STAR },
  { color: 'blue', cell: SHARED_STAR },
  { color: 'yellow', cell: SHARED_STAR },
];

export function RulesStarDiagram() {
  return (
    <Diagram>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <div style={{ flex: '1 1 220px', minWidth: 0, maxWidth: 300 }}>
          <MiniBoard maxWidth={300} starScale={0.86} />
        </div>
        <span
          className="rules-star-arrow"
          style={{ color: 'var(--text-muted)', fontSize: '1.2rem' }}
        >
          →
        </span>
        <div style={{ flex: '1 1 200px', minWidth: 0, maxWidth: 260 }}>
          <MiniBoard
            crop={{ r: 4, c: 0, size: 4 }}
            pieces={SHARED_STAR_PIECES}
            maxWidth={260}
            pulseStars
            starScale={0.96}
            rings={[{ cell: SHARED_STAR, color: 'var(--accent-yellow)' }]}
          />
        </div>
      </div>
    </Diagram>
  );
}

export function RulesBlockadeDiagram() {
  return (
    <Diagram>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <MiniExample verdict="invalid">
          <MiniBoard
            crop={LANDING_CROP}
            maxWidth={260}
            pieces={[
              { color: 'blue', cell: ATTACKER_CELL },
              { color: 'red', cell: TARGET_CELL },
              { color: 'red', cell: TARGET_CELL },
            ]}
            paths={[
              {
                points: [ATTACKER_CELL, TARGET_CELL],
                color: COL.blue.base,
                width: 0.12,
                dashed: true,
              },
            ]}
            rings={[{ cell: TARGET_CELL, color: 'var(--state-off)', dashed: true }]}
          />
        </MiniExample>
      </div>
    </Diagram>
  );
}

export function RulesHomeDiagram() {
  return (
    <Diagram>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <MiniBoard
          crop={{ r: 6, c: 4, size: 8 }}
          maxWidth={280}
          goal
          pieces={[
            { color: 'blue', cell: { r: 13, c: 7 } },
            { color: 'blue', cell: { r: 11, c: 7 } },
            { color: 'blue', cell: { r: 9, c: 7 } },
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
      <div style={{ ...ROW, justifyContent: 'center' }}>
        <span style={MUTED}>51</span>
        <Arrow />
        <span style={CELL}>52–56</span>
        <Arrow />
        <span style={STAR}>57</span>
      </div>
    </Diagram>
  );
}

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

function ClashCardMock({ touch = false }: { touch?: boolean }) {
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
