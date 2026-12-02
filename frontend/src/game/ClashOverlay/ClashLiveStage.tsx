import { useTranslation } from 'react-i18next';
import type { GameViewState } from '../reducer';
import type { ClashPhase } from '../types';
import { CLASH_COUNTDOWN_MS, CLASH_PRESS_MS } from '../../__shared__/timing.constants';
import { Bar, ClashPlatesHeader, RoundBadge } from './ClashHud';
import { KeyBadge } from './ClashKeyboard';

export function ClashLiveStage({
  clash,
  phase,
  countdownSecs,
  fightFlash,
  warning,
  flipping,
  flash,
  defenderKey,
  attackerKey,
  defenderIsMe,
  attackerIsMe,
  touchMode,
  iAmInClash,
  round,
  totalRounds,
}: {
  clash: NonNullable<GameViewState['clash']>;
  phase: ClashPhase;
  countdownSecs: number;
  fightFlash: boolean;
  warning: boolean;
  flipping: boolean;
  flash: boolean;
  defenderKey: string;
  attackerKey: string;
  defenderIsMe: boolean;
  attackerIsMe: boolean;
  touchMode: boolean;
  iAmInClash: boolean;
  round: number;
  totalRounds: number;
}) {
  const { t } = useTranslation();
  return (
          <>
            <ClashPlatesHeader
              clash={clash}
              defenderIsMe={defenderIsMe}
              attackerIsMe={attackerIsMe}
            />
            {totalRounds > 1 && (
              <div style={{ marginTop: 18 }}>
                <RoundBadge round={round} total={totalRounds} />
              </div>
            )}
            <div
              style={{
                marginTop: 22,
                minHeight: 170,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
              }}
            >
              {phase === 'countdown' ? (
                <>
                  <div
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: 18,
                      letterSpacing: '.18em',
                      color: 'var(--accent-yellow)',
                    }}
                  >
                    {t('game.clashGetReady')}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 96,
                      fontWeight: 700,
                      lineHeight: 1,
                      color: 'var(--accent-yellow)',
                    }}
                  >
                    {countdownSecs > 0
                      ? Math.min(countdownSecs, Math.ceil(CLASH_COUNTDOWN_MS / 1000))
                      : t('game.clashGo')}
                  </div>
                  <div style={{ marginTop: 8, fontSize: 13, color: 'var(--text-muted)' }}>
                    {touchMode ? t('game.clashTouchHint') : t('game.clashKeyHint')}
                  </div>
                </>
              ) : (
                <>
                  {fightFlash && (
                    <div
                      style={{
                        fontFamily: 'var(--font-heading)',
                        fontSize: 42,
                        letterSpacing: '.3em',
                        color: 'var(--accent-yellow)',
                      }}
                    >
                      {t('game.clashFight')}
                    </div>
                  )}
                  {/* The warning's line is always in the layout and only its visibility
                      changes: a banner that appears mid-press would otherwise shove the
                      two key badges down for the 700 ms it shows. It never names the
                      letter the switch is about to ask for. The pulse rides the
                      stylesheet's `pulse-glow` keyframe, gated there by
                      `prefers-reduced-motion`, so the overlay has no motion hook of its
                      own. */}
                  <div
                    className={`clash-switch-warn ${warning ? 'clash-switch-warn--on' : ''}`}
                    style={{
                      marginTop: 6,
                      height: 22,
                      visibility: warning ? 'visible' : 'hidden',
                      fontFamily: 'var(--font-heading)',
                      fontSize: 18,
                      letterSpacing: '.22em',
                      color: 'var(--accent-pink)',
                    }}
                  >
                    {t('game.clashKeyShiftWarn')}
                  </div>
                  <div
                    style={{
                      marginTop: 10,
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'center',
                      gap: 28,
                    }}
                  >
                    <div style={{ textAlign: 'center' }}>
                      <KeyBadge
                        label={defenderKey}
                        emphasized={defenderIsMe}
                        flipping={flipping}
                        flash={flash}
                      />
                      <Bar
                        color={clash.defender}
                        presses={clash.defenderPresses}
                        target={clash.target}
                      />
                    </div>
                    <div
                      style={{
                        marginTop: 8,
                        alignSelf: 'center',
                        fontSize: 26,
                        fontWeight: 900,
                        color: 'var(--text-muted)',
                      }}
                    >
                      {t('game.clashVersus')}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <KeyBadge
                        label={attackerKey}
                        emphasized={attackerIsMe}
                        flipping={flipping}
                        flash={flash}
                      />
                      <Bar
                        color={clash.attacker}
                        presses={clash.attackerPresses}
                        target={clash.target}
                      />
                    </div>
                  </div>
                  {!iAmInClash && (
                    <div style={{ marginTop: 10, fontSize: 13, color: 'var(--text-muted)' }}>
                      {t('game.clashWatching')}
                    </div>
                  )}
                  <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)' }}>
                    {touchMode
                      ? t('game.clashTouchPress', { seconds: CLASH_PRESS_MS / 1000 })
                      : t('game.clashPressHint', { seconds: CLASH_PRESS_MS / 1000 })}
                  </div>
                </>
              )}
            </div>
          </>

  );
}
