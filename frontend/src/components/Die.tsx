import { useEffect, useRef, useState } from 'react';
import { DICE_PLAN_FLOP_MS } from '../__shared__/timing.constants';
import type { RollFlops, RollPlan } from '../__shared__/roll.types';
import { fallbackRollPlan } from '../game/timing';
import { diceFace70, type DicePart, type DicePaint } from './diceParts70';
import { diceFace80 } from './diceParts80';
import { useApp } from '../store';
import { THEME_BY_ID } from '../styles/themes';
import { retroAudio, type DiceEra } from '../utils/audio';

// Pip indexes (3×3 grid, row-major) lit per face value.
const PIP_MAP: Partial<Record<number, number[]>> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// A reading of the cube, and the spin carrying it: `rotateY(spin) rotateX(x) rotateY(y)`.
type Turn = { x: number; y: number };
type Pose = Turn & { spin: number };

// The cube at rest: the square the panel budgets for it. The acts are free to push the
// tumbling cube past it, so nothing around the die clips its box.
const SIZE = 80;
const HALF = SIZE / 2;
const FULL = 360;
const HALF_TURN = 180;
const QUARTER = 90;

// The stance a top stands in: a body diagonal on the vertical, which is the cube leaned back by
// atan(√2) about the screen's horizontal axis and then a corner's own 45° across.
const CORNER_TILT = 54.7356;
const CORNER_YAW = 45;

// The spin, drawn as beats of its own length rather than one transition, so the lean can breathe
// between them. A cube that turns without leaning is a cube on a pin; the wobble is what reads as
// a top, and it decays because a top that keeps its amplitude reads as a machine.
const SPIN_BEATS = 4;
const NUTATION = [2.2, 1.5, 1, 0.5];

// The rattle's tempo, counted in quarter turns rather than in milliseconds (38.13): one tick per
// quarter. A plan's `spinTurns` scales both the angle and this count, so a 2 s bot spin keeps a
// readable rattle instead of turning into a blur.

// The tail: the die falls off balance onto an edge (`EDGE_TIP` 45°), then flops up to
// the plan's `flops.max` times, each a quarter turn in `x`.
const EDGE_TIP = 45;

// The rotation that brings a face to the front, in degrees. A roll starts wherever the
// die already rests and ends on the face the engine sent, so this table is the only
// mapping between a value and an orientation: the faces themselves never move.
const FACE_ROTATIONS: Record<number, Turn> = {
  1: { x: 0, y: 0 },
  2: { x: -QUARTER, y: 0 },
  3: { x: 0, y: -QUARTER },
  4: { x: 0, y: QUARTER },
  5: { x: QUARTER, y: 0 },
  6: { x: 0, y: 2 * QUARTER },
};

// Where each face sits on the cube: the inverse of its rotation above, so a face's own
// pips are painted once and the cube's turn is what shows them.
const FACE_PLACEMENT: Record<number, Turn> = {
  1: { x: 0, y: 0 },
  2: { x: QUARTER, y: 0 },
  3: { x: 0, y: QUARTER },
  4: { x: 0, y: -QUARTER },
  5: { x: -QUARTER, y: 0 },
  6: { x: 0, y: 2 * QUARTER },
};

const FACES = [1, 2, 3, 4, 5, 6] as const;

// The six faces' art, built once per era and never again: the shapes are static, so a render only
// maps them to elements. `PIP_MAP` is read HERE and nowhere else, which is what keeps it the one
// table of which cells a face lights — the era modules place a pip at the index they are handed.
function partsFor(
  art: (value: number, cells: readonly number[]) => DicePart[],
): Record<number, DicePart[]> {
  const table: Record<number, DicePart[]> = {};
  for (const n of FACES) table[n] = art(n, PIP_MAP[n] ?? []);
  return table;
}
const FACE_PARTS: Record<DiceEra, Record<number, DicePart[]>> = {
  retro70: partsFor(diceFace70),
  retro80: partsFor(diceFace80),
};

// The acts' own easing. ACCEL is the throw, SPIN is constant energy, the two slowdowns
// give way, and each flop carries a hair past the edge it lands on before it settles.
const EASE = {
  accel: 'cubic-bezier(0.4, 0, 0.9, 0.6)',
  spin: 'linear',
  acute: 'cubic-bezier(0.15, 0.85, 0.25, 1)',
  slowdown: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
  flop: 'cubic-bezier(0.34, 1.45, 0.64, 1)',
} as const;

// The nearest full turn of the same reading: an angle plus 360k is the same die.
function nearestTurn(from: number, to: number): number {
  return to + Math.round((from - to) / FULL) * FULL;
}

// The same reading, brought back inside one turn.
function normalise(angle: number): number {
  return angle - Math.round(angle / FULL) * FULL;
}

// The next whole turn at or after an angle: a spin has to stop on one, or the reading drifts.
function wholeTurnAtOrAfter(from: number): number {
  return Math.ceil(from / FULL) * FULL;
}

// The tail, planned BACKWARDS from the face the engine sent (38.1). The plan owns the
// count, the fall direction and each flop's own length; zero is a real shape: no edge
// pose and no flop, so the slowdown settles directly on the face.
function tailOf(face: Turn, flops: RollFlops) {
  if (flops.count <= 0) {
    return { edge: face.x, landings: [] as number[], lengths: [] as number[] };
  }
  const steps = flops.count - 1; // the fall off the edge is the tail's first flop
  const first = face.x - steps * flops.dir * QUARTER;
  const landings: number[] = [];
  for (let i = 0; i <= steps; i++) landings.push(first + i * flops.dir * QUARTER);
  // The plan's resolved lengths are authoritative; a missing entry is padded so a
  // malformed frame can never leave a landing without a duration.
  const lengths = landings.map((_, i) => flops.lengths[i] ?? DICE_PLAN_FLOP_MS);
  return { edge: first - flops.dir * EDGE_TIP, landings, lengths };
}

// The die, as the acts its roll is made of (38.1). ACCEL is scheduled once at the
// click; the plan is frozen at its boundary and the spin/tail are planned from there,
// so a frame that arrives early can shape the spin but can never replay a past act.
export function Die({
  value,
  rolling,
  startAt = null,
  plan = null,
  tappedAt = null,
  tappedFlops = null,
}: {
  value: number;
  rolling: boolean;
  // When this die's roll began, on `performance.now`'s clock. Null for a roll this device
  // did not start, whose acts begin when its frame arrives.
  startAt?: number | null;
  // The authoritative plan for this roll, or null before a local click has made its
  // fallback. `Die` commits the newest plan it holds at ACCEL's boundary.
  plan?: RollPlan | null;
  // The catch's timestamp, null for a roll nobody tapped.
  tappedAt?: number | null;
  // The absolute flop count the roller's tap accepted. A watcher applies this number;
  // it never recomputes the fit rule from its own later clock.
  tappedFlops?: number | null;
}) {
  // The era the faces are painted in, read from the theme registry as `Board` reads its
  // piece set — so the five props stay five and no call site passes a theme (38).
  const { theme } = useApp();
  const era: DiceEra = THEME_BY_ID[theme].diceEra;
  const face = FACE_ROTATIONS[value] ?? FACE_ROTATIONS[1];
  // The cube's live orientation and the transition carrying it there: one render per act,
  // each with its own duration, which is what makes the acts read as acts.
  const [pose, setPose] = useState<Pose>(() => ({ spin: 0, ...face }));
  const [turn, setTurn] = useState<{ ms: number; ease: string }>({ ms: 0, ease: EASE.spin });
  const poseRef = useRef(pose);
  // The pose the roll started on and the corner ACCEL took it to. Both are captured once,
  // outside the spin/tail planner, so a late plan cannot turn the cube through ACCEL again.
  const restRef = useRef<Pose | null>(null);
  const cornerRef = useRef<Pose | null>(null);
  const beganRef = useRef(0);
  // The newest plan and face this render has. The boundary reads the first; the tail reads
  // the second when it is scheduled, so a face that arrives before the spin ends still lands.
  const planRef = useRef<RollPlan | null>(plan);
  planRef.current = plan;
  const faceRef = useRef(face);
  faceRef.current = face;
  const valueRef = useRef(value);
  valueRef.current = value;
  const eraRef = useRef(era);
  eraRef.current = era;
  // The plan frozen at ACCEL's boundary. Null until then, and null again at rest.
  const [committed, setCommitted] = useState<RollPlan | null>(null);

  // ACCEL, and the boundary that freezes the plan. This effect deliberately depends only
  // on the roll's identity: a plan or face arriving mid-roll must not tear ACCEL down.
  useEffect(() => {
    if (!rolling) {
      restRef.current = null;
      cornerRef.current = null;
      setCommitted(null);
      return;
    }

    if (restRef.current == null) {
      // Planned from the resting reading, never from the raw angle: the tail ends on the
      // face plus a whole number of turns, and starting the next roll there is what keeps
      // one match from accumulating a thousand degrees (38.3). The new face is NOT read
      // here: the die is still resting on the old one when ACCEL starts.
      restRef.current = {
        spin: normalise(poseRef.current.spin),
        x: normalise(poseRef.current.x),
        y: normalise(poseRef.current.y),
      };
      beganRef.current = startAt ?? performance.now();
    }
    const rest = restRef.current;
    const beganAt = beganRef.current;
    const activePlan = planRef.current ?? fallbackRollPlan();

    // ACCEL tips the die off the face it is resting on and up onto a corner, half a turn already on
    // it, so the throw has begun before the spin does.
    const corner: Pose = {
      spin: rest.spin + HALF_TURN,
      x: rest.x > 0 ? CORNER_TILT : -CORNER_TILT,
      y: rest.y + CORNER_YAW,
    };
    cornerRef.current = corner;

    const timers: ReturnType<typeof setTimeout>[] = [];
    const runAt = (ms: number, fn: () => void) => {
      timers.push(setTimeout(fn, Math.max(0, beganAt + ms - performance.now())));
    };
    const turnTo = (to: Pose, ms: number, ease: string) => {
      poseRef.current = to;
      setTurn({ ms, ease });
      setPose(to);
    };
    runAt(0, () => turnTo(corner, activePlan.accelMs, EASE.accel));
    // Option 1: the plan is read exactly here, once. A plan arriving later leaves the
    // fallback committed, which shares the same total so the landing instant is unchanged.
    runAt(activePlan.accelMs, () => {
      setCommitted(planRef.current ?? fallbackRollPlan());
    });

    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [rolling, startAt]);

  // SPIN, SLOWDOWN and the tail, planned from the committed plan. Changing the plan after
  // the boundary cannot rerun this effect because `committed` is the frozen value. A tap
  // is the one legal replan: it cuts the spin and plays ACUTE from the catch onward.
  useEffect(() => {
    if (!rolling || !committed || !cornerRef.current) return;
    const planNow = committed;
    const corner = cornerRef.current;
    const beganAt = beganRef.current;
    const spinMs = Math.max(1, planNow.spinMs);
    const spinTurns = Math.max(1, Math.round(planNow.spinTurns));
    const spinEndsAt = planNow.accelMs + spinMs;
    const ticksPerSpin = SPIN_BEATS * spinTurns;
    const acuteTurns = Math.max(1, Math.round(spinTurns / 2));
    const acuteTicks = acuteTurns * spinTurns;

    // One beat of the spin: the act's whole turning spread across `SPIN_BEATS`, with the lean
    // set off the balance by a decaying orbit — the nutation that makes it read as a top.
    const beat = (i: number): Pose => {
      const phase = (i / SPIN_BEATS) * 2 * Math.PI;
      const lean = NUTATION[i] ?? 0;
      return {
        spin: corner.spin + spinTurns * FULL * ((i + 1) / SPIN_BEATS),
        x: corner.x + lean * Math.cos(phase),
        y: corner.y + lean * Math.sin(phase),
      };
    };
    const spun = beat(SPIN_BEATS - 1);
    // A reading only exists modulo a whole turn, so the spin has to be stopped on one.
    const settleSpin = wholeTurnAtOrAfter(spun.spin);

    const timers: ReturnType<typeof setTimeout>[] = [];
    const runAt = (ms: number, fn: () => void) => {
      timers.push(setTimeout(fn, Math.max(0, beganAt + ms - performance.now())));
    };
    const turnTo = (to: Pose, ms: number, ease: string) => {
      poseRef.current = to;
      setTurn({ ms, ease });
      setPose(to);
    };
    // Whether an instant in this plan is still ahead of us. A replan turns the cube to the
    // same targets, but it must not re-voice what the room has already heard.
    const ahead = (ms: number) => beganAt + ms > performance.now();
    const tickAt = (ms: number) => {
      if (!ahead(ms)) return;
      runAt(ms, () => retroAudio.playDiceSpinTick(eraRef.current));
    };
    // The tail from an instant: one flop per landing, each with the plan's own length. The
    // last landing is the settle, so the face is HEARD as well as seen (38. Q); zero flops
    // lands on the face at the end of the slowdown instead, with no edge pose.
    const flopFrom = (tail: ReturnType<typeof tailOf>, spin: number, at: number) => {
      tail.landings.forEach((x, i) => {
        const ms = tail.lengths[i] ?? DICE_PLAN_FLOP_MS;
        const last = i === tail.landings.length - 1;
        runAt(at, () =>
          turnTo({ spin, x, y: faceRef.current.y }, ms, EASE.flop),
        );
        const hits = at + ms;
        if (ahead(hits)) {
          runAt(hits, () => {
            if (last) retroAudio.playDiceSettle(valueRef.current, eraRef.current);
            else retroAudio.playDiceFlop(i, eraRef.current);
          });
        }
        at = hits;
      });
    };
    // Settle from the spin's end: a zero-flop plan goes straight to the face over the
    // chosen slowdown and voices the settle at its end; every other plan tips onto the
    // edge first. `slowdownMs` is the standard act, or ACUTE's shorter one on a tap.
    const settleFrom = (
      spin: number,
      at: number,
      tail: ReturnType<typeof tailOf>,
      slowdownMs: number,
    ) => {
      if (tail.landings.length === 0) {
        runAt(at, () => {
          const faceNow = faceRef.current;
          turnTo({ spin, x: faceNow.x, y: faceNow.y }, slowdownMs, EASE.slowdown);
          runAt(at + slowdownMs, () =>
            retroAudio.playDiceSettle(valueRef.current, eraRef.current),
          );
        });
        return;
      }
      runAt(at, () => {
        const faceNow = faceRef.current;
        turnTo({ spin, x: tail.edge, y: faceNow.y }, slowdownMs, EASE.slowdown);
      });
      flopFrom(tail, spin, at + slowdownMs);
    };

    const hasTap =
      tappedAt != null && tappedFlops != null && tappedAt < beganAt + spinEndsAt;

    if (!hasTap) {
      // The whole untapped roll: the spin to its drawn end, then the plan's tail.
      for (let i = 0; i < SPIN_BEATS; i++) {
        // The beats divide the drawn length, so the act's angular speed is the draw's.
        const since = Math.round((spinMs * i) / SPIN_BEATS);
        const until = Math.round((spinMs * (i + 1)) / SPIN_BEATS);
        runAt(planNow.accelMs + since, () => turnTo(beat(i), until - since, EASE.spin));
      }
      const tickEvery = spinMs / ticksPerSpin;
      for (let i = 1; i <= ticksPerSpin; i++) tickAt(planNow.accelMs + i * tickEvery);
      runAt(spinEndsAt, () => {
        const tail = tailOf(faceRef.current, planNow.flops);
        settleFrom(settleSpin, spinEndsAt, tail, planNow.slowdownMs);
      });
    } else {
      // A catch replans only what is left of the roll: the spin is cut where the hand met it,
      // and every target is a pure function of pose, catch and accepted flop count. The
      // flops are the roller's absolute count, flat 200 ms each when the tap added one.
      const catchMs = Math.max(
        planNow.accelMs,
        Math.min(spinEndsAt - 1, tappedAt - beganAt),
      );
      const spunFor = Math.max(0, catchMs - planNow.accelMs);
      const cut: Pose = {
        spin: corner.spin + spinTurns * FULL * (spunFor / spinMs) + acuteTurns * FULL,
        x: corner.x,
        y: corner.y,
      };
      const cutSpin = wholeTurnAtOrAfter(cut.spin);
      const acuteEndsAt = catchMs + planNow.acuteMs;
      const tappedShape: RollFlops =
        tappedFlops === planNow.flops.count
          ? planNow.flops
          : {
              ...planNow.flops,
              count: tappedFlops,
              lengths: Array.from({ length: tappedFlops }, () => DICE_PLAN_FLOP_MS),
            };
      runAt(catchMs, () => turnTo(cut, planNow.acuteMs, EASE.acute));
      // The ticks the catch cancelled are not replayed: the acute act has its own, from the
      // catch onwards, at the spacing the act itself turns at.
      const acuteEvery = planNow.acuteMs / acuteTicks;
      for (let i = 1; i <= acuteTicks; i++) tickAt(catchMs + i * acuteEvery);
      runAt(acuteEndsAt, () => {
        const tail = tailOf(faceRef.current, tappedShape);
        settleFrom(cutSpin, acuteEndsAt, tail, planNow.acuteSlowdownMs);
      });
    }

    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [rolling, committed, tappedAt, tappedFlops]);

  // What the cube shows. While a roll runs that is the live act; at rest it is the stored
  // angle's nearest full turn of the engine's face, which is the same die seen the same way
  // and is how the angle is normalised between rolls (38.3).
  const shown = rolling
    ? pose
    : {
        spin: normalise(pose.spin),
        x: nearestTurn(pose.x, face.x),
        y: nearestTurn(pose.y, face.y),
      };

  return (
    // The shadow sits outside the cube: a filter on the element that carries
    // `preserve-3d` flattens it, which is the one thing that would break the die.
    <div
      style={{ width: SIZE, height: SIZE, filter: 'drop-shadow(0 14px 12px var(--dice-shadow))' }}
    >
      <div style={{ width: SIZE, height: SIZE, perspective: 520 }}>
        <div
          className="die-cube"
          style={{
            position: 'relative',
            width: SIZE,
            height: SIZE,
            transformStyle: 'preserve-3d',
            // The spin leads: it is the turn about the vertical, which the lean makes the
            // cube's own diagonal, so the list reads as a top and then as a tumble.
            transform: `rotateY(${shown.spin}deg) rotateX(${shown.x}deg) rotateY(${shown.y}deg)`,
            // At rest there is never a turn to play: the flop already landed the face, and
            // a die that was never watched (a rejoin) is simply correct on its next render.
            transition: rolling && turn.ms > 0 ? `transform ${turn.ms}ms ${turn.ease}` : 'none',
            willChange: 'transform',
          }}
        >
          {FACES.map((n) => (
            <Face key={n} value={n} />
          ))}
        </div>
      </div>
    </div>
  );
}

// One face of the cube: the era's art painted once and placed by its own rotation, so the
// cube's turn is the only thing that decides which face is showing.
function Face({ value }: { value: number }) {
  const placement = FACE_PLACEMENT[value];
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backfaceVisibility: 'hidden',
        transform: `rotateX(${placement.x}deg) rotateY(${placement.y}deg) translateZ(${HALF}px)`,
      }}
    >
      <DiceFace value={value} />
    </div>
  );
}

// How a face module's paint slot becomes a colour: the eight `--dice-*` tokens by role, and
// the only place those names meet the stylesheet. No hex lives here, so the two eras can
// disagree about what a die is without one line of this file changing.
const PAINT_TOKEN: Record<DicePaint, string> = {
  hi: 'var(--dice-hi)',
  edge: 'var(--dice-edge)',
  pip: 'var(--dice-pip)',
  pipShade: 'var(--dice-pip-shade)',
  pipAlt: 'var(--dice-pip-alt)',
  none: 'none',
};

// One shape of a face, in the 100-unit box both era modules draw in.
function DiceShape({ part }: { part: DicePart }) {
  const paint = (slot?: DicePaint) => (slot === undefined ? undefined : PAINT_TOKEN[slot]);
  if (part.kind === 'rect') {
    return (
      <rect
        x={part.x}
        y={part.y}
        width={part.w}
        height={part.h}
        rx={part.r}
        fill={paint(part.fill)}
        stroke={paint(part.stroke)}
        strokeWidth={part.strokeW}
        opacity={part.opacity}
      />
    );
  }
  return (
    <circle
      cx={part.cx}
      cy={part.cy}
      r={part.r}
      fill={paint(part.fill)}
      stroke={paint(part.stroke)}
      strokeWidth={part.strokeW}
      strokeDasharray={part.dash}
      opacity={part.opacity}
    />
  );
}

// One die face: the stylesheet body plus the current era's art from `diceParts70/80`.
// `size` is the only difference between the 80 px cube and the 38 px roster die, so
// `MiniDie` reuses this component. Era comes from the store; the 80s bloom is CSS.
export function DiceFace({ value, size = SIZE }: { value: number; size?: number }) {
  const { theme } = useApp();
  const era: DiceEra = THEME_BY_ID[theme].diceEra;
  const parts = FACE_PARTS[era][value] ?? [];

  return (
    <div
      className="die-face"
      data-era={era}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        boxSizing: 'border-box',
        borderRadius: Math.round((size * 17) / SIZE),
        border: '1px solid var(--dice-edge)',
        background: 'linear-gradient(150deg, var(--dice-face), var(--dice-face-shade))',
        overflow: 'hidden',
      }}
    >
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        {parts.map((part, i) => (
          <DiceShape key={i} part={part} />
        ))}
      </svg>
    </div>
  );
}
