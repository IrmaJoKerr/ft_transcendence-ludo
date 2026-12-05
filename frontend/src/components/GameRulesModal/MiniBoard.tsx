import { useId, type CSSProperties, type ReactNode } from 'react';
import { COL, type ColorKey } from '../../theme';
import { SAFE_TRACK_POSITIONS, TRACK_CELLS, type Cell } from '../../game/boardGeometry';

// Compact board drawings for the rules deck. They reuse the game's real cell
// mapping, so a diagram can never drift from the board it explains.
export type MiniCrop = { r: number; c: number; size: number };
export type MiniPiece = { color: ColorKey; cell: Cell; faded?: boolean };
export type MiniPath = {
  points: Cell[];
  color: string;
  dashed?: boolean;
  arrow?: boolean;
  startDot?: boolean;
  width?: number;
  animated?: boolean;
};
export type MiniRing = { cell: Cell; color: string; dashed?: boolean };
export type MiniAnnotation = {
  cell: Cell;
  children: ReactNode;
  placement?: 'above' | 'below' | 'left' | 'right';
  offset?: number;
};

const FULL_BOARD: MiniCrop = { r: 0, c: 0, size: 15 };

const TRACK_KEYS = new Set(TRACK_CELLS.map(({ r, c }) => `${r},${c}`));
const STAR_KEYS = new Set(
  SAFE_TRACK_POSITIONS.map((position) => {
    const cell = TRACK_CELLS[position - 1];
    return `${cell.r},${cell.c}`;
  }),
);

const START_CELLS: Partial<Record<string, ColorKey>> = {
  '6,1': 'red',
  '1,8': 'green',
  '8,13': 'yellow',
  '13,6': 'blue',
};

const YARDS: Array<{ color: ColorKey; r0: number; c0: number; r1: number; c1: number }> = [
  { color: 'red', r0: 0, c0: 0, r1: 5, c1: 5 },
  { color: 'green', r0: 0, c0: 9, r1: 5, c1: 14 },
  { color: 'yellow', r0: 9, c0: 9, r1: 14, c1: 14 },
  { color: 'blue', r0: 9, c0: 0, r1: 14, c1: 5 },
];

const BADGE: CSSProperties = {
  minWidth: 24,
  height: 24,
  padding: '0 6px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 4,
  border: '1px solid',
  background: 'rgb(var(--bg-void-rgb) / 0.82)',
  fontFamily: 'var(--font-mono)',
  fontSize: '0.72rem',
  fontWeight: 900,
  lineHeight: 1,
};

// Mirrors Board.tsx's white-core/black-outline star. It is local because the
// board draws it at a fixed 44% of a full-size cell; a diagram needs its own
// scale and pulse.
const STAR_POINTS =
  '12.00,1.93 14.63,9.44 22.58,9.62 16.25,14.45 18.54,22.07 12.00,17.54 5.46,22.07 7.75,14.45 1.42,9.62 9.37,9.44';

function inCross(r: number, c: number) {
  return (r >= 6 && r <= 8) || (c >= 6 && c <= 8);
}

function inYard(r: number, c: number) {
  return (r <= 5 && c <= 5) || (r <= 5 && c >= 9) || (r >= 9 && c <= 5) || (r >= 9 && c >= 9);
}

function laneColor(r: number, c: number): string | null {
  if (r === 7 && c >= 1 && c <= 5) return COL.red.base;
  if (c === 7 && r >= 1 && r <= 5) return COL.green.base;
  if (r === 7 && c >= 9 && c <= 13) return COL.yellow.base;
  if (c === 7 && r >= 9 && r <= 13) return COL.blue.base;
  return null;
}

function clip(
  rect: { r0: number; c0: number; r1: number; c1: number },
  crop: MiniCrop,
): { r0: number; c0: number; r1: number; c1: number } | null {
  const r0 = Math.max(rect.r0, crop.r);
  const c0 = Math.max(rect.c0, crop.c);
  const r1 = Math.min(rect.r1, crop.r + crop.size - 1);
  const c1 = Math.min(rect.c1, crop.c + crop.size - 1);
  if (r0 > r1 || c0 > c1) return null;
  return { r0, c0, r1, c1 };
}

function clampCrop(crop: MiniCrop): MiniCrop {
  const size = Math.max(4, Math.min(15, Math.round(crop.size)));
  return {
    r: Math.max(0, Math.min(15 - size, Math.round(crop.r))),
    c: Math.max(0, Math.min(15 - size, Math.round(crop.c))),
    size,
  };
}

function gridPlace(r: number, c: number, crop: MiniCrop): CSSProperties {
  return { gridRow: r - crop.r + 1, gridColumn: c - crop.c + 1 };
}

function annotationPosition(
  placement: MiniAnnotation['placement'] = 'above',
  offset = 6,
): CSSProperties {
  switch (placement) {
    case 'below':
      return { left: '50%', top: `calc(100% + ${offset}px)`, transform: 'translateX(-50%)' };
    case 'left':
      return { right: `calc(100% + ${offset}px)`, top: '50%', transform: 'translateY(-50%)' };
    case 'right':
      return { left: `calc(100% + ${offset}px)`, top: '50%', transform: 'translateY(-50%)' };
    default:
      return { left: '50%', bottom: `calc(100% + ${offset}px)`, transform: 'translateX(-50%)' };
  }
}

function visible(cell: Cell, crop: MiniCrop) {
  return (
    cell.r >= crop.r &&
    cell.r < crop.r + crop.size &&
    cell.c >= crop.c &&
    cell.c < crop.c + crop.size
  );
}

export const MINI_BOARD_CSS = `
@keyframes rulesStarPulse {
  0%, 100% { transform: scale(1); filter: drop-shadow(0 0 1px rgb(255 255 255 / 0.65)); }
  50% { transform: scale(1.2); filter: drop-shadow(0 0 5px var(--accent-yellow)); }
}
@keyframes rulesPathFlow {
  to { stroke-dashoffset: -0.72; }
}
.rules-mini-star--pulse {
  animation: rulesStarPulse 1.8s ease-in-out infinite;
  transform-origin: center;
  will-change: transform;
}
.rules-mini-path--animated {
  stroke-dasharray: 0.34 0.24;
  animation: rulesPathFlow 1.2s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .rules-mini-star--pulse,
  .rules-mini-path--animated { animation: none; }
}
@media (max-width: 600px) {
  .rules-star-arrow { display: none; }
}
`;

function MiniStar({
  scale,
  pulse,
  defeated,
  outline,
  tone = 'var(--accent-yellow)',
}: {
  scale: number;
  pulse?: boolean;
  defeated?: boolean;
  outline?: boolean;
  tone?: string;
}) {
  return (
    <span
      className={pulse ? 'rules-mini-star rules-mini-star--pulse' : 'rules-mini-star'}
      style={{
        position: 'relative',
        width: `${scale * 100}%`,
        aspectRatio: '1',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <svg
        viewBox="0 0 24 24"
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          opacity: defeated ? 0.22 : 1,
          filter: defeated
            ? 'grayscale(1)'
            : outline
              ? `drop-shadow(0 0 2px ${tone})`
              : 'drop-shadow(0 0 2px rgb(255 255 255 / 0.7))',
        }}
      >
        {outline && (
          <polygon
            points={STAR_POINTS}
            fill="none"
            stroke="#000000"
            strokeWidth={3.4}
            strokeLinejoin="miter"
          />
        )}
        <polygon
          points={STAR_POINTS}
          fill={outline ? 'none' : '#ffffff'}
          stroke={outline ? tone : '#000000'}
          strokeWidth={outline ? 1.6 : 2.2}
          strokeLinejoin="miter"
        />
      </svg>
      {defeated && (
        <span
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            color: 'var(--state-off)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
            fontWeight: 900,
            textShadow: '0 0 4px #000000',
          }}
        >
          ✕
        </span>
      )}
    </span>
  );
}

function MiniToken({ color, faded }: { color: ColorKey; faded?: boolean }) {
  const base = COL[color].base;
  return (
    <span
      style={{
        width: '100%',
        aspectRatio: '1',
        borderRadius: '50%',
        background: `radial-gradient(circle at 34% 28%, #ffffff 0 10%, ${base} 10% 100%)`,
        border: '1px solid rgb(255 255 255 / 0.9)',
        boxSizing: 'border-box',
        boxShadow: `0 0 5px ${base}, inset 0 -2px 3px rgb(0 0 0 / 0.55)`,
        opacity: faded ? 0.4 : 1,
      }}
    />
  );
}

// One rule outcome beside its board: ✓ for a legal landing, ✕ for a rejected
// one, with optional die and token prices. The glyphs are decorative; the body
// copy carries the same facts for assistive technology.
export function MiniExample({
  verdict,
  roll,
  token,
  note,
  children,
}: {
  verdict: 'valid' | 'invalid';
  roll?: number | string;
  token?: number;
  note?: ReactNode;
  children: ReactNode;
}) {
  const color = verdict === 'valid' ? 'var(--state-on)' : 'var(--state-off)';
  return (
    <div
      style={{
        flex: '1 1 170px',
        minWidth: 0,
        maxWidth: 280,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div
        style={{
          minHeight: 24,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
        }}
      >
        <span
          style={{
            ...BADGE,
            color,
            borderColor: color,
            boxShadow: `0 0 8px ${color}`,
          }}
        >
          {verdict === 'valid' ? '✓' : '✕'}
        </span>
        <span style={{ display: 'flex', gap: 4 }}>
          {token !== undefined && (
            <span
              style={{
                ...BADGE,
                color: 'var(--accent-yellow)',
                borderColor: 'var(--accent-yellow)',
              }}
            >
              🧨 {token}
            </span>
          )}
          {roll !== undefined && (
            <span
              style={{
                ...BADGE,
                color: 'var(--accent-cyan)',
                borderColor: 'var(--accent-cyan)',
              }}
            >
              🎲 {roll}
            </span>
          )}
        </span>
      </div>
      {children}
      {note && (
        <div
          style={{
            borderTop: '1px dashed rgb(var(--accent-yellow-rgb) / 0.32)',
            paddingTop: 5,
            color: 'var(--accent-yellow)',
            fontSize: '0.7rem',
            lineHeight: 1.35,
          }}
        >
          {note}
        </div>
      )}
    </div>
  );
}

export function MiniBoard({
  crop = FULL_BOARD,
  pieces = [],
  paths = [],
  rings = [],
  annotations = [],
  starMode = 'safe',
  pulseStars = false,
  starScale = 0.8,
  maxWidth = 300,
  goal = false,
}: {
  crop?: MiniCrop;
  pieces?: MiniPiece[];
  paths?: MiniPath[];
  rings?: MiniRing[];
  annotations?: MiniAnnotation[];
  starMode?: 'safe' | 'off' | 'defeated';
  pulseStars?: boolean;
  starScale?: number;
  maxWidth?: number;
  goal?: boolean;
}) {
  const markerBase = `rules-mini-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const area = clampCrop(crop);
  const cells: ReactNode[] = [];
  const occupiedStars = new Set<string>();
  for (const piece of pieces) {
    const key = `${piece.cell.r},${piece.cell.c}`;
    if (STAR_KEYS.has(key)) occupiedStars.add(key);
  }

  for (let r = area.r; r < area.r + area.size; r++) {
    for (let c = area.c; c < area.c + area.size; c++) {
      if (!inCross(r, c) || inYard(r, c)) continue;
      if (r >= 6 && r <= 8 && c >= 6 && c <= 8) continue;

      const key = `${r},${c}`;
      const start = START_CELLS[key];
      const lane = laneColor(r, c);
      const isStar = STAR_KEYS.has(key);
      const isTrack = TRACK_KEYS.has(key);
      const showStar = starMode !== 'off' && isStar && !occupiedStars.has(key);
      cells.push(
        <div
          key={key}
          style={{
            ...gridPlace(r, c, area),
            position: 'relative',
            zIndex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: start ? `${COL[start].base}55` : lane ? `${lane}55` : 'var(--board-cell)',
            border: '1px solid var(--board-line)',
            boxSizing: 'border-box',
          }}
        >
          {showStar ? (
            <MiniStar
              scale={starScale}
              pulse={pulseStars && starMode === 'safe'}
              defeated={starMode === 'defeated'}
            />
          ) : !lane && !start && !isStar && isTrack ? (
            <span
              style={{
                width: 2,
                height: 2,
                borderRadius: '50%',
                background: '#ffb8ae',
                boxShadow: '0 0 3px #ffb8ae',
              }}
            />
          ) : null}
        </div>,
      );
    }
  }

  const byCell = new Map<string, MiniPiece[]>();
  for (const piece of pieces) {
    if (!visible(piece.cell, area)) continue;
    const key = `${piece.cell.r},${piece.cell.c}`;
    const list = byCell.get(key) ?? [];
    list.push(piece);
    byCell.set(key, list);
  }

  const center = clip({ r0: 6, c0: 6, r1: 8, c1: 8 }, area);
  const goalVisible = goal && visible({ r: 7, c: 7 }, area);

  return (
    <div
      style={{
        width: '100%',
        maxWidth,
        margin: '0 auto',
        padding: '2.5%',
        boxSizing: 'border-box',
        aspectRatio: '1',
        borderRadius: 8,
        background: 'var(--board-frame)',
        border: '2px solid var(--board-yard-border)',
        boxShadow: 'var(--board-frame-shadow)',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'grid',
          gridTemplateColumns: `repeat(${area.size}, 1fr)`,
          gridTemplateRows: `repeat(${area.size}, 1fr)`,
          gap: 1,
        }}
      >
        {YARDS.map((yard) => {
          const part = clip(yard, area);
          if (!part) return null;
          const base = COL[yard.color].base;
          return (
            <div
              key={yard.color}
              style={{
                gridRow: `${part.r0 - area.r + 1} / span ${part.r1 - part.r0 + 1}`,
                gridColumn: `${part.c0 - area.c + 1} / span ${part.c1 - part.c0 + 1}`,
                zIndex: 0,
                borderRadius: 4,
                border: `1px solid ${base}99`,
                background: `linear-gradient(135deg, ${base}22, rgb(5 2 18 / 0.92))`,
                boxShadow: `inset 0 0 12px ${base}33`,
              }}
            />
          );
        })}

        {center && (
          <div
            style={{
              gridRow: `${center.r0 - area.r + 1} / span ${center.r1 - center.r0 + 1}`,
              gridColumn: `${center.c0 - area.c + 1} / span ${center.c1 - center.c0 + 1}`,
              zIndex: 0,
              border: '1px solid var(--board-yard-border)',
              borderRadius: 2,
              background: `conic-gradient(from 45deg, ${COL.yellow.base} 0 90deg, ${COL.blue.base} 90deg 180deg, ${COL.red.base} 180deg 270deg, ${COL.green.base} 270deg 360deg)`,
            }}
          />
        )}

        {cells}

        <svg
          viewBox={`0 0 ${area.size} ${area.size}`}
          preserveAspectRatio="none"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            width: '100%',
            height: '100%',
            overflow: 'visible',
            pointerEvents: 'none',
          }}
        >
          <defs>
            {paths.map((path, index) => (
              <marker
                key={`marker-${index}`}
                id={`${markerBase}-${index}`}
                markerWidth="0.6"
                markerHeight="0.6"
                refX="0.54"
                refY="0.3"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M0,0 L0.6,0.3 L0,0.6 Z" fill={path.color} />
              </marker>
            ))}
          </defs>

          {paths.map((path, index) => {
            const d = path.points
              .map((point, pointIndex) => {
                const x = point.c - area.c + 0.5;
                const y = point.r - area.r + 0.5;
                return `${pointIndex === 0 ? 'M' : 'L'} ${x} ${y}`;
              })
              .join(' ');
            return (
              <path
                key={`path-${index}`}
                d={d}
                fill="none"
                stroke={path.color}
                strokeWidth={path.width ?? 0.16}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={path.dashed ? '0.42 0.28' : undefined}
                markerEnd={path.arrow === false ? undefined : `url(#${markerBase}-${index})`}
                className={path.animated ? 'rules-mini-path--animated' : undefined}
                style={{
                  filter: `drop-shadow(0 0 2px ${path.color})`,
                  opacity: path.dashed ? 0.72 : 1,
                }}
              />
            );
          })}
          {paths.map((path, index) => {
            if (!path.startDot || path.points.length === 0) return null;
            const first = path.points[0];
            return (
              <circle
                key={`dot-${index}`}
                cx={first.c - area.c + 0.5}
                cy={first.r - area.r + 0.5}
                r={0.14}
                fill={path.color}
                style={{ filter: `drop-shadow(0 0 2px ${path.color})` }}
              />
            );
          })}
        </svg>

        {rings
          .filter((ring) => visible(ring.cell, area))
          .map((ring, index) => (
            <div
              key={`ring-${ring.cell.r}-${ring.cell.c}-${index}`}
              style={{
                ...gridPlace(ring.cell.r, ring.cell.c, area),
                zIndex: 3,
                margin: '8%',
                border: `2px ${ring.dashed ? 'dashed' : 'solid'} ${ring.color}`,
                borderRadius: 4,
                boxShadow: `0 0 8px ${ring.color}`,
                pointerEvents: 'none',
              }}
            />
          ))}

        {Array.from(byCell.entries()).map(([key, list]) => {
          const [r, c] = key.split(',').map(Number);
          const columns = list.length > 1 ? 2 : 1;
          return (
            <div
              key={`pieces-${key}`}
              style={{
                ...gridPlace(r, c, area),
                zIndex: 4,
                display: 'grid',
                gridTemplateColumns: `repeat(${columns}, 1fr)`,
                gridAutoRows: '1fr',
                gap: '4%',
                padding: list.length > 2 ? '15%' : list.length > 1 ? '12%' : '18%',
                placeItems: 'center',
                pointerEvents: 'none',
              }}
            >
              {list.map((piece, index) => (
                <MiniToken
                  key={`${piece.color}-${index}`}
                  color={piece.color}
                  faded={piece.faded}
                />
              ))}
            </div>
          );
        })}

        {Array.from(occupiedStars)
          .filter((key) => {
            const [r, c] = key.split(',').map(Number);
            return visible({ r, c }, area);
          })
          .map((key) => {
            const [r, c] = key.split(',').map(Number);
            return (
              <div
                key={`occupied-star-${key}`}
                style={{
                  ...gridPlace(r, c, area),
                  zIndex: 5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                  pointerEvents: 'none',
                }}
              >
                {starMode === 'safe' ? (
                  <MiniStar scale={starScale} pulse={pulseStars} outline />
                ) : starMode === 'defeated' ? (
                  <>
                    <MiniStar scale={starScale} outline tone="var(--state-off)" />
                    <span
                      style={{
                        position: 'absolute',
                        top: '3%',
                        right: '3%',
                        width: 12,
                        height: 12,
                        display: 'grid',
                        placeItems: 'center',
                        borderRadius: 2,
                        border: '1px solid var(--state-off)',
                        background: 'rgb(var(--bg-void-rgb) / 0.86)',
                        color: 'var(--state-off)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.58rem',
                        fontWeight: 900,
                        lineHeight: 1,
                      }}
                    >
                      ✕
                    </span>
                  </>
                ) : null}
              </div>
            );
          })}

        {goalVisible && (
          <div
            style={{
              ...gridPlace(7, 7, area),
              zIndex: 5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <svg
              viewBox="0 0 24 24"
              style={{
                width: '62%',
                height: '62%',
                display: 'block',
                filter: 'drop-shadow(0 0 4px var(--accent-yellow))',
              }}
            >
              <polygon
                points="12,2 22,21 2,21"
                fill="#ffffff"
                stroke="#000000"
                strokeWidth={2.4}
                strokeLinejoin="miter"
              />
            </svg>
          </div>
        )}

        {annotations
          .filter((annotation) => visible(annotation.cell, area))
          .map((annotation, index) => (
            <div
              key={`annotation-${annotation.cell.r}-${annotation.cell.c}-${index}`}
              style={{
                ...gridPlace(annotation.cell.r, annotation.cell.c, area),
                position: 'relative',
                zIndex: 6,
                pointerEvents: 'none',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  display: 'flex',
                  width: 'max-content',
                  ...annotationPosition(annotation.placement, annotation.offset),
                }}
              >
                {annotation.children}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
