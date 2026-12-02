import { useTranslation } from 'react-i18next';
import type { UserProfile } from './profileTypes';

type Career = UserProfile['stats'];

type StatCardConfig = {
  key: string;
  label: string;
  value: number | string;
  accent: string;
  accentRgb: string;
  footer:
    | { kind: 'text'; text: string; color: string }
    | { kind: 'progress'; percent: number };
};

function StatCard({ card }: { card: StatCardConfig }) {
  return (
    <div
      style={{
        background: 'rgb(var(--bg-panel-rgb) / 0.9)',
        border: `1.5px solid rgb(${card.accentRgb} / 0.4)`,
        boxShadow: `0 0 14px rgb(${card.accentRgb} / 0.12)`,
        borderRadius: 7,
        padding: '10px 14px',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          color: 'var(--text-muted)',
          fontSize: '0.72rem',
          fontFamily: 'var(--font-display)',
          fontWeight: 900,
        }}
      >
        {card.label}
      </div>
      <div
        style={{
          color: card.accent,
          fontSize: '1.6rem',
          fontWeight: 900,
          fontFamily: 'var(--font-display)',
          marginTop: 2,
          lineHeight: 1,
        }}
      >
        {card.value}
      </div>
      {card.footer.kind === 'text' ? (
        <div
          style={{
            color: card.footer.color,
            fontSize: '0.65rem',
            fontFamily: 'var(--font-display)',
            marginTop: 2,
          }}
        >
          {card.footer.text}
        </div>
      ) : (
        <div
          style={{
            width: '75%',
            height: 3.5,
            background: 'rgb(var(--ink-rgb) / 0.1)',
            margin: '5px auto 0',
            borderRadius: 2,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${card.footer.percent}%`,
              height: '100%',
              background: 'var(--accent-cyan)',
              boxShadow: '0 0 6px var(--accent-cyan)',
            }}
          />
        </div>
      )}
    </div>
  );
}

export function CareerStatsStrip({
  career,
  totalGames,
  winRate,
}: {
  career: Career;
  totalGames: number;
  winRate: number;
}) {
  const { t } = useTranslation();

  const STAT_CARDS: StatCardConfig[] = [
    {
      key: 'wins',
      label: t('profile.victoriesStat'),
      value: career?.wins ?? 0,
      accent: 'var(--state-on)',
      accentRgb: 'var(--state-on-rgb)',
      footer: {
        kind: 'text',
        text: t('profile.ofTotalMatches', { count: totalGames }),
        color: 'var(--text-muted)',
      },
    },
    {
      key: 'defeats',
      label: t('profile.defeatsStat'),
      value: career?.losses ?? 0,
      accent: 'var(--state-off)',
      accentRgb: 'var(--state-off-rgb)',
      footer: {
        kind: 'text',
        text: t('profile.ofTotalMatches', { count: totalGames }),
        color: 'var(--text-muted)',
      },
    },
    {
      key: 'winRatio',
      label: t('profile.winRatioStat'),
      value: `${winRate}%`,
      accent: 'var(--accent-cyan)',
      accentRgb: 'var(--accent-cyan-rgb)',
      footer: { kind: 'progress', percent: winRate },
    },
    {
      key: 'bestStreak',
      label: t('profile.bestStreakStat'),
      value: career?.bestWinStreak ?? 0,
      accent: 'var(--accent-yellow)',
      accentRgb: 'var(--accent-yellow-rgb)',
      footer: {
        kind: 'text',
        text: t('profile.currentStreakCount', { count: career?.winStreak ?? 0 }),
        color: 'var(--accent-yellow)',
      },
    },
    {
      key: 'humanWins',
      label: t('profile.humanWinsStat'),
      value: career?.humanWins ?? 0,
      accent: 'var(--accent-purple)',
      accentRgb: 'var(--accent-purple-rgb)',
      footer: {
        kind: 'text',
        text: t('profile.humanOpponentNote'),
        color: 'var(--text-muted)',
      },
    },
    {
      key: 'botWins',
      label: t('profile.botWinsStat'),
      value: career?.botWins ?? 0,
      accent: 'var(--accent-pink)',
      accentRgb: 'var(--accent-pink-rgb)',
      footer: {
        kind: 'text',
        text: t('profile.botOpponentNote'),
        color: 'var(--text-muted)',
      },
    },
  ];

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: 12,
        flexShrink: 0,
      }}
    >
      {STAT_CARDS.map((card) => (
        <StatCard key={card.key} card={card} />
      ))}
    </div>
  );
}
