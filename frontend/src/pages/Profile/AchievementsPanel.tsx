import { useTranslation } from 'react-i18next';
import { ACHIEVEMENTS_DEF } from './achievementDefs';
import type { AchievementReport } from './profileTypes';

export function AchievementsPanel({
  getAchievementReport,
  achievementPercent,
}: {
  getAchievementReport: (key: string) => AchievementReport | undefined;
  achievementPercent: number;
}) {
  const { t } = useTranslation();

  return (
// Achievements Grid & Progress
                          <div>
                            {/* Progress Bar */}
                            <div style={{ marginBottom: 14 }}>
                              <div
                                style={{
                                  width: '100%',
                                  height: 7,
                                  background: 'rgb(var(--ink-rgb) / 0.08)',
                                  borderRadius: 4,
                                  overflow: 'hidden',
                                }}
                              >
                                <div
                                  style={{
                                    width: `${achievementPercent}%`,
                                    height: '100%',
                                    background:
                                      'linear-gradient(90deg, var(--accent-cyan), var(--accent-yellow))',
                                    boxShadow: '0 0 12px rgb(var(--accent-cyan-rgb) / 0.65)',
                                    transition: 'width 0.4s ease',
                                  }}
                                />
                              </div>
                            </div>

                            {/* Grid */}
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                                gap: 10,
                              }}
                            >
                              {ACHIEVEMENTS_DEF.map((ach) => {
                                const report = getAchievementReport(ach.key);
                                const isUnlocked = report?.unlocked ?? false;
                                const progress = Math.min(
                                  report?.progress ?? 0,
                                  report?.target ?? 0,
                                );
                                const target = report?.target ?? 0;
                                const pct = target > 0 ? Math.round((progress / target) * 100) : 0;
                                const title = t(`dashboard.${ach.key}`, ach.fallbackTitle);
                                return (
                                  <div
                                    key={ach.key}
                                    style={{
                                      padding: '13px 12px',
                                      borderRadius: 6,
                                      background: isUnlocked
                                        ? 'rgba(38, 16, 72, 0.88)'
                                        : 'rgb(var(--bg-panel-rgb) / 0.45)',
                                      border: isUnlocked
                                        ? '1.5px solid var(--accent-yellow)'
                                        : '1px dashed rgb(var(--ink-rgb) / 0.12)',
                                      boxShadow: isUnlocked
                                        ? '0 0 10px rgb(var(--accent-yellow-rgb) / 0.18)'
                                        : 'none',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: 8,
                                      opacity: isUnlocked ? 1 : 0.55,
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                      <div
                                        style={{
                                          width: 36,
                                          height: 36,
                                          borderRadius: 6,
                                          background: isUnlocked
                                            ? 'rgb(var(--accent-yellow-rgb) / 0.18)'
                                            : 'rgb(var(--ink-rgb) / 0.05)',
                                          border: `1.5px solid ${isUnlocked ? 'var(--accent-yellow)' : 'rgb(var(--ink-rgb) / 0.1)'}`,
                                          display: 'grid',
                                          placeItems: 'center',
                                          fontSize: '1.2rem',
                                          color: isUnlocked
                                            ? 'var(--accent-yellow)'
                                            : 'rgb(var(--ink-rgb) / 0.4)',
                                          flexShrink: 0,
                                        }}
                                      >
                                        {ach.icon}
                                      </div>
                                      <div style={{ minWidth: 0, flex: 1 }}>
                                        <div
                                          style={{
                                            fontSize: '0.8rem',
                                            fontWeight: 900,
                                            fontFamily: 'var(--font-display)',
                                            color: isUnlocked
                                              ? 'var(--text-main)'
                                              : 'var(--text-muted)',
                                            letterSpacing: '0.03em',
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                          }}
                                        >
                                          {title}
                                        </div>
                                        <div
                                          style={{
                                            fontSize: '0.76rem',
                                            fontFamily: 'var(--font-display)',
                                            color: isUnlocked
                                              ? 'rgb(var(--ink-rgb) / 0.8)'
                                              : 'rgb(var(--ink-rgb) / 0.35)',
                                            marginTop: 2,
                                            lineHeight: 1.2,
                                          }}
                                        >
                                          {t(`dashboard.${ach.key}Desc`, ach.desc)}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Per-achievement progress bar (from { unlocked, progress, target }) */}
                                    {target > 0 && (
                                      <div
                                        style={{
                                          width: '100%',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: 2,
                                        }}
                                      >
                                        <div
                                          style={{
                                            height: 4,
                                            borderRadius: 2,
                                            background: 'rgb(var(--ink-rgb) / 0.08)',
                                            overflow: 'hidden',
                                          }}
                                        >
                                          <div
                                            style={{
                                              height: '100%',
                                              borderRadius: 2,
                                              width: `${pct}%`,
                                              background: isUnlocked
                                                ? 'linear-gradient(90deg, var(--accent-yellow), var(--state-on))'
                                                : 'linear-gradient(90deg, var(--accent-cyan), var(--accent-yellow))',
                                              boxShadow: isUnlocked
                                                ? '0 0 6px var(--accent-yellow)'
                                                : '0 0 6px rgb(var(--accent-cyan-rgb) / 0.5)',
                                              transition: 'width 0.4s ease',
                                            }}
                                          />
                                        </div>
                                        <div
                                          style={{
                                            fontSize: '0.6rem',
                                            fontFamily: 'var(--font-mono)',
                                            color: isUnlocked
                                              ? 'var(--accent-yellow)'
                                              : 'var(--text-muted)',
                                          }}
                                        >
                                          {isUnlocked
                                            ? `${target}/${target}`
                                            : `${progress}/${target}`}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
  );
}
