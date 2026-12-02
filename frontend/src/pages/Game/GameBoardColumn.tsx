import type { RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { TFunction } from 'i18next';
import { Board } from '../../components/Board';
import { CyberButton } from '../../components/CyberModal';
import { GoalBurst } from '../../components/GoalBurst';
import { GoalCard, GOAL_CARD_ASPECT, GOAL_CARD_MAX_PX } from '../../components/GoalCard';
import { GoalConfetti } from '../../components/GoalConfetti';
import type { GameViewState } from '../../game/reducer';
import {
  ResultFx,
  FLASH_CARD_ASPECT,
  FLASH_CARD_STAGE_MAX_PX,
  FLASH_CARD_VIEWBOX,
} from '../../game/ResultFx';
import {
  CAPTURE_CARD_FADE_MS,
  CAPTURE_CARD_MS,
  GOAL_CARD_FADE_MS,
  GOAL_CARD_MS,
} from '../../__shared__/timing.constants';
import type { PlayerColor } from '../../game/types';
import type { ActiveMatch, LastResult } from '../../store';
import { RETRO_BTN } from '../../styles/tw';
import { retroAudio } from '../../utils/audio';
import { SEAT_HUES } from './gamePageHelpers';

type GameBoardColumnProps = {
  t: TFunction;
  view: GameViewState;
  activeMatch: NonNullable<ActiveMatch>;
  isGuest: boolean;
  flashCard: { id: number; attacker: PlayerColor; defender: PlayerColor } | null;
  goalFx: { id: number; color: PlayerColor; x: number; y: number; count: number } | null;
  compactFit: boolean;
  fittedLayout: boolean;
  boardMaxWidth: string;
  boardMarginRight: string | undefined;
  controlsRef: RefObject<HTMLDivElement | null>;
  actionsRef: RefObject<HTMLDivElement | null>;
  isGameEnded: boolean;
  isRolling: boolean;
  animatingPiece: { pieceId: string; step: number } | null;
  captureFx: { color: string; to: number } | null;
  breakerArmed: boolean;
  canSkipWallBreak: boolean;
  movePiece: (pieceId: string) => void;
  skipWallBreak: () => void;
  navigate: (path: string) => void;
  setIsControlsModalOpen: (open: boolean) => void;
  setIsAbortModalOpen: (open: boolean) => void;
  setIsSystemModalOpen: (open: boolean) => void;
  setLastResult: (result: LastResult) => void;
  setShowResultsModal: (open: boolean) => void;
  setActiveMatch: (match: ActiveMatch) => void;
};

export function GameBoardColumn({
  t, view, activeMatch, isGuest, flashCard, goalFx, compactFit, fittedLayout, boardMaxWidth,
  boardMarginRight, controlsRef, actionsRef, isGameEnded, isRolling, animatingPiece, captureFx,
  breakerArmed, canSkipWallBreak, movePiece, skipWallBreak, navigate, setIsControlsModalOpen,
  setIsAbortModalOpen, setIsSystemModalOpen, setLastResult, setShowResultsModal, setActiveMatch,
}: GameBoardColumnProps) {
  return (
    <>
            {/* COLUMN 2: QUANTUM LUDO MATRIX / BOARD */}
            <div
              className="order-1 xl:order-none"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '100%',
                // Anchor the opt-in flash card (below) over the board, not the screen.
                position: 'relative',
                // Fitted: the board yields the roster panel's overhang and then biases right
                // (see boardMaxWidth / boardMarginRight); the stacked layout stays centred.
                maxWidth: boardMaxWidth,
                justifySelf: fittedLayout ? 'end' : 'center',
                marginRight: boardMarginRight,
              }}
            >
              {/* The opt-in capture flash card (25.6, re-based in 25.17): top centre of the
                  board column, over the board and not the screen, no scrim, pointerEvents
                  none. Event-driven: a capture mounts it, the next move or roll unmounts it,
                  and the wrapper fades it out so an idle board never keeps a stale cell.
                  It plays the clash card's own scene at the clash stage's own 0.8 — same
                  pixels per unit, same 4:3, same clock — so no clip is rescaled; only the
                  window is smaller (the versus columns are cropped away) and the chrome is
                  the clash card's, with 3 mm of padding instead of 44/56 px. */}
              {flashCard && (
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    // 92 % of the board column, less the 3 mm padding on both sides, then
                    // the ratio cap: 48vw is 0.8 of the clash stage's 60vw, so the two
                    // stages cross 700 px together and are never in different regimes.
                    width: `min(calc(92% - 2 * 3mm), 48vw, ${FLASH_CARD_STAGE_MAX_PX}px)`,
                    aspectRatio: FLASH_CARD_ASPECT,
                    boxSizing: 'content-box',
                    padding: '3mm',
                    borderRadius: 12,
                    background: 'var(--bg-card)',
                    border: 'var(--card-border-style)',
                    boxShadow: 'var(--box-shadow)',
                    overflow: 'hidden',
                    zIndex: 30,
                    pointerEvents: 'none',
                    animation: `flash-card-out ${CAPTURE_CARD_FADE_MS}ms ease-in ${CAPTURE_CARD_MS - CAPTURE_CARD_FADE_MS}ms both`,
                  }}
                >
                  <ResultFx
                    key={`flash-${flashCard.id}`}
                    kind="capture"
                    attacker={flashCard.attacker}
                    defender={flashCard.defender}
                    n={1}
                    totalRounds={1}
                    viewBox={FLASH_CARD_VIEWBOX}
                  />
                </div>
              )}
              {/* The goal celebration (32.5): the arrival, then exactly ONE overlay. The
                  starburst is the arrival and sits above everything — the piece has left its
                  cell, so the burst is the only thing on the square, and with the ramp card
                  mounted it would otherwise burn down behind it. The overlay is the room's
                  effects rule and never both: the ramp card on the flash card's own chrome, or
                  the confetti. Both are pinned to the cell the piece left (viewport
                  coordinates, measured when the walk landed) and neither takes a click. */}
              {goalFx && (
                <>
                  {createPortal(
                    <div
                      style={{
                        position: 'fixed',
                        left: goalFx.x,
                        top: goalFx.y,
                        width: 0,
                        height: 0,
                        zIndex: 40,
                        pointerEvents: 'none',
                      }}
                    >
                      <GoalBurst key={`goal-burst-${goalFx.id}`} color={SEAT_HUES[goalFx.color]} />
                    </div>,
                    document.body,
                  )}
                  {view.captureFx ? (
                    <div
                      key={`goal-card-${goalFx.id}`}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        // The flash card's own window and chrome, so the two cards are one
                        // family: 92 % of the board column less its 3 mm padding, the ratio
                        // cap, and the same border and shadow.
                        width: `min(calc(92% - 2 * 3mm), 48vw, ${GOAL_CARD_MAX_PX}px)`,
                        aspectRatio: GOAL_CARD_ASPECT,
                        boxSizing: 'content-box',
                        padding: '3mm',
                        borderRadius: 12,
                        background: 'var(--bg-card)',
                        border: 'var(--card-border-style)',
                        boxShadow: 'var(--box-shadow)',
                        overflow: 'hidden',
                        zIndex: 30,
                        pointerEvents: 'none',
                        animation: `goal-card-out ${GOAL_CARD_FADE_MS}ms ease-in ${GOAL_CARD_MS}ms both`,
                      }}
                    >
                      <GoalCard color={goalFx.color} count={goalFx.count} />
                    </div>
                  ) : (
                    createPortal(
                      <div
                        style={{
                          position: 'fixed',
                          left: goalFx.x,
                          top: goalFx.y,
                          width: 0,
                          height: 0,
                          zIndex: 35,
                          pointerEvents: 'none',
                        }}
                      >
                        <GoalConfetti
                          key={`goal-confetti-${goalFx.id}`}
                          color={SEAT_HUES[goalFx.color]}
                        />
                      </div>,
                      document.body,
                    )
                  )}
                </>
              )}
              {(() => {
                const currentTurnPlayer = view.players.find((p) => p.color === view.currentTurn);
                const isBotTurn = currentTurnPlayer?.isBot ?? false;
                const activeLegalMoves = isRolling || isBotTurn ? [] : view.legalMoves;

                return (
                  <div style={{ width: '100%' }} id="gameBoardWrap">
                    <Board
                      pieces={view.pieces}
                      players={view.players}
                      legalMoves={activeLegalMoves}
                      onPieceClick={isRolling || isBotTurn ? () => {} : movePiece}
                      animating={animatingPiece}
                      fx={captureFx}
                      noSafeZones={view.noSafeZones}
                      breakerArmed={breakerArmed}
                    />
                  </div>
                );
              })()}

              {/* Under the board, in every mode and also mid-game. The controls
                  popover and the rules deck used to share one column box; they
                  are two controls now, so neither label covers both. This column
                  is `order-1` when the layout stacks, so one placement serves the
                  desktop second column and the tablet/phone stack alike. */}
              <div
                ref={controlsRef}
                id="gameControlsRow"
                style={{
                  display: 'flex',
                  gap: 10,
                  width: '100%',
                  marginTop: compactFit ? 6 : 10,
                }}
              >
                <CyberButton
                  label={t('gameExtra.controlsSettings')}
                  variant="cyan"
                  onClick={() => {
                    retroAudio.playUiBeep(600, 0.05);
                    setIsControlsModalOpen(true);
                  }}
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    textAlign: 'center',
                    ...(compactFit ? { paddingTop: 8, paddingBottom: 8 } : {}),
                  }}
                />
                <CyberButton
                  label={t('gameExtra.gameRulesBtn')}
                  variant="pink"
                  onClick={() => {
                    retroAudio.playUiBeep(600, 0.05);
                    setIsSystemModalOpen(true);
                  }}
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    textAlign: 'center',
                    ...(compactFit ? { paddingTop: 8, paddingBottom: 8 } : {}),
                  }}
                />
              </div>

              {/* In-game actions: one full-width stack, last in the board column.
                  RETURN stays the raw square button; ABORT and SKIP stay clipped
                  CyberButtons. DOM and focus order is Return -> Abort -> Skip.
                  The stack keeps the same 10 px rhythm as the controls row and the
                  buttons inside it; no auto margin reopens the old desktop gap. */}
              <div
                ref={actionsRef}
                id="gameActionStack"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: compactFit ? 4 : 10,
                  width: '100%',
                  marginTop: compactFit ? 6 : 10,
                  paddingTop: 0,
                }}
              >
                {/* RETURN TO LOBBY BUTTON (every ended game, a live online PvP, and a live PvE that
                    holds an account's seat: the seat and the board stay, so the lobby's rejoin
                    banner has a door out of the room to answer. A guest PvE has no account to list,
                    and a live hotseat keeps ABORT MATCH as its only exit.) */}
                {(isGameEnded ||
                  activeMatch.mode === 'pvp' ||
                  (activeMatch.mode === 'pve' && !isGuest)) && (
                  <button
                    className={RETRO_BTN}
                    onClick={() => {
                      retroAudio.playUiBeep(440, 0.05);
                      setLastResult(null);
                      setShowResultsModal(false);
                      setActiveMatch(null);
                      navigate(isGuest ? '/login' : '/gamelobby');
                    }}
                    style={{
                      width: '100%',
                      padding: isGameEnded ? '14px 18px' : compactFit ? '8px 14px' : '12px 14px',
                      fontSize: isGameEnded ? '0.88rem' : '0.78rem',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 'bold',
                      letterSpacing: '1px',
                      lineHeight: '1.4',
                      background: isGameEnded
                        ? 'linear-gradient(135deg, rgb(var(--accent-cyan-rgb) / 0.25), rgb(var(--accent-purple-rgb) / 0.25))'
                        : 'rgb(var(--accent-cyan-rgb) / 0.12)',
                      border: '1.5px solid var(--accent-cyan)',
                      color: 'var(--text-main)',
                      boxShadow: isGameEnded
                        ? '0 0 16px rgb(var(--accent-cyan-rgb) / 0.4)'
                        : 'none',
                      cursor: 'pointer',
                      textAlign: 'center',
                      justifyContent: 'center',
                      boxSizing: 'border-box',
                      transition: 'all 0.2s ease',
                    }}
                    title={t('game.returnToLobbyTooltip')}
                  >
                    &lt; {isGuest ? t('guest.backToLogin') : t('game.returnToLobbyBtn')}
                  </button>
                )}

                {/* ABORT MISSION / END GAME BUTTON */}
                {!isGameEnded && (
                  <CyberButton
                    label={
                      // A hotseat room calls off a match, exactly as a live PvP does: it writes no row and has no second
                      // player to inform, but what is being ended is a match, so the control wears the same word. Only a
                      // PvE simulation has no match to abort.
                      activeMatch.mode === 'pve'
                        ? t('gameExtra.abortSimulationBtn')
                        : t('game.abortMatchBtn')
                    }
                    shortcut="ESC"
                    variant="danger"
                    onClick={() => setIsAbortModalOpen(true)}
                    style={{
                      width: '100%',
                      justifyContent: 'center',
                      ...(compactFit ? { paddingTop: 8, paddingBottom: 8 } : {}),
                    }}
                  />
                )}

                {/* Skip: the deliberate way out of a turn a wall attack is holding (it keeps
                    the token and passes). It sits under the abort control and is always on
                    screen once a clash room is live, greyed out while nothing is holding
                    the turn, so the control is discoverable before it is needed. The
                    waiting room is excluded: there is no turn there to skip, and the
                    control would only ever be greyed. The wrapper carries the tooltip
                    because a disabled button fires no pointer events of its own. */}
                {view.clashMode === true && !isGameEnded && view.status !== 'waiting' && (
                  <span
                    style={{ display: 'block', width: '100%' }}
                    title={
                      canSkipWallBreak
                        ? t('game.skipWallBreakTitle')
                        : t('game.skipWallBreakDisabledTitle')
                    }
                  >
                    <CyberButton
                      label={t('game.skipWallBreakBtn')}
                      variant="yellow"
                      disabled={!canSkipWallBreak}
                      onClick={skipWallBreak}
                      style={{
                        width: '100%',
                        justifyContent: 'center',
                        ...(compactFit ? { paddingTop: 8, paddingBottom: 8 } : {}),
                      }}
                    />
                  </span>
                )}
              </div>
            </div>

    </>
  );
}
