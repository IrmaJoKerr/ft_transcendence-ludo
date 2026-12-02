import type { ReactNode, RefObject } from 'react';
import type { TFunction } from 'i18next';
import type { ActiveMatch } from '../../store';
import { HERO_SECTION, HERO_TITLE, RETRO_BADGE } from '../../styles/tw';

type GameHeaderProps = {
  headerRef: RefObject<HTMLElement | null>;
  compactFit: boolean;
  cornerBanner: boolean;
  statusMarqueeBox: ReactNode;
  turnLabel: string;
  turnAccent: string;
  isMyTurn: boolean;
  marqueeOverlaysPill: boolean;
  statusMarquee: string | null;
  roomClosesLabel: string | null;
  activeMatch: NonNullable<ActiveMatch>;
  copyRoomCode: () => void;
  codeCopied: boolean;
  engineError: string | null;
  t: TFunction;
};

export function GameHeader({
  headerRef,
  compactFit,
  cornerBanner,
  statusMarqueeBox,
  turnLabel,
  turnAccent,
  isMyTurn,
  marqueeOverlaysPill,
  statusMarquee,
  roomClosesLabel,
  activeMatch,
  copyRoomCode,
  codeCopied,
  engineError,
  t,
}: GameHeaderProps) {
  return (
          <header
            ref={headerRef}
            className={HERO_SECTION}
            style={{
              // A flex column so the notice can follow the row in the stacked layout, and
              // the frame anchor for both ends of it: 5px over the title, 5px under the
              // pill — the same 5px whether or not a turn notice is up.
              display: 'flex',
              flexDirection: 'column',
              padding: '5px 0 5px',
              // The compact fitted rhythm closes the header-to-board gap with the
              // wrapper padding in the same pass; both numbers are in fitChrome.
              marginBottom: compactFit ? 6 : undefined,
              textAlign: 'center',
            }}
          >
            <div
              style={
                cornerBanner
                  ? {
                      display: 'flex',
                      // The grid row takes the floor's leftover height; the floor is the board's capped axis.
                      // board's axis. The 10 px is the header padding, so the floor is border to border, and
                      // placing it on the row lets slack land between the title and pill anchors.
                      flex: '1 1 auto',
                      minHeight: 'calc(clamp(129px, 15.4vh, 185px) - 10px)',
                      // Two empty `1fr` flanks keep the title centred whatever the right cluster weighs, which
                      // `justify-content: center` cannot do once one side is wider. `stretch` makes the row as
                      // tall as the title column, so the cluster can end on the pill's lower border.
                      alignItems: 'stretch',
                    }
                  : {
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 8,
                    }
              }
            >
              {cornerBanner && <div style={{ flex: '1 1 0', minWidth: 0 }} aria-hidden="true" />}

              {/* The title, the band and the pill share one column: the title hangs off the
                  header's top padding, the pill off the bottom of this column, so the cluster
                  between them cannot push either one into the frame, and the band between the
                  two is where a turn notice speaks without joining the stack. */}
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <h1
                  className={HERO_TITLE}
                  style={{
                    minWidth: 0,
                    fontSize: '1.5rem',
                    // 0, not the class's `mb-2`: gaps here are the band's own flex and the
                    // pill's 8px, so the column is the title's line box plus the band plus
                    // the pill, and nothing else measures into the pill's anchor.
                    marginBottom: 0,
                    textAlign: 'center',
                  }}
                >
                  {t('game.heroTitle')}
                </h1>

                {/* The band the floor opens between the title and the pill, which is where
                    the turn announcement speaks (20.5): an empty flex item that takes the
                    row's slack, so the notice is placed *inside* it rather than laid out in
                    it and the card measures the same with or without one. It is also what
                    holds the pill down on its 5px anchor now — the slack `marginTop: 'auto'`
                    used to take — so the announcement can never push the pill off the frame. */}
                {cornerBanner && (
                  <div style={{ position: 'relative', flex: '1 1 auto', minHeight: 0 }}>
                    {statusMarqueeBox}
                  </div>
                )}

                {/* Live Turn Announcement Pill, in the title's own column: its lower border
                    is the banner's baseline, and the corner cluster's code is pushed down to
                    it rather than measured off it. The 8px is the air under the band, and the
                    band (not this wrapper) is what drops the pill when a wrapped cluster
                    makes the row taller than its floor; `auto` stays as the fallback for a
                    branch that renders no band. */}
                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 8,
                    // The tablet notice sits over this line; hiding (not unmounting)
                    // the pill keeps the header's measured height unchanged.
                    visibility: marqueeOverlaysPill && statusMarquee ? 'hidden' : undefined,
                  }}
                >
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 20px',
                      borderRadius: 4,
                      background: `${turnAccent}25`,
                      border: `1.5px solid ${turnAccent}`,
                      boxShadow: `0 0 15px ${turnAccent}66`,
                      animation: isMyTurn ? 'pulse 1.6s infinite' : 'none',
                      boxSizing: 'border-box',
                      transition:
                        'background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease',
                    }}
                  >
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: turnAccent,
                        boxShadow: `0 0 8px ${turnAccent}`,
                        transition: 'background 0.25s ease, box-shadow 0.25s ease',
                      }}
                    />
                    <span
                      style={{
                        fontFamily: 'var(--font-heading)',
                        fontSize: '0.75rem',
                        color: 'var(--text-main)',
                        letterSpacing: '0.5px',
                      }}
                    >
                      {turnLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* The right flank takes the leftover width and the cluster sits at its end.
                  The row stretches its items, so the flank is as tall as the title column
                  and the cluster takes that full height: its last line then hangs on the
                  pill's lower border by `marginTop: 'auto'` on the code below, rather than
                  on a gap measured to land there. The `min(240px, 100%)` cap on the cluster
                  is what keeps a 56-character French label out of the title: past 240px the
                  label wraps instead of widening the cluster, and at 100% of the flank it
                  can never overrun it. */}
              <div
                style={{
                  flex: cornerBanner ? '1 1 0' : undefined,
                  minWidth: 0,
                  display: 'flex',
                  justifyContent: 'flex-end',
                }}
              >
                {(roomClosesLabel != null || activeMatch.inviteCode) && (
                  <div
                    style={{
                      marginRight: cornerBanner ? 38 : 0,
                      maxWidth: 'min(240px, 100%)',
                      // (1.5rem × 1.25 − 0.62rem × 1.2) / 2: half the difference between the title's line box and the
                      // label's, which lands the label's middle on the title's.
                      paddingTop: cornerBanner ? 'calc((1.875rem - 0.744rem) / 2)' : 0,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                    }}
                  >
                    {roomClosesLabel && (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 2,
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '0.62rem',
                            // 1.2, not `normal`: the cluster's padding is arithmetic on this label's line box, so it has to be
                            // a known multiple of the font size. Not 1 — `fr` and `ms` wrap at the 240px cap and would run
                            // their two lines together.
                            lineHeight: 1.2,
                            letterSpacing: '0.5px',
                            color: 'var(--text-muted)',
                            textTransform: 'uppercase',
                          }}
                        >
                          {t('game.roomClosesLabel')}
                        </span>
                        <span
                          role="timer"
                          aria-live="off"
                          style={{
                            fontSize: '1rem',
                            fontWeight: 'bold',
                            color: 'var(--accent-yellow)',
                            textShadow: '0 0 10px var(--accent-yellow)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {roomClosesLabel}
                        </span>
                      </div>
                    )}
                    {activeMatch.inviteCode && (
                      <button
                        className={RETRO_BADGE}
                        style={{
                          // `auto`, not a fixed gap: the cluster is stretched to the height
                          // of the title column, so the code lands on the pill's lower border
                          // whatever the countdown's line box measures in this browser.
                          marginTop: 'auto',
                          cursor: 'pointer',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--accent-cyan)',
                          color: 'var(--accent-cyan)',
                          fontFamily: 'var(--font-mono)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                        onClick={copyRoomCode}
                        title={t('game.copyRoomCodeTooltip')}
                      >
                        {t('game.roomLabel', {
                          code: activeMatch.inviteCode,
                          status: codeCopied ? t('game.roomCopiedOk') : t('game.roomCopy'),
                        })}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* The stacked layout has no band to speak in — the cluster sits between the
                title and the pill — and anchors nothing to a frame, so the notice follows
                the pill in flow there, centred on the card. */}
            {!cornerBanner && statusMarqueeBox}

            {/* The engine's last error, drawn over the title rather than reserving a row
                (20.5 step 4): an error is the one line here worth seeing at once and rare
                enough to overlay the banner for. It stays mounted so the assertive live
                region exists before its text does, and takes no room while it is empty. */}
            <div
              role="alert"
              aria-live="assertive"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                display: 'block',
                padding: engineError ? '4px 14px' : 0,
                background: engineError ? 'rgb(var(--bg-primary-rgb) / 0.95)' : 'transparent',
                borderBottom: engineError ? '1px solid var(--state-off)' : 'none',
                color: 'var(--state-off)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.8rem',
                fontWeight: 'bold',
                lineHeight: 1.4,
                letterSpacing: '0.5px',
                textAlign: 'center',
                textShadow: '0 0 8px var(--state-off)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                pointerEvents: 'none',
                boxSizing: 'border-box',
                zIndex: 3,
              }}
            >
              {engineError ?? ''}
            </div>
          </header>
  );
}
