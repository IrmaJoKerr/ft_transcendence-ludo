import { useTranslation } from 'react-i18next';
import type { ClashResult, GameViewState } from '../reducer';
import type { PlayerColor } from '../types';
import { ResultFx, type ResultFxKind } from '../ResultFx';
import { CLASH_COLORS, firstNonEmpty } from './clashPhase';
import { Bar, RoundBadge } from './ClashHud';

export function ClashResultCard({
  clash,
  result,
  animations,
  myColor,
  players,
  stageWidth,
}: {
  clash: NonNullable<GameViewState['clash']>;
  result: ClashResult;
  animations: boolean;
  myColor: PlayerColor;
  players: GameViewState['players'];
  stageWidth: string;
}) {
  const { t } = useTranslation();
  // One clash is one round today; a chain receives a fresh server-dealt package per round.
  const round = clash.round ?? 1;
  // Chain copy for the result card. A round the attacker took while defenders
  // remain says how many are left (the next round is coming); the round that ends
  // the attack says which way it ended. A single clash gets no line at all.
  const chainLine =
    (result.totalRounds ?? 1) <= 1
      ? null
      : result.continues
        ? t('game.clashRoundWon', { left: result.remainingDefenderIds?.length ?? 0 })
        : result.winner === clash.attacker
          ? t('game.clashChainBroken')
          : t('game.clashChainRepulsed');

  // Which gesture the result card plays (game/ResultFx.tsx).
  const fxAttacker = result.attacker ?? clash.attacker;
  const fxAttackerWon = result.winner === fxAttacker;
  const fxKind: ResultFxKind = fxAttackerWon ? 'capture' : 'repulse';
  const fxTotalRounds = result.totalRounds ?? 1;
  const fxN = (result.remainingDefenderIds?.length ?? 0) + 1;
  const fxDefender =
    result.winner === fxAttacker ? result.loser : result.winner;
  // The sentence the breach card draws (25.4): the winner's name, resolved here because the scene
  // never sees a player. The colour word is the same fallback the winner line uses, so an unnamed
  // seat reads the same in the sentence and in the headline instead of one of them saying nothing.
  const winnerSeat = players.find((p) => p.color === result.winner);
  const winnerName =
    firstNonEmpty(winnerSeat?.displayName, winnerSeat?.username) ??
    result.winner.toUpperCase();

  return (
          <>
            <div
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: 13,
                letterSpacing: '.3em',
                color: 'var(--accent-yellow)',
                marginBottom: 10,
              }}
            >
              {result.continues ? t('game.clashRoundOver') : t('game.clashOver')}
            </div>
            {/* The gesture the card is about, above the headline it explains. Keyed on
                the card id so a chain's next round remounts it: new animation, new
                sound, same card. Gated on the room's one rule, never on the card's host:
                with the acts off the card is its text and nothing else, and its length
                collapsed to `CLASH_TEXT_ONLY_MS` with it. */}
            {/* overflow: hidden (D6): the beam and the bloom are clipped by the
                stage box, which retires the need for a per-group clipPath. */}
            {animations && (
              <div
                style={{
                  width: stageWidth,
                  aspectRatio: '240 / 180',
                  margin: '0 auto 4px',
                  overflow: 'hidden',
                }}
              >
                <ResultFx
                  key={result.cardId ?? `round-${result.round ?? 1}`}
                  kind={fxKind}
                  attacker={fxAttacker}
                  defender={fxDefender}
                  n={fxN}
                  totalRounds={fxTotalRounds}
                  banner={t('game.clashWallBroken', { name: winnerName })}
                />
              </div>
            )}
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 46,
                lineHeight: 1.1,
                color: CLASH_COLORS[result.winner],
                marginBottom: 14,
              }}
            >
              {result.winner === myColor
                ? t('game.clashYouWon')
                : t('game.clashWins', { color: result.winner.toUpperCase() })}
            </div>
            {chainLine && (
              <div
                style={{
                  marginBottom: 14,
                  fontSize: 15,
                  fontWeight: 700,
                  color: 'var(--text-main)',
                }}
              >
                {chainLine}
              </div>
            )}
            {result.totalRounds != null && result.totalRounds > 1 && (
              <div style={{ marginBottom: 14 }}>
                <RoundBadge round={result.round ?? round} total={result.totalRounds} />
              </div>
            )}
            <div
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 28 }}
            >
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-main)' }}>
                  {t('game.clashDefenderRole')}
                </div>
                <Bar
                  color={clash.defender}
                  presses={
                    result.winner === clash.defender ? result.winnerPresses : result.loserPresses
                  }
                  target={clash.target}
                />
              </div>
              <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--text-muted)' }}>
                {t('game.clashVersus')}
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-main)' }}>
                  {t('game.clashAttackerRole')}
                </div>
                <Bar
                  color={clash.attacker}
                  presses={
                    result.winner === clash.attacker ? result.winnerPresses : result.loserPresses
                  }
                  target={clash.target}
                />
              </div>
            </div>
          </>

  );
}
