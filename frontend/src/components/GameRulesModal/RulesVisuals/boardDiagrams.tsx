import { useTranslation } from 'react-i18next';
import { COL } from '../../../theme';
import { stepToCell, type Cell } from '../../../game/boardGeometry';
import { MiniBoard, MiniExample, type MiniCrop, type MiniPiece } from '../MiniBoard';
import { Arrow, Diagram, DiceFace } from './shared';
import { ATTACKER_CELL, CELL, MUTED, ROW, STAR, TARGET_CELL } from './styles';

const BLUE_BASE_PIECES: MiniPiece[] = [
  { color: 'blue', cell: { r: 10, c: 1 } },
  { color: 'blue', cell: { r: 10, c: 4 } },
  { color: 'blue', cell: { r: 13, c: 1 } },
  { color: 'blue', cell: { r: 13, c: 4 } },
];

const LANDING_CROP: MiniCrop = { r: 3, c: 0, size: 5 };
const SAFE_TARGET_CELL: Cell = { r: 6, c: 1 };
const SAFE_ATTACKER_CELL: Cell = { r: 6, c: 0 };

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
