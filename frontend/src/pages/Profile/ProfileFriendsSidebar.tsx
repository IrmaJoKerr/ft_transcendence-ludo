import { useTranslation } from 'react-i18next';
import { UserAvatar } from '../../components/UserAvatar';
import { navigate } from '../../router';
import { retroAudio } from '../../utils/audio';
import { RETRO_BTN, DISPLAY_ELLIPSIS, DISPLAY_TITLE } from '../../styles/tw';
import { STATUS_STYLE } from '../../theme';
import { STATUS_KEYS, type Friend } from './profileTypes';

export function ProfileFriendsSidebar({
  friendsData,
  isOwnProfile,
}: {
  friendsData: Friend[] | null;
  isOwnProfile: boolean;
}) {
  const { t } = useTranslation();

  return (
    <>
                    {/* **RIGHT STEAM SIDEBAR (Allied Operatives + Apex Citadel)** */}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                        minHeight: 0,
                        height: '100%',
                      }}
                    >
                      {/* Sidebar Box 1: Allied Operatives Showcase */}
                      <div
                        style={{
                          background: 'rgb(var(--bg-primary-rgb) / 0.92)',
                          border: '1.5px solid rgb(var(--accent-cyan-rgb) / 0.28)',
                          borderRadius: 8,
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          flex: 1,
                          minHeight: 0,
                        }}
                      >
                        <div
                          style={{
                            padding: '10px 14px',
                            background: 'rgb(var(--bg-card-rgb) / 0.95)',
                            borderBottom: '1px solid rgb(var(--accent-cyan-rgb) / 0.25)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              fontSize: '0.82rem',
                              fontWeight: 900,
                              fontFamily: 'var(--font-display)',
                              color: 'var(--text-main)',
                            }}
                          >
                            {t('profile.friendsBoxTitle', { count: friendsData?.length ?? 0 })}
                          </span>
                          {isOwnProfile && (
                            <button
                              className={RETRO_BTN}
                              onClick={() => {
                                retroAudio.playUiBeep(640, 0.05);
                                navigate('/friends');
                              }}
                              style={{
                                padding: '3px 9px',
                                fontSize: '0.68rem',
                                fontFamily: 'var(--font-display)',
                                fontWeight: 900,
                                color: 'var(--accent-cyan)',
                                borderColor: 'rgb(var(--accent-cyan-rgb) / 0.4)',
                                borderRadius: 4,
                              }}
                            >
                              {t('profile.manageBtn')}
                            </button>
                          )}
                        </div>

                        <div
                          className="scroll-surface"
                          style={{
                            padding: '12px 14px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 9,
                            flex: 1,
                            overflowY: 'auto',
                            minHeight: 0,
                          }}
                        >
                          {!friendsData || friendsData.length === 0 ? (
                            <div
                              style={{
                                padding: 28,
                                textAlign: 'center',
                                color: 'var(--text-muted)',
                                fontSize: '0.82rem',
                                fontFamily: 'var(--font-display)',
                              }}
                            >
                              {t('profile.noFriendsLinkedText')}
                            </div>
                          ) : (
                            friendsData.map((f) => {
                              const fStatus = STATUS_STYLE[f.status];
                              return (
                                <div
                                  key={f.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '10px 14px',
                                    borderRadius: 6,
                                    background: 'rgb(var(--bg-panel-rgb) / 0.85)',
                                    border: '1.5px solid rgb(var(--accent-cyan-rgb) / 0.25)',
                                    cursor: 'pointer',
                                    transition: 'all 0.18s ease',
                                    gap: 12,
                                  }}
                                  onClick={() => {
                                    retroAudio.playUiBeep(640, 0.04);
                                    navigate(`/profile?u=${f.username}`);
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.background =
                                      'rgb(var(--accent-cyan-rgb) / 0.16)';
                                    e.currentTarget.style.borderColor = 'var(--accent-cyan)';
                                    e.currentTarget.style.transform = 'translateX(2px)';
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.background =
                                      'rgb(var(--bg-panel-rgb) / 0.85)';
                                    e.currentTarget.style.borderColor =
                                      'rgb(var(--accent-cyan-rgb) / 0.25)';
                                    e.currentTarget.style.transform = 'translateX(0)';
                                  }}
                                >
                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 12,
                                      minWidth: 0,
                                      flex: 1,
                                    }}
                                  >
                                    <div style={{ position: 'relative', flexShrink: 0 }}>
                                      <div
                                        style={{
                                          padding: 2,
                                          borderRadius: 5,
                                          background:
                                            'linear-gradient(135deg, var(--accent-pink), var(--accent-cyan))',
                                          boxShadow: '0 0 8px rgb(var(--accent-cyan-rgb) / 0.3)',
                                        }}
                                      >
                                        <UserAvatar
                                          username={f.username}
                                          userId={f.id}
                                          hasAvatarPhoto={f.hasAvatarPhoto}
                                          avatarStyle={f.avatarStyle}
                                          size={38}
                                          fallbackStyle={{
                                            width: 38,
                                            height: 38,
                                            borderRadius: 4,
                                            background: 'rgb(var(--bg-panel-rgb) / 0.95)',
                                            color: 'var(--accent-cyan)',
                                            display: 'grid',
                                            placeItems: 'center',
                                            fontWeight: 900,
                                            fontSize: '0.95rem',
                                          }}
                                        />
                                      </div>
                                      <span
                                        style={{
                                          position: 'absolute',
                                          right: -2,
                                          bottom: -2,
                                          width: 9,
                                          height: 9,
                                          borderRadius: '50%',
                                          background: fStatus.color,
                                          border: '2px solid rgb(var(--bg-primary-rgb))',
                                          boxShadow: `0 0 6px ${fStatus.color}`,
                                        }}
                                      />
                                    </div>
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                      <div
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 8,
                                          flexWrap: 'wrap',
                                        }}
                                      >
                                        <span className={DISPLAY_ELLIPSIS}>
                                          {f.displayName ?? f.username}
                                        </span>
                                      </div>
                                      <div
                                        style={{
                                          fontSize: '0.68rem',
                                          color: fStatus.color,
                                          fontFamily: 'var(--font-display)',
                                          fontWeight: 'bold',
                                          marginTop: 2,
                                        }}
                                      >
                                        ● {t(STATUS_KEYS[f.status]).toUpperCase()} //{' '}
                                        {t('profile.alliedPilotTag')}
                                      </div>
                                    </div>
                                  </div>

                                  <div
                                    style={{
                                      textAlign: 'right',
                                      flexShrink: 0,
                                      display: 'flex',
                                      alignItems: 'baseline',
                                      gap: 4,
                                    }}
                                  >
                                    <span className={DISPLAY_TITLE}>{f.rating}</span>
                                    <span
                                      style={{
                                        fontSize: '0.64rem',
                                        color: 'var(--accent-cyan)',
                                        fontFamily: 'var(--font-display)',
                                        fontWeight: 900,
                                      }}
                                    >
                                      ELO
                                    </span>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
    </>
  );
}
