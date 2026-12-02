import { WALL_BREAKER_TOKEN_CAP } from '../../__shared__/clash.constants';

import type { TFunction } from 'i18next';
import { DiceFace } from '../../components/Die';
import { UserAvatar } from '../../components/UserAvatar';
import type { GameViewState } from '../../game/reducer';
import type { PlayerColor, PlayerMeta } from '../../game/types';
import type { ActiveMatch, AuthUser } from '../../store';
import {
  GAME_WINDOW_HEADER_EXTRA,
  RETRO_BADGE,
  RETRO_WINDOW,
  WINDOW_BODY,
  WINDOW_HEADER,
} from '../../styles/tw';
import { localizedBotName } from '../../utils/botName';
import { SEAT_HUES } from './gamePageHelpers';
// Compact die for the "Last Rolled" box in the player rows: the cube's own face at 38 px.
function MiniDie({ value }: { value: number }) {
  return <DiceFace value={value} size={38} />;
}

import {
  WALL_BREAKER_GLYPH,
  WALL_BREAKER_PANEL_GAP,
  WALL_BREAKER_PANEL_W,
} from './gameLayoutConstants';

type PilotRosterProps = {
  t: TFunction;
  view: GameViewState;
  activeMatch: NonNullable<ActiveMatch>;
  effectiveTurn: PlayerColor;
  visibleSeats: PlayerColor[];
  showWallBreakerColumn: boolean;
  rosterOverhang: number;
  localNames: Partial<Record<PlayerColor, string>>;
  user: AuthUser | null;
  isMySeat: (
    p: { userId?: string; username: string },
    me?: { id?: string; username?: string } | null,
  ) => boolean;
  seatAvatarName: (p: PlayerMeta) => string;
  toggleWallBreakArm: () => void;
};

export function PilotRoster({
  t,
  view,
  activeMatch,
  effectiveTurn,
  visibleSeats,
  showWallBreakerColumn,
  rosterOverhang,
  localNames,
  user,
  isMySeat,
  seatAvatarName,
  toggleWallBreakArm,
}: PilotRosterProps) {
  return (
    <>
              {/* Pilot Roster Window */}
              <section
                className={RETRO_WINDOW}
                id="playersWindow"
                style={{
                  // The token panel and display names need more room, so the box overhangs
                  // its grid track instead of shrinking the cards. The controls box follows
                  // the same width; rosterOverhang keeps cards equal with or without clash.
                  width: `calc(100% + ${rosterOverhang}px)`,
                  position: 'relative',
                  zIndex: 2,
                }}
              >
                <div className={`${WINDOW_HEADER} ${GAME_WINDOW_HEADER_EXTRA}`}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>{t('game.pilotRosterTitle')}</span>
                  </div>
                </div>

                <div
                  className={WINDOW_BODY}
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  {/* Header row: the roster labels on the left, and (clash mode only) the
                      wall break tokens label on the right, aligned with the toggle panel
                      below so the divider runs straight down through both rows. */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: showWallBreakerColumn
                        ? `minmax(0, 1fr) ${WALL_BREAKER_PANEL_W}px`
                        : 'minmax(0, 1fr)',
                      columnGap: WALL_BREAKER_PANEL_GAP,
                      alignItems: 'stretch',
                      ...(showWallBreakerColumn
                        ? {
                            borderBottom: '1px solid rgb(var(--ink-rgb) / 0.12)',
                            paddingBottom: 6,
                          }
                        : {}),
                    }}
                  >
                    <div
                      style={{
                        minWidth: 0,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.7rem',
                          color: 'var(--accent-cyan)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {t('game.seatPilotHeader')}
                      </span>
                      <span
                        style={{
                          fontSize: '0.65rem',
                          color: 'var(--text-muted)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {t('game.lastRolled').toUpperCase()}
                      </span>
                    </div>
                    {showWallBreakerColumn && (
                      <div
                        title={t('game.wallBreakerColumnTitle')}
                        style={{
                          boxSizing: 'border-box',
                          paddingLeft: 10,
                          borderLeft: '1px solid rgb(var(--ink-rgb) / 0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.58rem',
                          lineHeight: 1.3,
                          letterSpacing: '0.06em',
                          color: 'var(--accent-yellow)',
                        }}
                      >
                        {t('game.wallBreakerColumnHeader')}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: showWallBreakerColumn
                        ? `minmax(0, 1fr) ${WALL_BREAKER_PANEL_W}px`
                        : 'minmax(0, 1fr)',
                      gridTemplateRows: `repeat(${Math.max(1, visibleSeats.length)}, auto)`,
                      columnGap: WALL_BREAKER_PANEL_GAP,
                      rowGap: 10,
                      alignItems: 'stretch',
                    }}
                  >
                    {visibleSeats.map((ck) => {
                      const playerMeta = view.players.find((p) => p.color === ck);
                      const occupied = Boolean(
                        playerMeta &&
                        (view.status !== 'waiting' ||
                          (playerMeta.status === 'active' && playerMeta.username)),
                      );
                      const isActive = effectiveTurn === ck;

                      // Color neon accent map
                      const colorAccent =
                        ck === 'red'
                          ? '#ff007f'
                          : ck === 'green'
                            ? '#00ff88'
                            : ck === 'yellow'
                              ? '#ffe600'
                              : '#00f0ff';

                      if (view.status === 'waiting') {
                        // `ck === view.myColor` lags the server's seat assignment for a PvP joiner,
                        // so fall back to the account id, which recognises the seat on first paint.
                        const isYou =
                          ck === view.myColor || (occupied && !!playerMeta && isMySeat(playerMeta));
                        const isReady = view.readyPlayers.includes(ck);

                        return (
                          <div
                            key={ck}
                            title={
                              isYou
                                ? t('game.yourSeat', 'Your seat')
                                : occupied
                                  ? t('game.occupied', 'Occupied seat')
                                  : t('game.emptySeat', 'Empty seat')
                            }
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              padding: '10px 12px',
                              borderRadius: 4,
                              cursor: 'default',
                              gridColumn: 1,
                              minWidth: 0,
                              border: isYou
                                ? `1.5px solid ${colorAccent}`
                                : occupied
                                  ? `1px solid ${colorAccent}66`
                                  : '1px dashed rgb(var(--ink-rgb) / 0.15)',
                              background: isYou
                                ? `${colorAccent}26`
                                : occupied
                                  ? 'rgb(var(--bg-card-rgb) / 0.65)'
                                  : 'rgb(var(--bg-panel-rgb) / 0.35)',
                              boxShadow: isYou ? `0 0 12px ${colorAccent}55` : 'none',
                              opacity: occupied || isYou ? 1 : 0.5,
                              transition: 'all 0.2s ease',
                            }}
                          >
                            {occupied && playerMeta?.username ? (
                              <UserAvatar
                                username={seatAvatarName(playerMeta)}
                                // The engine reports the seat's immutable id and whether it has a photo, so
                                // the client never asks for an image that is not there; `isBot` gates bot seats.
                                userId={playerMeta.userId}
                                isBot={playerMeta.isBot}
                                hasAvatarPhoto={playerMeta.hasAvatarPhoto ?? false}
                                avatarStyle={playerMeta.avatarStyle}
                                size={34}
                                fallbackStyle={{
                                  width: 34,
                                  height: 34,
                                  flex: 'none',
                                  borderRadius: 4,
                                  display: 'grid',
                                  placeItems: 'center',
                                  fontWeight: 'bold',
                                  fontSize: '0.75rem',
                                  color: 'rgb(var(--bg-primary-rgb))',
                                  background: colorAccent,
                                  border: `1px solid ${colorAccent}`,
                                }}
                                style={{ borderRadius: 4, border: `1px solid ${colorAccent}` }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: 34,
                                  height: 34,
                                  flex: 'none',
                                  borderRadius: 4,
                                  display: 'grid',
                                  placeItems: 'center',
                                  fontWeight: 'bold',
                                  fontSize: '0.7rem',
                                  color: colorAccent,
                                  background: 'transparent',
                                  border: `1.5px dashed ${colorAccent}88`,
                                }}
                              >
                                {ck.slice(0, 1).toUpperCase()}
                              </div>
                            )}

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontWeight: 'bold',
                                  fontSize: '0.82rem',
                                  color: 'var(--text-main)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                }}
                              >
                                <span
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {occupied && playerMeta?.username
                                    ? localizedBotName(t, playerMeta.displayName) ||
                                      localizedBotName(t, playerMeta.username)
                                    : t('game.emptySeat')}
                                </span>
                              </div>
                              <div
                                style={{
                                  fontSize: '0.68rem',
                                  color: isYou ? colorAccent : 'var(--text-muted)',
                                  fontFamily: 'var(--font-mono)',
                                }}
                              >
                                {isYou
                                  ? `// [${t('game.yourSeat', 'YOUR SEAT')}]`
                                  : occupied
                                    ? `// [${t('game.occupied', 'OCCUPIED')}]`
                                    : `// [${t('game.emptySeat', 'EMPTY SEAT')}]`}
                              </div>
                            </div>

                            {occupied ? (
                              <span
                                className={RETRO_BADGE}
                                style={{
                                  padding: '2px 6px',
                                  fontSize: '0.62rem',
                                  border: isReady
                                    ? '1px solid var(--state-on)'
                                    : '1px solid var(--state-off)',
                                  color: isReady ? 'var(--state-on)' : 'var(--state-off)',
                                }}
                              >
                                {isReady ? 'READY OK' : 'WAITING'}
                              </span>
                            ) : null}
                          </div>
                        );
                      }

                      // Active game pilot card: only render participating pilots
                      if (!playerMeta || playerMeta.status === 'inactive') return null;
                      const isDisconnected = playerMeta.status === 'disconnected';
                      // An exited seat is shown as gone: it has no pieces left, but
                      // the row stays because the results card needs it.
                      const isOut = playerMeta.status === 'exited';
                      // An exited seat can never hold the turn, so never advertise it
                      // as the pilot in control.
                      const isActiveSeat = isActive && !isOut;
                      const isHotseat = activeMatch.mode === 'hotseat';
                      // Hotseat's local seats have no account, so the engine leaves
                      // their userId undefined. Only the host's seat (the colour this
                      // device joined with) can show a photo.
                      const isHostSeat = isHotseat && ck === activeMatch.color;
                      const isYou = isHotseat
                        ? ck === view.myColor
                        : !playerMeta.isBot && isMySeat(playerMeta);
                      const name =
                        (localNames[ck] ?? localizedBotName(t, playerMeta.displayName)) ||
                        localizedBotName(t, playerMeta.username) ||
                        (playerMeta.isBot
                          ? t('common.bot')
                          : isYou
                            ? t('common.you')
                            : isHotseat
                              ? t('game.localPlayer')
                              : 'Pilot');
                      // The engine stamps the face on the seat that actually rolled, so a
                      // rejoined client shows it instead of guessing from the turn.
                      const lastRoll = playerMeta.lastRoll;

                      return (
                        <div
                          key={ck}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '10px 12px',
                            borderRadius: 4,
                            border: isActiveSeat
                              ? `1.5px solid ${colorAccent}`
                              : occupied
                                ? `1.5px solid ${colorAccent}44`
                                : '1.5px dashed rgb(var(--ink-rgb) / 0.12)',
                            background: isActiveSeat
                              ? `rgba(35, 12, 70, 0.95)`
                              : 'rgb(var(--bg-card-rgb) / 0.65)',
                            boxShadow: isActiveSeat
                              ? `0 0 20px ${colorAccent}aa, inset 0 0 12px ${colorAccent}44`
                              : 'none',
                            // Three levels of presence: in the match (full), temporarily
                            // away (dimmed), or out of the match for good (faded out and
                            // desaturated, so it reads as removed rather than present).
                            opacity: isOut ? 0.3 : isDisconnected ? 0.55 : 1,
                            filter: isOut ? 'grayscale(1)' : 'none',
                            position: 'relative',
                            gridColumn: 1,
                            minWidth: 0,
                            transition:
                              'background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease',
                            boxSizing: 'border-box',
                          }}
                        >
                          {/* Active Turn Top-Right Badge */}
                          {isActiveSeat && (
                            <span
                              style={{
                                position: 'absolute',
                                top: -7,
                                right: 8,
                                background: colorAccent,
                                color: 'rgb(var(--bg-primary-rgb))',
                                fontSize: '0.55rem',
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 900,
                                padding: '1px 6px',
                                borderRadius: 3,
                                letterSpacing: '0.5px',
                                boxShadow: `0 0 10px ${colorAccent}`,
                              }}
                            >
                              ▶ {t('game.inControl')} ◀
                            </span>
                          )}

                          {/* Every seat renders an avatar. A bot has no account, so it takes
                            the generated avatar seeded from the lobby's assistant name, and
                            only the host's seat can show an uploaded photo. */}
                          <UserAvatar
                            // The host's seat uses the account identity, so the navbar
                            // and this card share one DiceBear seed. Other local seats
                            // seed from the name typed in the lobby.
                            username={
                              isHostSeat
                                ? (user?.username ?? playerMeta.username)
                                : seatAvatarName(playerMeta)
                            }
                            userId={isHostSeat ? user?.id : playerMeta.userId}
                            isBot={playerMeta.isBot}
                            hasAvatarPhoto={
                              isHostSeat
                                ? (user?.hasAvatarPhoto ?? false)
                                : (playerMeta.hasAvatarPhoto ?? false)
                            }
                            avatarStyle={
                              isHostSeat ? (user?.avatarStyle ?? null) : playerMeta.avatarStyle
                            }
                            size={36}
                            fallbackStyle={{
                              width: 36,
                              height: 36,
                              flex: 'none',
                              borderRadius: 4,
                              display: 'grid',
                              placeItems: 'center',
                              fontWeight: 'bold',
                              fontSize: '0.8rem',
                              color: 'rgb(var(--bg-primary-rgb))',
                              background: colorAccent,
                            }}
                            style={{ borderRadius: 4, border: `1.5px solid ${colorAccent}` }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 'bold',
                                fontSize: '0.84rem',
                                color: 'var(--text-main)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                              }}
                            >
                              {isActiveSeat && (
                                <span
                                  style={{
                                    color: colorAccent,
                                    fontWeight: 'bold',
                                    fontSize: '0.75rem',
                                  }}
                                >
                                  ▶
                                </span>
                              )}
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  // The badge below is `flex: none`, so the callsign must be able
                                  // to shrink for its ellipsis to apply.
                                  flex: '1 1 auto',
                                  minWidth: 0,
                                  color: isOut ? 'var(--text-muted)' : undefined,
                                  textDecoration: isOut ? 'line-through' : 'none',
                                }}
                              >
                                {name}
                              </span>
                              {/* Seat presence: away for now, or out of the match for good. */}
                              {(isOut || isDisconnected) && (
                                <span
                                  className={RETRO_BADGE}
                                  style={{
                                    flex: 'none',
                                    padding: '1px 5px',
                                    fontSize: '0.55rem',
                                    border: `1px solid ${isOut ? 'var(--state-off)' : '#ffb300'}`,
                                    color: isOut ? 'var(--state-off)' : '#ffb300',
                                  }}
                                >
                                  {isOut
                                    ? playerMeta.departedReason === 'leave'
                                      ? t('game.pilotAborted')
                                      : t('game.pilotLeft')
                                    : t('game.reconnecting')}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Fixed slot for MiniDie to prevent callsign layout jitter */}
                          <div
                            style={{
                              width: 36,
                              height: 28,
                              flex: 'none',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'flex-end',
                            }}
                          >
                            {typeof lastRoll === 'number' && lastRoll > 0 && (
                              <MiniDie value={lastRoll} />
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Wall Breaker column: clash mode is the OPPORTUNITY to break
                        a wall, and this column is where the player takes it. One
                        numbered button per pilot (the token count), aligned to that
                        pilot's card; only the seat this device owns and only while it
                        holds the turn can be armed, and the engine owns the flag. The
                        waiting room has no turn to arm on, so the column starts with
                        the match (showWallBreakerColumn). */}
                    {showWallBreakerColumn && (
                      <div
                        style={{
                          gridColumn: 2,
                          gridRow: `1 / span ${Math.max(1, visibleSeats.length)}`,
                          display: 'grid',
                          gridTemplateRows: 'subgrid',
                          boxSizing: 'border-box',
                          // A panel of its own: the left divider and the padding are what
                          // make the toggle section read as separate from the roster, and
                          // stretching it keeps that divider running the cards' full height.
                          paddingLeft: 10,
                          borderLeft: '1px solid rgb(var(--ink-rgb) / 0.12)',
                          alignSelf: 'stretch',
                        }}
                      >
                        {/* One button per visible seat, in the same order as the cards. The
                            panel's subgrid rows are the card rows, so a wrapped name cannot
                            drift a later button out of line. */}
                        {visibleSeats.map((ck) => {
                          const seat = view.players.find((p) => p.color === ck);
                          if (!seat) return null;
                          const tokens = seat.wallBreakerTokens ?? 0;
                          const armed = seat.wallBreakerArmed === true;
                          const canArm =
                            ck === view.myColor &&
                            ck === view.currentTurn &&
                            tokens > 0 &&
                            seat.status === 'active';
                          return (
                            <button
                              key={ck}
                              type="button"
                              disabled={!canArm}
                              aria-pressed={armed}
                              onClick={toggleWallBreakArm}
                              title={
                                canArm
                                  ? armed
                                    ? t('game.wallBreakerArmedTitle')
                                    : t('game.wallBreakerArmTitle')
                                  : t('game.wallBreakerCannotArmTitle')
                              }
                              style={{
                                width: '100%',
                                height: '100%',
                                minHeight: 44,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 4,
                                padding: '4px 2px',
                                borderRadius: 4,
                                border: `1.5px solid ${
                                  armed
                                    ? 'var(--accent-yellow)'
                                    : canArm
                                      ? SEAT_HUES[ck]
                                      : 'rgb(var(--ink-rgb) / 0.14)'
                                }`,
                                background: armed
                                  ? 'rgb(var(--accent-yellow-rgb) / 0.2)'
                                  : 'rgb(var(--bg-card-rgb) / 0.65)',
                                color: armed ? 'var(--accent-yellow)' : 'var(--text-main)',
                                boxShadow: armed ? '0 0 14px var(--accent-yellow)' : 'none',
                                fontFamily: 'var(--font-mono)',
                                cursor: canArm ? 'pointer' : 'not-allowed',
                                opacity: canArm || armed ? 1 : 0.45,
                                touchAction: 'manipulation',
                                boxSizing: 'border-box',
                              }}
                            >
                              <span
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: '0.5rem',
                                  letterSpacing: '0.08em',
                                  whiteSpace: 'nowrap',
                                  color: armed ? 'var(--accent-yellow)' : 'var(--text-muted)',
                                }}
                              >
                                {armed
                                  ? t('game.wallBreakerArmedCaption')
                                  : t('game.wallBreakerToggleHint')}
                              </span>
                              <span
                                style={{
                                  display: 'flex',
                                  gap: 3,
                                  fontSize: '0.85rem',
                                  lineHeight: 1,
                                }}
                              >
                                {Array.from({ length: WALL_BREAKER_TOKEN_CAP }, (_, slot) => (
                                  <span key={slot} style={{ opacity: slot < tokens ? 1 : 0.22 }}>
                                    {WALL_BREAKER_GLYPH}
                                  </span>
                                ))}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </section>
    </>
  );
}
