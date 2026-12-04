import type { RefObject } from 'react';
import type { TFunction } from 'i18next';
import { Die } from '../../components/Die';
import { RoomRuleToggle } from '../../components/RoomRuleToggle';
import type { GameViewState } from '../../game/reducer';
import type { LogEntry, PlayerColor } from '../../game/types';
import type { RollPlan } from '../../__shared__/roll.types';
import type { RoomRules } from '../../socket';
import type { ActiveMatch } from '../../store';
import {
  GAME_WINDOW_HEADER_EXTRA,
  INLINE_CHIP,
  RETRO_BTN,
  RETRO_WINDOW,
  WINDOW_BODY,
  WINDOW_HEADER,
} from '../../styles/tw';
import { localizedBotName, localizedColor } from '../../utils/botName';
import { retroAudio } from '../../utils/audio';
import { SEAT_HUES } from './gamePageHelpers';
import { DIE_STAGE, RECON_LOG_MIN_HEIGHT } from './gameLayoutConstants';

type TacticalSidebarProps = {
  t: TFunction;
  view: GameViewState;
  activeMatch: NonNullable<ActiveMatch>;
  isMyTurn: boolean;
  effectiveTurn: PlayerColor;
  markReady: () => void;
  emitRule: (patch: Partial<RoomRules>) => void;
  emitKeyShift: (next: 0 | 1 | 2) => void;
  clashShiftCount: 1 | 2;
  setClashShiftCount: (count: 1 | 2) => void;
  isOwnRoll: boolean;
  canRoll: boolean;
  tapDie: () => void;
  rollFace: number | null;
  isRolling: boolean;
  rollStart: number | null;
  rollPlan: RollPlan | null;
  dieTapAt: number | null;
  dieTapFlops: number | null;
  beginRoll: () => void;
  canOfferWallBreak: boolean;
  breakerArmed: boolean;
  toggleWallBreakArm: () => void;
  moveLogContainerRef: RefObject<HTMLDivElement | null>;
  moveLogs: LogEntry[];
  renderLog: (entry: LogEntry) => string;
};

export function TacticalSidebar({
  t, view, activeMatch, isMyTurn, effectiveTurn, markReady, emitRule, emitKeyShift,
  clashShiftCount, setClashShiftCount, isOwnRoll, canRoll, tapDie, rollFace, isRolling,
  rollStart, rollPlan, dieTapAt, dieTapFlops, beginRoll, canOfferWallBreak, breakerArmed,
  toggleWallBreakArm, moveLogContainerRef, moveLogs, renderLog,
}: TacticalSidebarProps) {
  return (
    <>
            {/* COLUMN 3: TACTICAL LOGS */}
            <div
              className="order-3 xl:order-none"
              style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
            >
              {view.status === 'waiting' ? (
                // WAITING ROOM SETUP WINDOW
                <section className={RETRO_WINDOW} id="waitingSetupWindow">
                  <div className={`${WINDOW_HEADER} ${GAME_WINDOW_HEADER_EXTRA}`}>
                    <span>{t('game.waitingBayTitle')}</span>
                  </div>

                  <div
                    className={WINDOW_BODY}
                    style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
                  >
                    {(() => {
                      const activeCount = view.players.filter((p) => p.status === 'active').length;
                      const alreadyReady = view.readyPlayers.includes(view.myColor);
                      const soloRoom = activeCount < 2;
                      const disabled = alreadyReady || soloRoom;
                      return (
                        <button
                          className={RETRO_BTN}
                          onClick={markReady}
                          disabled={disabled}
                          style={{
                            width: '100%',
                            padding: '12px 0',
                            fontSize: '0.8rem',
                            background: alreadyReady
                              ? 'rgb(var(--state-on-rgb) / 0.2)'
                              : 'var(--btn-bg)',
                            borderColor: alreadyReady ? 'var(--state-on)' : 'var(--accent-pink)',
                            color: alreadyReady ? 'var(--state-on)' : 'var(--text-main)',
                            opacity: disabled ? 0.6 : 1,
                            cursor: disabled ? 'default' : 'pointer',
                          }}
                        >
                          {alreadyReady
                            ? `[${t('game.readyBadge').toUpperCase()}] (${t('game.waitingForHost')})`
                            : soloRoom
                              ? t('game.readyNeedsOpponent')
                              : t('game.startMatchBtn')}
                        </button>
                      );
                    })()}

                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--accent-cyan)',
                        textAlign: 'center',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {t('game.readyPilots', {
                        current: view.readyPlayers.length,
                        total: view.players.filter((p) => p.status === 'active').length,
                      })}
                    </div>

                    {activeMatch.mode === 'pvp' && (
                      <div
                        style={{
                          borderTop: '1px solid rgb(var(--accent-cyan-rgb) / 0.25)',
                          paddingTop: 12,
                        }}
                      >
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--accent-cyan)',
                            marginBottom: 8,
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {t('game.rulesControl')}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <RoomRuleToggle
                            icon="⚔️"
                            label={t('game.clashMode')}
                            desc={t('game.clashModeDesc')}
                            checked={view.clashMode}
                            accent="var(--accent-pink)"
                            onToggle={(next) => emitRule({ clashEnabled: next })}
                          />
                          {/* The key-shift mutator sits directly under the clash
                              toggle it depends on, so the panel reads clash → mid-clash
                              key shift → free exit → no safe zones → game animations:
                              a checkbox and its 1 / 2 count. Both are disabled unless
                              clash mode is on, because the engine forces the count to 0
                              there. The count lives in local state so re-enabling
                              restores it instead of resetting to 1. A native <select> is
                              the first in the app, so it carries its own dark styling. */}
                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              fontSize: '0.78rem',
                              fontFamily: 'var(--font-mono)',
                              color: 'var(--text-main)',
                              cursor: view.clashMode ? 'pointer' : 'not-allowed',
                              opacity: view.clashMode ? 1 : 0.55,
                              border: '1px solid var(--border-color)',
                              borderRadius: 4,
                              padding: '7px 10px',
                              background: 'rgb(var(--shade-rgb) / 0.4)',
                            }}
                          >
                            <span
                              style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}
                            >
                              <span>🔀 {t('game.clashKeyShift')}</span>
                              <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                                {t('game.clashKeyShiftDesc')}
                              </span>
                            </span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <select
                                aria-label={t('game.clashKeyShiftCount')}
                                value={clashShiftCount}
                                disabled={!view.clashMode}
                                onChange={(e) => {
                                  const next = e.target.value === '2' ? 2 : 1;
                                  setClashShiftCount(next);
                                  retroAudio.playUiBeep(520, 0.05);
                                  // A count only means something with the mutator on.
                                  emitKeyShift(view.clashKeyShift > 0 ? next : 0);
                                }}
                                className={INLINE_CHIP}
                              >
                                <option value={1}>1</option>
                                <option value={2}>2</option>
                              </select>
                              <input
                                type="checkbox"
                                checked={view.clashKeyShift > 0}
                                disabled={!view.clashMode}
                                onChange={(e) => {
                                  retroAudio.playUiBeep(e.target.checked ? 520 : 320, 0.05);
                                  emitKeyShift(e.target.checked ? clashShiftCount : 0);
                                }}
                                style={{
                                  accentColor: 'var(--accent-pink)',
                                  width: 15,
                                  height: 15,
                                  cursor: view.clashMode ? 'pointer' : 'not-allowed',
                                }}
                              />
                            </span>
                          </label>
                          <RoomRuleToggle
                            icon="🚪"
                            label={t('game.freeExit')}
                            desc={t('game.freeExitDesc')}
                            checked={view.freeExit}
                            accent="var(--accent-yellow)"
                            onToggle={(next) => emitRule({ freeExit: next })}
                          />
                          <RoomRuleToggle
                            icon="💀"
                            label={t('game.noSafeZones')}
                            desc={t('game.noSafeZonesDesc')}
                            checked={view.noSafeZones}
                            accent="var(--accent-cyan)"
                            onToggle={(next) => emitRule({ noSafeZones: next })}
                          />
                          {/* The one purely cosmetic rule: capture FX only changes
                              what you see when a piece is taken, never the game, so
                              it sits after every gameplay rule instead of inside
                              their ramp. */}
                          <RoomRuleToggle
                            icon="💥"
                            label={t('game.captureFx')}
                            desc={t('game.captureFxDesc')}
                            checked={view.captureFx}
                            accent="var(--state-on)"
                            onToggle={(next) => emitRule({ captureFx: next })}
                          />
                        </div>
                        <div
                          style={{
                            fontSize: '0.65rem',
                            color: 'var(--text-muted)',
                            marginTop: 6,
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {t('game.hostOnlyRules')}
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              ) : (
                // IN-GAME DICE CONTROLS WINDOW
                <section className={RETRO_WINDOW} id="diceControlWindow">
                  <div className={`${WINDOW_HEADER} ${GAME_WINDOW_HEADER_EXTRA}`}>
                    <span>{t('game.diceSystemTitle')}</span>
                  </div>

                  <div
                    className={WINDOW_BODY}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 12,
                      padding: '16px 14px',
                    }}
                  >
                    {/* Active Turn Pilot Banner */}
                    {(() => {
                      const activeTurnPlayer = view.players.find((p) => p.color === effectiveTurn);
                      const isBot = activeTurnPlayer?.isBot ?? false;
                      const activeName =
                        localizedBotName(t, activeTurnPlayer?.displayName) ||
                        localizedBotName(t, activeTurnPlayer?.username) ||
                        (isBot
                          ? `${t('common.bot')} (${localizedColor(t, effectiveTurn)})`
                          : localizedColor(t, effectiveTurn));
                      const turnColorHex = SEAT_HUES[effectiveTurn] || '#00f0ff';

                      return (
                        <div
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            background: isMyTurn
                              ? 'rgb(var(--accent-pink-rgb) / 0.25)'
                              : `${turnColorHex}18`,
                            border: isMyTurn
                              ? '1.5px solid var(--accent-pink)'
                              : `1.5px solid ${turnColorHex}`,
                            boxShadow: isMyTurn
                              ? '0 0 16px rgb(var(--accent-pink-rgb) / 0.6)'
                              : `0 0 8px ${turnColorHex}44`,
                            animation: isMyTurn ? 'pulse-turn-banner 1.6s infinite' : 'none',
                            borderRadius: 4,
                            textAlign: 'center',
                            fontSize: '0.78rem',
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 'bold',
                            color: 'var(--text-main)',
                            letterSpacing: '0.5px',
                          }}
                        >
                          {isMyTurn
                            ? `▶ ${t('game.yourTurn').toUpperCase()} ◀`
                            : `▶ ${t('game.botTurn', { name: activeName }).toUpperCase()} ◀`}
                        </div>
                      );
                    })()}

                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.72rem',
                        color: isMyTurn ? 'var(--accent-yellow)' : 'var(--text-muted)',
                      }}
                    >
                      {isOwnRoll
                        ? t('game.statusRolling')
                        : canRoll
                          ? t('game.statusRollNow')
                          : view.turnPhase === 'WAITING_FOR_MOVE'
                            ? t('game.statusSelectPiece')
                            : t('game.statusRivalTurn', {
                                name: localizedColor(t, effectiveTurn).toUpperCase(),
                              })}
                    </div>

                    {/* The die IS the tap target. A tap while it is at rest rolls, a tap
                        on a spinning roll this device started catches it and branches the
                        rest of the acts, and it stays ENABLED while spinning on purpose:
                        a disabled button cannot report the tap. The plate is the stage's,
                        not the die's, so the tumble turns inside it instead of over the
                        status line and the button — it is the plate that grows, never the
                        cube, so the die still reads at its own size. */}
                    <div
                      style={{
                        height: DIE_STAGE,
                        width: '100%',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <button
                        type="button"
                        onClick={tapDie}
                        aria-label={isOwnRoll ? t('game.rolling') : t('game.rollDiceBtn')}
                        style={{
                          display: 'grid',
                          placeItems: 'center',
                          padding: 0,
                          border: 'none',
                          background: 'transparent',
                          font: 'inherit',
                          cursor: isRolling || canRoll ? 'pointer' : 'default',
                        }}
                      >
                        <Die
                          value={rollFace ?? view.diceValue ?? 0}
                          rolling={isRolling}
                          startAt={rollStart}
                          plan={rollPlan}
                          tappedAt={dieTapAt}
                          tappedFlops={dieTapFlops}
                        />
                      </button>
                    </div>

                    <button
                      className={RETRO_BTN}
                      onClick={beginRoll}
                      disabled={!canRoll || isOwnRoll}
                      style={{
                        width: '100%',
                        padding: '14px 20px',
                        fontSize: '0.96rem',
                        fontFamily: 'var(--font-heading)',
                        letterSpacing: '1.5px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        background:
                          canRoll && !isOwnRoll ? 'var(--btn-bg)' : 'rgb(var(--bg-card-rgb) / 0.5)',
                        borderColor:
                          canRoll && !isOwnRoll
                            ? 'var(--accent-pink)'
                            : 'rgb(var(--ink-rgb) / 0.2)',
                        boxShadow: canRoll && !isOwnRoll ? '0 0 20px var(--accent-pink)' : 'none',
                        animation: canRoll && !isOwnRoll ? 'pulse-glow 1.5s infinite' : 'none',
                        cursor: canRoll && !isOwnRoll ? 'pointer' : 'default',
                        opacity: canRoll && !isOwnRoll ? 1 : 0.5,
                        boxSizing: 'border-box',
                      }}
                    >
                      {isOwnRoll ? t('game.rolling').toUpperCase() : t('game.rollDiceBtn')}
                    </button>

                    {/* Wall Breaker: the token is spent on the FIRST tap that
                        commits it, so the control has two steps. Arm it here, then
                        tap the prison exit on the board; Skip declines and keeps
                        the token. Both render only while the roll actually offers
                        such a break, which is what makes them mean something. */}
                    {canOfferWallBreak && (
                      <button
                        className={RETRO_BTN}
                        onClick={toggleWallBreakArm}
                        title={
                          breakerArmed
                            ? t('game.wallBreakerActionArmedTitle')
                            : t('game.wallBreakerActionTitle')
                        }
                        style={{
                          width: '100%',
                          padding: '10px 16px',
                          fontSize: '0.78rem',
                          fontFamily: 'var(--font-heading)',
                          letterSpacing: '1px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          textAlign: 'center',
                          background: breakerArmed
                            ? 'rgb(var(--accent-yellow-rgb) / 0.22)'
                            : 'var(--btn-bg)',
                          borderColor: breakerArmed ? 'var(--accent-yellow)' : 'var(--accent-cyan)',
                          color: breakerArmed ? 'var(--accent-yellow)' : 'var(--text-main)',
                          boxShadow: breakerArmed ? '0 0 18px var(--accent-yellow)' : 'none',
                          animation: breakerArmed ? 'pulse-glow 1.5s infinite' : 'none',
                          cursor: 'pointer',
                          boxSizing: 'border-box',
                        }}
                      >
                        {breakerArmed
                          ? `🔓 ${t('game.wallBreakerArmedBtn')}`
                          : `🔓 ${t('game.wallBreakerBtn')}`}
                      </button>
                    )}

                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.68rem',
                        color: 'var(--accent-cyan)',
                        textAlign: 'center',
                      }}
                    >
                      [ {t('game.spaceToRoll')} ]
                    </div>
                  </div>
                </section>
              )}

              {/* MISSION TELEMETRY LOG WINDOW: a live match only. The engine writes its
                  first line on the opening roll, so in the waiting room this box could
                  only ever read NO TELEMETRY LOGGED while taking 180px from a column
                  whose whole content there is the room's own window. */}
              {view.status !== 'waiting' && (
                <section
                  className={RETRO_WINDOW}
                  id="moveLogWindow"
                  style={{
                    flex: '1 1 0',
                    minHeight: RECON_LOG_MIN_HEIGHT,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    className={`${WINDOW_HEADER} ${GAME_WINDOW_HEADER_EXTRA}`}
                    style={{ flex: 'none' }}
                  >
                    <span>{t('game.reconLogsTitle')}</span>
                  </div>

                  <div
                    ref={moveLogContainerRef}
                    className={WINDOW_BODY}
                    style={{
                      flex: 1,
                      minHeight: 0,
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      padding: '10px 12px',
                      background: 'rgba(5, 2, 15, 0.75)',
                      boxSizing: 'border-box',
                    }}
                  >
                    {moveLogs.length === 0 ? (
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--text-muted)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {t('game.noReconLogged')}
                      </div>
                    ) : (
                      moveLogs.map((ml, i) => {
                        const dotColor =
                          ml.color === 'red'
                            ? '#ff007f'
                            : ml.color === 'green'
                              ? '#00ff88'
                              : ml.color === 'yellow'
                                ? '#ffe600'
                                : '#00f0ff';
                        return (
                          <div
                            // Entries carry no id: the newest line is always at index 0, so
                            // the pair (engine stamp, index) is stable enough to key on.
                            key={`${ml.at}-${i}`}
                            style={{
                              display: 'flex',
                              gap: 8,
                              fontSize: '0.72rem',
                              color: 'var(--text-main)',
                              fontFamily: 'var(--font-mono)',
                              lineHeight: 1.3,
                            }}
                          >
                            <span style={{ color: dotColor, fontWeight: 'bold' }}>●</span>
                            <span>{renderLog(ml)}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              )}
            </div>
    </>
  );
}
