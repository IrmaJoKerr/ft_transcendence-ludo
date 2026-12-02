import { useTranslation } from 'react-i18next';
import { COL, type ColorKey } from '../../theme';
import { retroAudio } from '../../utils/audio';
import { RETRO_BTN } from '../../styles/tw';
import { TranscriptRow } from './TranscriptRow';
import type { MatchHistory } from './profileTypes';

// Resolve a seat colour without trusting an old or malformed stamp. `ColorKey`
// says every palette entry exists; the runtime check keeps an unknown value on
// the muted fallback instead of throwing.
function seatInk(color: string): string {
  const key = color.toLowerCase();
  return Object.hasOwn(COL, key) ? COL[key as ColorKey].base : 'var(--text-muted)';
}

export function MatchHistoryPanel({
  gamesData,
  gamesLoading,
  hasMoreMatches,
  loadMoreMatches,
}: {
  gamesData: MatchHistory | null;
  gamesLoading: boolean;
  hasMoreMatches: boolean;
  loadMoreMatches: () => void;
}) {
  const { t } = useTranslation();

  return (
// Match Activity Stream
                          !gamesData || gamesData.games.length === 0 ? (
                            <div
                              style={{
                                padding: 32,
                                textAlign: 'center',
                                color: 'var(--text-muted)',
                                fontSize: '0.86rem',
                                fontFamily: 'var(--font-display)',
                              }}
                            >
                              {t('profile.noCombatFlightRecords')}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                              {gamesData.games.map((g) => {
                                const isWin = g.rank === 1;
                                // The third state (M5): an abandoned row is neither a win
                                // nor a loss. It was not completed, so it shows the tallies
                                // it held and never a rating movement.
                                const isAbandoned = g.status === 'ABANDONED';
                                const tone = isAbandoned
                                  ? {
                                      bg: 'rgb(var(--accent-yellow-rgb) / 0.06)',
                                      border: 'rgb(var(--accent-yellow-rgb) / 0.34)',
                                      fg: 'var(--accent-yellow)',
                                    }
                                  : isWin
                                    ? {
                                        bg: 'rgb(var(--state-on-rgb) / 0.09)',
                                        border: 'rgb(var(--state-on-rgb) / 0.42)',
                                        fg: 'var(--state-on)',
                                      }
                                    : {
                                        bg: 'rgb(var(--state-off-rgb) / 0.07)',
                                        border: 'rgb(var(--state-off-rgb) / 0.36)',
                                        fg: 'var(--state-off)',
                                      };
                                const playedAt = new Date(g.playedAt);
                                // The chips come from the room the match recorded, not from the lobby: a finished game's rules
                                // survive only on the row. `{}` draws none (a standard room), and a rule this client does not know
                                // yet draws none either.
                                const chips: string[] = [];
                                if (g.gameModes?.clashEnabled) chips.push(t('game.clashMode'));
                                if (g.gameModes?.noSafeZones) chips.push(t('game.noSafeZones'));
                                if (g.gameModes?.freeExit) chips.push(t('game.freeExit'));
                                if (g.gameModes?.captureFx) chips.push(t('game.captureFx'));
                                const keyShift = g.gameModes?.clashKeyShift ?? 0;
                                if (keyShift > 0)
                                  chips.push(t('profile.chipKeyShift', { count: keyShift }));
                                // The counters a row keeps. Rolls and sixes are gone: the engine no longer tallies faces, and
                                // "lost" (your pieces sent home) was the only number it ever printed that read like a game result.
                                // "Pieces in goal" is the count the rating is computed from, so it is the one that matters.
                                const clashOn = Boolean(g.gameModes?.clashEnabled);
                                const notApplicable = t('profile.statNotApplicable');
                                const counters: Array<[string, number | string]> = [
                                  [t('profile.statTurns'), g.totalTurns],
                                  [t('profile.statCaptures'), g.totalCaptures],
                                  [t('profile.statPiecesHome'), g.piecesInGoal],
                                  // A clash round has one winner and one loser, and a seat
                                  // takes both roles across a game: these two are its own
                                  // half of every round it stood in.
                                  [
                                    t('profile.statClashesWon'),
                                    clashOn ? g.clashAttacksWon + g.clashDefendsWon : notApplicable,
                                  ],
                                  [
                                    t('profile.statClashesLost'),
                                    clashOn
                                      ? g.clashAttacksLost + g.clashDefendsLost
                                      : notApplicable,
                                  ],
                                  // A clash room's wall numbers. The chips are printed in every row so the layout never shifts
                                  // between a clash game and a standard one: a room without clash prints N/A rather than a zero that
                                  // reads as "fought, none won".
                                  [
                                    t('profile.statWallsWon'),
                                    clashOn ? g.clashWallBattlesWon : notApplicable,
                                  ],
                                  [
                                    t('profile.statWallsHeld'),
                                    clashOn ? g.clashWallsDefended : notApplicable,
                                  ],
                                ];
                                return (
                                  <div
                                    key={g.gameId}
                                    style={{
                                      padding: '12px 18px',
                                      borderRadius: 7,
                                      background: tone.bg,
                                      border: `1.5px solid ${tone.border}`,
                                      fontFamily: 'var(--font-display)',
                                      transition: 'all 0.18s ease',
                                    }}
                                  >
                                    {/* Line 1 : the outcome, the mode, the room, the swing */}
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 12,
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      <div
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 10,
                                          flexWrap: 'wrap',
                                        }}
                                      >
                                        <span
                                          style={{
                                            fontSize: '0.8rem',
                                            fontWeight: 900,
                                            padding: '4px 12px',
                                            borderRadius: 4,
                                            background: `color-mix(in srgb, ${tone.fg} 22%, transparent)`,
                                            color: tone.fg,
                                            border: `1px solid ${tone.fg}`,
                                            letterSpacing: '0.5px',
                                          }}
                                        >
                                          {isAbandoned
                                            ? t('profile.badgeAbandonedText')
                                            : isWin
                                              ? t('profile.badgeWinText')
                                              : t('profile.badgeLossText')}
                                        </span>
                                        <span
                                          style={{
                                            fontSize: '0.78rem',
                                            fontWeight: 900,
                                            color: 'var(--text-main)',
                                            letterSpacing: '0.04em',
                                          }}
                                        >
                                          {g.gameType === 'PVE'
                                            ? t('results.modePve')
                                            : t('results.modePvp')}
                                        </span>
                                        {chips.map((chip) => (
                                          <span
                                            key={chip}
                                            style={{
                                              fontSize: '0.68rem',
                                              fontWeight: 700,
                                              letterSpacing: '0.04em',
                                              padding: '3px 8px',
                                              borderRadius: 3,
                                              color: 'var(--accent-cyan)',
                                              border:
                                                '1px solid rgb(var(--accent-cyan-rgb) / 0.35)',
                                              background: 'rgb(var(--accent-cyan-rgb) / 0.08)',
                                            }}
                                          >
                                            {chip}
                                          </span>
                                        ))}
                                      </div>
                                      <div
                                        style={{ display: 'flex', alignItems: 'center', gap: 12 }}
                                      >
                                        {/* An abandoned row moved no rating, so it prints
                                            the label instead of a swing. */}
                                        {isAbandoned ? (
                                          <span
                                            style={{
                                              fontSize: '0.8rem',
                                              fontWeight: 900,
                                              lineHeight: 1,
                                              color: 'var(--text-muted)',
                                              letterSpacing: '0.04em',
                                            }}
                                          >
                                            {t('profile.noRatingChange')}
                                          </span>
                                        ) : (
                                          <span
                                            style={{
                                              fontSize: '0.9rem',
                                              fontWeight: 900,
                                              lineHeight: 1,
                                              color:
                                                g.ratingDelta > 0
                                                  ? 'var(--state-on)'
                                                  : g.ratingDelta < 0
                                                    ? 'var(--state-off)'
                                                    : 'var(--text-muted)',
                                              textShadow:
                                                g.ratingDelta > 0
                                                  ? '0 0 8px rgb(var(--state-on-rgb) / 0.6)'
                                                  : 'none',
                                            }}
                                          >
                                            {`${g.ratingDelta > 0 ? '+' : ''}${g.ratingDelta} ELO`}
                                          </span>
                                        )}
                                        <span
                                          style={{
                                            fontSize: '0.72rem',
                                            color: 'var(--text-muted)',
                                          }}
                                        >
                                          {playedAt.toLocaleDateString()}{' '}
                                          {playedAt.toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Line 2 : the counters, hidden on a narrow screen */}
                                    <div
                                      className="hidden sm:flex"
                                      style={{
                                        gap: 14,
                                        marginTop: 7,
                                        fontSize: '0.72rem',
                                        color: 'var(--text-muted)',
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      {counters.map(([label, value]) => (
                                        <span key={label}>
                                          {label} <b className="text-(--text-main)">{value}</b>
                                        </span>
                                      ))}
                                    </div>

                                    {/* Line 3 : the company, from the row's own snapshot */}
                                    <div
                                      style={{
                                        display: 'flex',
                                        gap: 12,
                                        marginTop: 7,
                                        flexWrap: 'wrap',
                                        fontSize: '0.72rem',
                                      }}
                                    >
                                      {g.participants.map((seat) => (
                                        <span
                                          key={`${seat.username}-${seat.color}`}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            color:
                                              seat.color === g.color
                                                ? 'var(--text-main)'
                                                : 'var(--text-muted)',
                                            fontWeight: seat.color === g.color ? 900 : 500,
                                          }}
                                        >
                                          <span
                                            aria-hidden
                                            style={{
                                              width: 8,
                                              height: 8,
                                              borderRadius: 2,
                                              display: 'inline-block',
                                              background: seatInk(seat.color),
                                            }}
                                          />
                                          {seat.isBot ? seat.displayName : seat.username}
                                          {seat.isBot ? ` ${t('profile.botTag')}` : ''}
                                          {seat.color === g.color ? ` ${t('profile.youTag')}` : ''}
                                        </span>
                                      ))}
                                    </div>

                                    {/* Line 4 (M3): the transcript, on the row's own
                                        account only. The API ships `chat` to nobody
                                        else, so a friend's copy has no field at all and
                                        this line is not rendered for them; a PvE row was
                                        never recorded with a channel and says N/A. */}
                                    <TranscriptRow
                                      chat={g.chat}
                                      chatTruncated={g.chatTruncated === true}
                                      gameType={g.gameType}
                                    />
                                  </div>
                                );
                              })}
                              {hasMoreMatches && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    retroAudio.playUiBeep(640, 0.05);
                                    loadMoreMatches();
                                  }}
                                  disabled={gamesLoading}
                                  className={RETRO_BTN}
                                  style={{ marginTop: 4, alignSelf: 'center', fontSize: '0.8rem' }}
                                >
                                  {gamesLoading
                                    ? t('profile.loadingMoreMatches')
                                    : t('profile.loadMoreMatches')}
                                </button>
                              )}
                            </div>
                          )
  );
}
