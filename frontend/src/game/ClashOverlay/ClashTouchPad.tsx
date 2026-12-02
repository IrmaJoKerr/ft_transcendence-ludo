import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlayerColor } from '../types';
import { CLASH_TAP_COUNT } from '../../__shared__/clash.constants';
import {
  CLASH_SWITCH_FLIP_MS,
  CLASH_SWITCH_PAD_STAGGER_MS,
  TOUCH_FLASH_MS,
} from '../timing';
import { CLASH_COLORS, TOUCH_BUTTON, TOUCH_EDGE_BUFFER, TOUCH_GAP } from './clashPhase';

// One side's 2x2 pad of 3 cm circles, painted in the server's read order:
// [top-left, top-right, bottom-left, bottom-right]. The required key is always one
// of the four, so a tap can win or lose exactly as the engine judges it.
export function TouchPad({
  side,
  color,
  pad,
  switchIndex = 0,
  flipping = false,
  active,
  onPress,
}: {
  side: 'defender' | 'attacker';
  color: PlayerColor;
  pad: string[];
  // Which switch this pad belongs to: a new index clears the lit circle.
  switchIndex?: number;
  // Edge-on while the key shifts, so the circles land their new letters with it.
  flipping?: boolean;
  active: boolean;
  // The click handler. `count` is the tap weight (1 = one press).
  onPress: (key: string, count: number) => void;
}) {
  const { t } = useTranslation();
  // The lit circle remembers WHICH switch it was pressed under, so a new pad
  // clears the flash by derivation instead of by a reset effect.
  const [pressed, setPressed] = useState<{ key: string; index: number } | null>(null);
  const flashRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A new pad must not keep a circle lit: a press from before the switch no longer
  // matches this draw, so nothing shows.
  const lit = pressed?.index === switchIndex ? pressed.key : null;

  useEffect(
    () => () => {
      if (flashRef.current) clearTimeout(flashRef.current);
    },
    [],
  );

  const tap = (key: string) => {
    if (!active) return;
    setPressed({ key, index: switchIndex });
    if (flashRef.current) clearTimeout(flashRef.current);
    flashRef.current = setTimeout(() => setPressed(null), TOUCH_FLASH_MS);
    // Cheap extra, not a requirement: Android honours this, iOS ignores it.
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(8);
    // A pad tap is worth CLASH_TAP_COUNT presses: the engine clamps the weight
    // and still caps the event rate, so this is a heavier press, not a faster one.
    onPress(key, CLASH_TAP_COUNT);
  };

  // The buffer is additive to the safe area, so the visible gap is never
  // smaller than either one and a resting thumb stays off the home indicator.
  const edge: CSSProperties =
    side === 'defender'
      ? { paddingLeft: `calc(${TOUCH_EDGE_BUFFER} + env(safe-area-inset-left))` }
      : { paddingRight: `calc(${TOUCH_EDGE_BUFFER} + env(safe-area-inset-right))` };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, ...edge }}
    >
      <div
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 12,
          letterSpacing: '0.18em',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
        }}
      >
        {side === 'attacker' ? t('game.clashAttackerRole') : t('game.clashDefenderRole')}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(2, ${TOUCH_BUTTON})`,
          // Inert dead space between the circles: a near miss must not land on
          // a decoy.
          gap: TOUCH_GAP,
        }}
      >
        {pad.map((k, index) => (
          // The wrapper owns the switch flip and the button keeps its 90 ms press flash, so the two
          // transforms never fight over one transition. The stagger lands the four new letters in a diagonal
          // sweep from the first circle, each starting CLASH_SWITCH_PAD_STAGGER_MS after the one before.
          <div
            key={k}
            style={{
              perspective: 600,
              transform: flipping ? 'rotateX(90deg)' : 'none',
              transition: `transform ${CLASH_SWITCH_FLIP_MS}ms cubic-bezier(.3,.7,.2,1) ${index * CLASH_SWITCH_PAD_STAGGER_MS}ms`,
            }}
          >
            <button
              key={k}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                tap(k);
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{
                width: TOUCH_BUTTON,
                height: TOUCH_BUTTON,
                borderRadius: '50%',
                border: `2px solid ${lit === k ? 'var(--accent-yellow)' : CLASH_COLORS[color]}`,
                background: lit === k ? CLASH_COLORS[color] : 'rgb(var(--bg-primary-rgb) / 0.85)',
                color: lit === k ? '#12100a' : 'var(--text-main)',
                fontFamily: 'var(--font-mono)',
                fontSize: 40,
                fontWeight: 900,
                lineHeight: 1,
                display: 'grid',
                placeItems: 'center',
                // pointerdown, not click: no 300 ms delay and no ghost click.
                touchAction: 'manipulation',
                WebkitTapHighlightColor: 'transparent',
                userSelect: 'none',
                cursor: active ? 'pointer' : 'default',
                opacity: active ? 1 : 0.75,
                transform: lit === k ? 'scale(0.94)' : 'none',
                transition: 'transform 90ms linear, background 90ms linear',
                boxShadow: lit === k ? `0 0 16px ${CLASH_COLORS[color]}` : 'none',
              }}
            >
              {k.toUpperCase()}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}


// Touch path: the pads render from clash_start, so the announce plus the
// countdown (4.5 s) is the player's rotation runway; they stay inert until the
// press phase opens.
export function ClashTouchPads({
  touchMode,
  iAmInClash,
  allowBothSides,
  defenderIsMe,
  attackerIsMe,
  clash,
  defenderPad,
  attackerPad,
  keyIndex,
  flipping,
  pressable,
  onKeyPress,
}: {
  touchMode: boolean;
  iAmInClash: boolean;
  allowBothSides: boolean;
  defenderIsMe: boolean;
  attackerIsMe: boolean;
  clash: { defender: PlayerColor; attacker: PlayerColor };
  defenderPad: string[];
  attackerPad: string[];
  keyIndex: number;
  flipping: boolean;
  pressable: boolean;
  onKeyPress: (key: string, count?: number) => void;
}) {
  if (!touchMode || !iAmInClash) return null;
  const showDefenderPad = allowBothSides || defenderIsMe;
  const showAttackerPad = allowBothSides || attackerIsMe;
  return (
    <>
      {showDefenderPad && (
        <div
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            bottom: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <TouchPad
            side="defender"
            color={clash.defender}
            pad={defenderPad}
            switchIndex={keyIndex}
            flipping={flipping}
            active={pressable}
            onPress={onKeyPress}
          />
        </div>
      )}
      {showAttackerPad && (
        <div
          style={{
            position: 'fixed',
            right: 0,
            top: 0,
            bottom: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <TouchPad
            side="attacker"
            color={clash.attacker}
            pad={attackerPad}
            switchIndex={keyIndex}
            flipping={flipping}
            active={pressable}
            onPress={onKeyPress}
          />
        </div>
      )}
    </>
  );
}
