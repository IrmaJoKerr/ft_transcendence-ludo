import { useTranslation } from 'react-i18next';
import { retroAudio } from '../../utils/audio';
import { RETRO_BTN } from '../../styles/tw';
import { AchievementsPanel } from './AchievementsPanel';
import { MatchHistoryPanel } from './MatchHistoryPanel';
import type { AchievementReport, MatchHistory } from './profileTypes';

export function ProfileActivityTabs({
  mainTab,
  setMainTab,
  gamesData,
  gamesLoading,
  hasMoreMatches,
  loadMoreMatches,
  getAchievementReport,
  unlockedCount,
  totalAchievements,
  achievementPercent,
}: {
  mainTab: 'history' | 'achievements';
  setMainTab: (tab: 'history' | 'achievements') => void;
  gamesData: MatchHistory | null;
  gamesLoading: boolean;
  hasMoreMatches: boolean;
  loadMoreMatches: () => void;
  getAchievementReport: (key: string) => AchievementReport | undefined;
  unlockedCount: number;
  totalAchievements: number;
  achievementPercent: number;
}) {
  const { t } = useTranslation();

  return (
    <>
                    {/* **LEFT MAIN SHOWCASE (Tabbed Match History / Achievements)** */}
                    <div
                      style={{
                        background: 'rgb(var(--bg-primary-rgb) / 0.92)',
                        border: '1.5px solid rgb(var(--accent-cyan-rgb) / 0.28)',
                        borderRadius: 8,
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        minHeight: 0,
                        height: '100%',
                      }}
                    >
                      {/* Tab Header Buttons */}
                      <div
                        style={{
                          padding: '8px 14px',
                          background: 'rgb(var(--bg-card-rgb) / 0.95)',
                          borderBottom: '1px solid rgb(var(--accent-cyan-rgb) / 0.25)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexShrink: 0,
                          gap: 10,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <button
                            className={RETRO_BTN}
                            onClick={() => {
                              retroAudio.playUiBeep(520, 0.04);
                              setMainTab('history');
                            }}
                            style={{
                              padding: '5px 14px',
                              fontSize: '0.76rem',
                              fontFamily: 'var(--font-display)',
                              fontWeight: 900,
                              borderRadius: 4,
                              color:
                                mainTab === 'history' ? 'var(--text-main)' : 'var(--text-muted)',
                              background:
                                mainTab === 'history'
                                  ? 'rgb(var(--accent-cyan-rgb) / 0.25)'
                                  : 'transparent',
                              borderColor:
                                mainTab === 'history'
                                  ? 'var(--accent-cyan)'
                                  : 'rgb(var(--ink-rgb) / 0.15)',
                              boxShadow:
                                mainTab === 'history'
                                  ? '0 0 10px rgb(var(--accent-cyan-rgb) / 0.35)'
                                  : 'none',
                            }}
                          >
                            {t('profile.flightLogsTab')}
                          </button>
                          <button
                            className={RETRO_BTN}
                            onClick={() => {
                              retroAudio.playUiBeep(520, 0.04);
                              setMainTab('achievements');
                            }}
                            style={{
                              padding: '5px 14px',
                              fontSize: '0.76rem',
                              fontFamily: 'var(--font-display)',
                              fontWeight: 900,
                              borderRadius: 4,
                              color:
                                mainTab === 'achievements'
                                  ? 'var(--text-main)'
                                  : 'var(--text-muted)',
                              background:
                                mainTab === 'achievements'
                                  ? 'rgb(var(--accent-yellow-rgb) / 0.22)'
                                  : 'transparent',
                              borderColor:
                                mainTab === 'achievements'
                                  ? 'var(--accent-yellow)'
                                  : 'rgb(var(--ink-rgb) / 0.15)',
                              boxShadow:
                                mainTab === 'achievements'
                                  ? '0 0 10px rgb(var(--accent-yellow-rgb) / 0.35)'
                                  : 'none',
                            }}
                          >
                            {t('profile.achievementsTab', {
                              unlocked: unlockedCount,
                              total: totalAchievements,
                            })}
                          </button>
                        </div>

                        <div
                          style={{
                            fontSize: '0.72rem',
                            color:
                              mainTab === 'history' ? 'var(--accent-cyan)' : 'var(--accent-yellow)',
                            fontFamily: 'var(--font-display)',
                            fontWeight: 'bold',
                          }}
                        >
                          {mainTab === 'history'
                            ? t('profile.retroLudoTelemetry')
                            : t('profile.synchronizedPercent', { percent: achievementPercent })}
                        </div>
                      </div>

                      {/* Tab Body (Internally Scrollable) */}
                      <div
                        className="scroll-surface"
                        style={{
                          padding: '14px 16px',
                          flex: 1,
                          overflowY: 'auto',
                          minHeight: 0,
                        }}
                      >
                        {mainTab === 'history' ? (
                          <MatchHistoryPanel
                            gamesData={gamesData}
                            gamesLoading={gamesLoading}
                            hasMoreMatches={hasMoreMatches}
                            loadMoreMatches={loadMoreMatches}
                          />
                        ) : (
                          <AchievementsPanel
                            getAchievementReport={getAchievementReport}
                            achievementPercent={achievementPercent}
                          />
                        )}
                      </div>
                    </div>
    </>
  );
}
