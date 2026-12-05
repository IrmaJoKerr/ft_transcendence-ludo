import { useMemo } from 'react';
import type { RefObject } from 'react';
import type { GameViewState } from '../../game/reducer';
import type { connectSocket } from '../../socket';
import { retroAudio } from '../../utils/audio';

type GameSocket = ReturnType<typeof connectSocket> | null;
type BoolRef = { current: boolean };

export function useWallBreaker({
  view,
  viewRef,
  socketRef,
  isRolling,
  isRollingRef,
  isMovingPieceRef,
  pendingMoveRef,
}: {
  view: GameViewState;
  viewRef: RefObject<GameViewState>;
  socketRef: RefObject<GameSocket>;
  isRolling: boolean;
  isRollingRef: BoolRef;
  isMovingPieceRef: BoolRef;
  pendingMoveRef: BoolRef;
}) {
  // Wall Breaker: the token-priced exit is armed explicitly, so a tap in prison can
  // never spend a token by accident. The arm switch lives on the server
  // (`PlayerMeta.wallBreakerArmed`), and the engine blocks an unarmed seat at a wall.
  const wallBreakMoves = useMemo(
    () => view.legalMoves.filter((m) => m.spendsWallBreakerToken),
    [view.legalMoves],
  );
  const armSeat = view.players.find((p) => p.color === view.currentTurn);
  const breakerArmed = armSeat?.wallBreakerArmed === true;
  // Arming needs a token in hand: the engine refuses an arm without one, and the
  // column disables the button. The engine also refuses an arm out of turn.
  const canArmBreaker = view.clashMode === true && (armSeat?.wallBreakerTokens ?? 0) > 0;
  const toggleWallBreakArm = () => {
    if (!canArmBreaker) return;
    retroAudio.playUiBeep(breakerArmed ? 420 : 880, 0.06, 'square');
    socketRef.current?.emit('arm_wall_breaker', !breakerArmed);
  };
  // The Wall Breaker column is an in-game control, so it starts with the opening roll: in the
  // waiting room there is no turn to take, the engine refuses an arm ("Game not active"), and every
  // hand still holds only the dealt starting token.
  const showWallBreakerColumn = view.clashMode === true && view.status !== 'waiting';

  // Skip: the deliberate way out of a turn the armed exit is holding. The token
  // stays in hand, the dice are spent and the turn passes. The engine refuses a
  // Skip when no armed exit is on the table, so this only sends the intent.
  const skipWallBreak = () => {
    // Inert unless the roll can only reach a wall. The guards repeat the button's test
    // against the freshest view, so a curious click or a stray call emits nothing and
    // never produces a refusal.
    const v = viewRef.current;
    if (v.status !== 'active' || v.clash) return;
    if (isRolling || isRollingRef.current || isMovingPieceRef.current || pendingMoveRef.current)
      return;
    if (v.turnPhase !== 'WAITING_FOR_MOVE') return;
    const priced = v.legalMoves.filter((m) => m.spendsWallBreakerToken);
    if (priced.length === 0 || priced.length !== v.legalMoves.length) return;
    retroAudio.playUiBeep(520, 0.06);
    socketRef.current?.emit('skip_wall_breaker');
  };

  return {
    wallBreakMoves,
    breakerArmed,
    canArmBreaker,
    toggleWallBreakArm,
    showWallBreakerColumn,
    skipWallBreak,
  };
}
