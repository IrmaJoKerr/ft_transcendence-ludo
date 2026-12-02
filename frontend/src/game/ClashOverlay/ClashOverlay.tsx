import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ClashResult, GameViewState } from '../reducer';
import type { PlayerColor } from '../types';
import { isMobileOS } from '../../utils/device';
import { retroAudio } from '../../utils/audio';
import { CLASH_STAGE_MAX_PX } from '../ResultFx';
import {
  CLASH_ANNOUNCE_MS,
  CLASH_COUNTDOWN_MS,
  CLASH_PRESS_MS,
} from '../../__shared__/timing.constants';
import {
  CLASH_FIGHT_FLASH_MS,
  CLASH_UI_TICK_MS,
  CLASH_SWITCH_WARN_MS,
  CLASH_SWITCH_WARN_HOLD_MS,
  CLASH_SWITCH_FLIP_MS,
  clashCardMs,
} from '../timing';
import { legacyPad, phaseAt, TOUCH_BUTTON, TOUCH_EDGE_BUFFER } from './clashPhase';
import { useIsPortrait, useNow } from './useClashClock';
import { ClashPlatesHeader, RoundBadge } from './ClashHud';
import { ClashLiveStage } from './ClashLiveStage';
import { ClashResultCard } from './ClashResultCard';
import { ClashTouchPads } from './ClashTouchPad';

type Props = {
  clash: NonNullable<GameViewState['clash']>;
  result: ClashResult | null;
  myColor: PlayerColor;
  // The room's seats: the result card names the winner in the breach sentence, and this
  //  is the only place the name can come from — `ResultFx` draws a finished string and
  //  never sees a player (25.4).
  players: GameViewState['players'];
  onKeyPress: (key: string, count?: number) => void;
  onComplete: () => void;
  // Hotseat only: one device controls both seats, so BOTH sides' inputs must be
  //  accepted at once. PvP/PvE leave this false: each player only presses their
  //  own side's keys.
  allowBothSides?: boolean;
  // The room's `captureFx` rule: the ONE gate on every act of the card (25.7). Off
  //  means no scene, no scene sound and a text-only card of `CLASH_TEXT_ONLY_MS`.
  animations?: boolean;
};

// The clash QTE. One overlay serves keyboard and touch: `isMobileOS()` picks the input mechanism
// (2x2 circles against keydown) and arms the portrait gate, and everything else — phases, meters,
// result card — is identical on both.
export function ClashOverlay({
  clash,
  result,
  myColor,
  players,
  onKeyPress,
  onComplete,
  allowBothSides = false,
  animations = true,
}: Props) {
  const { t } = useTranslation();
  const now = useNow(CLASH_UI_TICK_MS);
  // One clock for every engine-deadline comparison: the tick is local, `serverOffset` makes it server time.
  const offsetMs = clash.serverOffset ?? 0;
  const clock = now + offsetMs;
  const phase = phaseAt(clash, clock);
  const touchMode = useMemo(() => isMobileOS(), []);
  const portrait = useIsPortrait(touchMode);
  const rootRef = useRef<HTMLDivElement>(null);

  // The card's own length (25.8), from its parts: the scene's acts plus the read window, the
  // breach's three acts with no read window, or the text-only length when the room has the acts
  // switched off.
  const cardMs = clashCardMs(result, result?.attacker ?? clash.attacker, animations);

  // Key-shift schedule. `keyIndex` is which letter of each side's schedule the SERVER
  // is accepting; `flipping` is the half-flip before a switch (the badge is edge-on
  // exactly at the instant), `flash` the beat after it, `warning` the 400 ms lead.
  const shiftSchedule = clash.switchAt ?? [];
  // The switch state that the timers drive, stamped with the clash it belongs to: a chain's next
  // round is a new clash, so a value left over from the last round must not apply.
  const [shift, setShift] = useState({
    startedAt: clash.startedAt,
    index: 0,
    flipping: false,
    flash: false,
    warning: false,
  });
  const current =
    shift.startedAt === clash.startedAt
      ? shift
      : {
          ...shift,
          startedAt: clash.startedAt,
          index: 0,
          flipping: false,
          flash: false,
          warning: false,
        };
  // The letter is derived from the clock too, so a client joining mid-press shows the live
  // letter immediately. The 250 ms tick may lag by one; each switch timer sets the exact
  // index, later winning, clamped to the schedule's last letter.
  const scheduleLength = Math.max(
    1,
    clash.attackerKeys?.length ?? 1,
    clash.defenderKeys?.length ?? 1,
  );
  const derivedIndex = shiftSchedule.filter((at) => clock >= at).length;
  const keyIndex = Math.min(Math.max(derivedIndex, current.index), scheduleLength - 1);
  const { flipping, flash, warning } = current;

  // Schedule every switch on the SERVER clock. `serverOffset` (derived once by the reducer from the
  // frame's `serverNow`) turns an absolute engine stamp into a local delay, so a device whose clock
  // is minutes out still flips when the engine switches.
  useEffect(() => {
    const at = clash.switchAt ?? [];
    if (!at.length) return;
    const startedAt = clash.startedAt;
    const patch = (next: Partial<typeof shift>) =>
      setShift((prev) =>
        prev.startedAt === startedAt
          ? { ...prev, ...next }
          : { startedAt, index: 0, flipping: false, flash: false, warning: false, ...next },
      );
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (serverAt: number, fn: () => void) => {
      timers.push(setTimeout(fn, Math.max(0, serverAt - offsetMs - Date.now())));
    };
    at.forEach((when, i) => {
      if (Date.now() + offsetMs >= when) return;
      // The warning is the only cue in its 400 ms: the sting sounds WITH it, not on the flip (the flip
      // already has the banner, the pad change and the round's own tone, so a voice landing there
      // would double the cue instead of warning).
      later(when - CLASH_SWITCH_WARN_MS, () => {
        patch({ warning: true });
        retroAudio.playCyberReject();
      });
      later(when - CLASH_SWITCH_FLIP_MS, () => patch({ flipping: true }));
      later(when, () => patch({ index: i + 1, flipping: false, flash: true }));
      later(when + CLASH_SWITCH_WARN_HOLD_MS, () => patch({ warning: false }));
      later(when + CLASH_SWITCH_FLIP_MS, () => patch({ flash: false }));
    });
    return () => timers.forEach(clearTimeout);
  }, [clash.startedAt, clash.switchAt, offsetMs]);

  const attackerIsMe = clash.attacker === myColor;
  const defenderIsMe = clash.defender === myColor;
  const iAmInClash = attackerIsMe || defenderIsMe || allowBothSides;
  // The live letter per side: the schedule's current element, or the round's opening
  // letter on a room with the mutator off (and on any frame from an older engine).
  const attackerKey = clash.attackerKeys?.[keyIndex] ?? clash.attackerKey;
  const defenderKey = clash.defenderKeys?.[keyIndex] ?? clash.defenderKey;
  // The server deals one pad per schedule entry. Clamp each side to its last pad
  // (a shorter array from an older frame) and fall back to the deterministic legacy
  // pad only when the arrays are absent entirely.
  const padAt = (pads: string[][] | undefined, side: 'attacker' | 'defender', key: string) => {
    if (!pads?.length) return legacyPad(side, key);
    return pads[Math.min(keyIndex, pads.length - 1)];
  };
  const attackerPad = padAt(clash.attackerPads, 'attacker', attackerKey);
  const defenderPad = padAt(clash.defenderPads, 'defender', defenderKey);
  const myKey = attackerIsMe ? attackerKey : defenderKey;
  // Hotseat: a single device owns BOTH seats, so both sides' keys are accepted.
  const listenerKeys = useMemo(
    () => (allowBothSides ? [attackerKey, defenderKey] : [myKey]),
    [allowBothSides, attackerKey, defenderKey, myKey],
  );
  // One clash is one round today; a chain receives a fresh server-dealt package per round.
  const round = clash.round ?? 1;
  // Clash CHAIN: a stacked square costs one round per defender. The engine stamps
  // the round on every clash_start of a chain, so a single clash reads 1/1 and
  // the badge below renders nothing: this card is unchanged for it.
  const totalRounds = clash.totalRounds ?? 1;
  // The overlay swallows every tap: a stray tap must not emit a roll or a move and
  // spend rate-limit tokens. A native non-passive listener is required, because
  // preventDefault on a passive one is ignored.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const swallow = (e: Event) => {
      e.preventDefault();
    };
    el.addEventListener('touchstart', swallow, { passive: false });
    el.addEventListener('pointerdown', swallow, { passive: false });
    el.addEventListener('gesturestart', swallow);
    return () => {
      el.removeEventListener('touchstart', swallow);
      el.removeEventListener('pointerdown', swallow);
      el.removeEventListener('gesturestart', swallow);
    };
  }, []);

  // Keypresses count only during the PRESSING phase. Matching is generous: `e.code`
  // is the physical key (KeyZ), so the QWERTY position works on any layout, and
  // `e.key` is the produced character, compared case-insensitively. Either counts.
  useEffect(() => {
    if (!iAmInClash || phase !== 'pressing' || result) return;
    const hitKey = (e: KeyboardEvent, k: string) =>
      e.code === `Key${k.toUpperCase()}` ||
      (typeof e.key === 'string' && e.key.toLowerCase() === k);
    const handler = (e: KeyboardEvent) => {
      const hit = listenerKeys.find((k) => hitKey(e, k));
      if (hit) onKeyPress(hit);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [iAmInClash, phase, listenerKeys, result, onKeyPress]);

  // Auto-dismiss the result card; the reducer keeps `clash` alive until this fires or
  // the engine releases it. The timer depends only on the result: `onComplete` is
  // inline in Game.tsx, and listing it restarted the timer on every parent render.
  const completeRef = useRef(onComplete);
  useEffect(() => {
    completeRef.current = onComplete;
  }, [onComplete]);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => completeRef.current(), cardMs);
    return () => clearTimeout(timer);
  }, [result, cardMs]);

  // Best-effort landscape lock, armed only where the touch path is active. It
  // needs fullscreen on Android Chrome and does not exist on iOS Safari, so the
  // portrait gate below is the mechanism and this is the bonus.
  useEffect(() => {
    if (!touchMode) return;
    const orientation = screen.orientation as
      (Omit<ScreenOrientation, 'lock'> & { lock?: (o: string) => Promise<void> }) | undefined;
    try {
      const lock = orientation?.lock?.('landscape');
      if (lock && typeof lock.catch === 'function') lock.catch(() => undefined);
    } catch {
      // Not supported here: the portrait gate carries the requirement.
    }
  }, [touchMode]);

  const countdownSecs = Math.max(0, Math.ceil((clash.countdownDeadline - clock) / 1000));
  const fightFlash = phase === 'pressing' && clock - clash.countdownDeadline < CLASH_FIGHT_FLASH_MS;
  const pressable = !result && phase === 'pressing';
  // The stage never outgrows the room the pads leave (25.13): one pad online, two in hotseat (the
  // branch is `allowBothSides`).
  const padCount = touchMode ? (allowBothSides ? 2 : 1) : 0;
  const padsCss = padCount ? `calc(${padCount} * ${TOUCH_BUTTON})` : '0px';
  const stageWidth = `min(60vw, ${CLASH_STAGE_MAX_PX}px, calc(100vw - ${padsCss} - 2 * ${TOUCH_EDGE_BUFFER}))`;

  const plates = (
    <ClashPlatesHeader
      clash={clash}
      defenderIsMe={defenderIsMe}
      attackerIsMe={attackerIsMe}
    />
  );

  return (
    <div
      ref={rootRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,.72)',
        backdropFilter: 'blur(4px)',
        touchAction: 'manipulation',
        overscrollBehavior: 'none',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <div
        style={{
          width: 'min(92vw, 860px)',
          borderRadius: 24,
          padding: '44px 56px 48px',
          textAlign: 'center',
          background: 'var(--bg-card)',
          border: 'var(--card-border-style)',
          boxShadow: 'var(--box-shadow)',
        }}
      >
        {result ? (
          <ClashResultCard
            clash={clash}
            result={result}
            animations={animations}
            myColor={myColor}
            players={players}
            stageWidth={stageWidth}
          />
        ) : phase === 'announce' ? (
          <>
            <div
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: 66,
                letterSpacing: '.14em',
                lineHeight: 1.1,
                color: 'var(--accent-yellow)',
              }}
            >
              {t('game.clashAnnounceTitle')}
            </div>
            <div style={{ marginTop: 10, fontSize: 14, color: 'var(--text-muted)' }}>
              {t('game.clashAnnounceBody')}
            </div>
            <div style={{ marginTop: 4, fontSize: 12, color: 'var(--text-muted)' }}>
              {t('game.clashAnnounceTiming', {
                reveal: CLASH_ANNOUNCE_MS / 1000,
                countdown: CLASH_COUNTDOWN_MS / 1000,
                clash: CLASH_PRESS_MS / 1000,
              })}
            </div>
            {totalRounds > 1 && (
              <div style={{ marginTop: 18 }}>
                <RoundBadge round={round} total={totalRounds} />
              </div>
            )}
            <div style={{ marginTop: 22 }}>{plates}</div>
          </>
        ) : (
          <ClashLiveStage
            clash={clash}
            phase={phase}
            countdownSecs={countdownSecs}
            fightFlash={fightFlash}
            warning={warning}
            flipping={flipping}
            flash={flash}
            defenderKey={defenderKey}
            attackerKey={attackerKey}
            defenderIsMe={defenderIsMe}
            attackerIsMe={attackerIsMe}
            touchMode={touchMode}
            iAmInClash={iAmInClash}
            round={round}
            totalRounds={totalRounds}
          />
        )}
      </div>

      <ClashTouchPads
        touchMode={touchMode}
        iAmInClash={iAmInClash}
        allowBothSides={allowBothSides}
        defenderIsMe={defenderIsMe}
        attackerIsMe={attackerIsMe}
        clash={clash}
        defenderPad={defenderPad}
        attackerPad={attackerPad}
        keyIndex={keyIndex}
        flipping={flipping}
        pressable={pressable}
        onKeyPress={onKeyPress}
      />

      {/* Portrait gate: only where the touch path is active (a desktop window is
          never gated for nothing), and it must not swallow keydown, so a tablet
          with a keyboard case can always fall back to its keys. */}
      {touchMode && portrait && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            padding: 24,
            textAlign: 'center',
            background: 'rgba(0, 0, 0, 0.94)',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: 16,
              letterSpacing: '.12em',
              color: 'var(--accent-yellow)',
            }}
          >
            {t('game.clashRotateTitle')}
          </div>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 14,
              color: 'var(--text-muted)',
              maxWidth: 420,
              lineHeight: 1.5,
            }}
          >
            {t('game.clashRotateBody')}
          </div>
        </div>
      )}
    </div>
  );
}
