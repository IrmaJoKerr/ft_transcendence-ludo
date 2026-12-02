import { useTranslation } from 'react-i18next';
import type { ChangeEvent, RefObject } from 'react';
import { UserAvatar } from '../../components/UserAvatar';
import { navigate } from '../../router';
import { retroAudio } from '../../utils/audio';
import { RETRO_BTN } from '../../styles/tw';
import { STATUS_KEYS, type UserProfile } from './profileTypes';

type Career = UserProfile['stats'];

type StatusStyle = { color: string; label: string };

export function ProfileHero({
  profile,
  isOwnProfile,
  career,
  peakRating,
  statusStyle,
  fileInputRef,
  uploading,
  uploadError,
  photoWarning,
  setShowEdit,
  handleFileChange,
  handleRemoveAvatar,
  handlePhotoError,
}: {
  profile: UserProfile;
  isOwnProfile: boolean;
  career: Career;
  peakRating: number;
  statusStyle: StatusStyle;
  fileInputRef: RefObject<HTMLInputElement | null>;
  uploading: boolean;
  uploadError: string;
  photoWarning: string;
  setShowEdit: (show: boolean) => void;
  handleFileChange: (e: ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleRemoveAvatar: () => Promise<void>;
  handlePhotoError: () => void;
}) {
  const { t } = useTranslation();
  const lastDelta = career?.lastRatingDelta ?? 0;
  const lastDeltaLabel = `${lastDelta > 0 ? '+' : ''}${lastDelta}`;

  return (
    <>
                  {/* **1. STEAM PROFILE HERO HEADER (Avatar + Identity + ELO Citadel)** */}
                  <div
                    style={{
                      background:
                        'linear-gradient(180deg, rgb(var(--bg-card-rgb) / 0.95) 0%, rgb(var(--bg-panel-rgb) / 0.98) 100%)',
                      border: '1.5px solid rgb(var(--accent-cyan-rgb) / 0.35)',
                      boxShadow: '0 0 24px rgb(var(--accent-cyan-rgb) / 0.15)',
                      borderRadius: 8,
                      padding: '18px 24px',
                      display: 'grid',
                      gridTemplateColumns:
                        'minmax(320px, 1.35fr) minmax(200px, 1fr) minmax(200px, 1fr)',
                      gap: 16,
                      alignItems: 'center',
                      position: 'relative',
                      overflow: 'hidden',
                      flexShrink: 0,
                    }}
                  >
                    {/* Ambient Glow */}
                    <div
                      style={{
                        position: 'absolute',
                        top: -60,
                        right: -60,
                        width: 260,
                        height: 260,
                        borderRadius: '50%',
                        background:
                          'radial-gradient(circle, rgb(var(--accent-cyan-rgb) / 0.4) 0%, rgb(var(--shade-rgb) / 0) 70%)',
                        opacity: 0.25,
                        pointerEvents: 'none',
                      }}
                    />

                    {/* Col 1: Avatar + Callsign + Meta Info */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
                      {/* Large Avatar Capsule */}
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <div
                          style={{
                            padding: 4,
                            borderRadius: 8,
                            background:
                              'linear-gradient(135deg, var(--accent-pink), var(--accent-cyan))',
                            boxShadow: '0 0 20px rgb(var(--accent-cyan-rgb) / 0.4)',
                          }}
                        >
                          <UserAvatar
                            username={profile.username}
                            userId={profile.id}
                            hasAvatarPhoto={profile.hasAvatarPhoto}
                            avatarStyle={profile.avatarStyle}
                            onPhotoError={handlePhotoError}
                            size={95}
                            fallbackStyle={{
                              width: 95,
                              height: 95,
                              borderRadius: 6,
                              background: 'rgb(var(--bg-void-rgb) / 0.95)',
                              color: 'var(--accent-cyan)',
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: '2.3rem',
                              fontWeight: 900,
                              fontFamily: 'var(--font-display)',
                            }}
                          />
                        </div>

                        {/* Live Presence Beacon */}
                        <span
                          title={t(STATUS_KEYS[profile.status])}
                          style={{
                            position: 'absolute',
                            right: 3,
                            bottom: 3,
                            width: 15,
                            height: 15,
                            borderRadius: '50%',
                            background: statusStyle.color,
                            border: '2.5px solid rgb(var(--bg-primary-rgb))',
                            boxShadow: `0 0 8px ${statusStyle.color}`,
                          }}
                        />

                        {isOwnProfile && (
                          <div
                            onClick={() => {
                              if (uploading) return;
                              retroAudio.playUiBeep(640, 0.05);
                              fileInputRef.current?.click();
                            }}
                            style={{
                              position: 'absolute',
                              inset: 0,
                              borderRadius: 8,
                              background: 'rgba(5, 2, 18, 0.82)',
                              backdropFilter: 'blur(3px)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--accent-cyan)',
                              fontSize: '0.72rem',
                              fontWeight: 900,
                              fontFamily: 'var(--font-display)',
                              cursor: uploading ? 'not-allowed' : 'pointer',
                              opacity: 0,
                              transition: 'opacity 0.2s ease',
                              textAlign: 'center',
                              padding: 4,
                            }}
                            onMouseOver={(e) => (e.currentTarget.style.opacity = '1')}
                            onMouseOut={(e) => (e.currentTarget.style.opacity = '0')}
                          >
                            {uploading
                              ? t('profile.scanningAvatar')
                              : t('profile.changeAvatarOverlay')}
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/gif, image/webp"
                          ref={fileInputRef}
                          onChange={(e) => {
                            void handleFileChange(e);
                          }}
                          style={{ display: 'none' }}
                        />
                      </div>

                      {/* Pilot Identity Texts */}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '2.3rem',
                            fontWeight: 900,
                            color: 'var(--text-main)',
                            letterSpacing: '0.04em',
                            lineHeight: 1.05,
                            textShadow: '0 0 20px rgb(var(--accent-cyan-rgb) / 0.65)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {profile.displayName ?? profile.username}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            marginTop: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
                            style={{
                              color: statusStyle.color,
                              fontSize: '0.72rem',
                              fontFamily: 'var(--font-display)',
                              fontWeight: 900,
                              background: 'rgb(var(--shade-rgb) / 0.45)',
                              border: `1px solid ${statusStyle.color}`,
                              padding: '2px 7px',
                              borderRadius: 4,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            ● {t(STATUS_KEYS[profile.status]).toUpperCase()}
                          </span>
                          <span
                            style={{
                              color: 'var(--text-muted)',
                              fontSize: '0.68rem',
                              fontFamily: 'var(--font-display)',
                            }}
                          >
                            {t('profile.sinceDate', {
                              date: new Date(profile.createdAt).toLocaleDateString(),
                            })}
                          </span>
                        </div>

                        {/* Action Buttons */}
                        <div style={{ marginTop: 8 }}>
                          {isOwnProfile ? (
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                                width: '100%',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  gap: 6,
                                  alignItems: 'center',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <button
                                  className={RETRO_BTN}
                                  onClick={() => {
                                    retroAudio.playUiBeep(640, 0.05);
                                    fileInputRef.current?.click();
                                  }}
                                  style={{
                                    padding: '3px 9px',
                                    fontSize: '0.68rem',
                                    color: 'var(--accent-cyan)',
                                    borderColor: 'rgb(var(--accent-cyan-rgb) / 0.45)',
                                    fontFamily: 'var(--font-display)',
                                    borderRadius: 4,
                                  }}
                                >
                                  {t('profile.editAvatar')}
                                </button>
                                <button
                                  className={RETRO_BTN}
                                  onClick={() => {
                                    // warn, 360 on a triangle: entering a destructive
                                    // flow says so, and the 440 after `res.ok` stays the
                                    // confirmation, so a failed reset now says something.
                                    retroAudio.playUiBeep(360, 0.07, 'triangle');
                                    void handleRemoveAvatar();
                                  }}
                                  style={{
                                    padding: '3px 8px',
                                    fontSize: '0.68rem',
                                    color: 'var(--state-off)',
                                    borderColor: 'rgb(var(--state-off-rgb) / 0.45)',
                                    fontFamily: 'var(--font-display)',
                                    borderRadius: 4,
                                  }}
                                >
                                  {t('profile.resetAvatar')}
                                </button>
                                <button
                                  className={RETRO_BTN}
                                  onClick={() => {
                                    retroAudio.playUiBeep(640, 0.05);
                                    setShowEdit(true);
                                  }}
                                  style={{
                                    padding: '3px 9px',
                                    fontSize: '0.68rem',
                                    color: 'var(--accent-yellow)',
                                    borderColor: 'rgb(var(--accent-yellow-rgb) / 0.45)',
                                    fontFamily: 'var(--font-display)',
                                    borderRadius: 4,
                                  }}
                                >
                                  {t('profileExtra.editProfileBtn')}
                                </button>
                              </div>
                              {/* Message area: upload errors red, photo fallback
                                  amber. minHeight keeps the box steady for
                                  longer translated strings. */}
                              <div
                                style={{
                                  minHeight: 34,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'flex-end',
                                }}
                              >
                                {(uploadError || photoWarning) && (
                                  <span
                                    style={{
                                      color: uploadError
                                        ? 'var(--state-off)'
                                        : 'var(--accent-yellow)',
                                      fontSize: '0.66rem',
                                      fontFamily: 'var(--font-mono)',
                                      lineHeight: 1.45,
                                      whiteSpace: 'normal',
                                      wordBreak: 'break-word',
                                    }}
                                  >
                                    {uploadError || photoWarning}
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <button
                              className={RETRO_BTN}
                              onClick={() => {
                                retroAudio.playUiBeep(640, 0.04);
                                navigate('/profile');
                              }}
                              style={{
                                padding: '4px 11px',
                                fontSize: '0.72rem',
                                color: 'var(--accent-cyan)',
                                borderColor: 'rgb(var(--accent-cyan-rgb) / 0.45)',
                                fontFamily: 'var(--font-display)',
                                borderRadius: 4,
                              }}
                            >
                              {t('profile.returnToMyProfileBtn')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Col 2: Spacious Dedicated CURRENT ELO Citadel */}
                    <div
                      style={{
                        borderRadius: 10,
                        background:
                          'radial-gradient(circle at center, rgb(var(--accent-cyan-rgb) / 0.15) 0%, rgb(var(--bg-panel-rgb) / 0.95) 85%)',
                        border: '2px solid var(--accent-cyan)',
                        boxShadow:
                          '0 0 24px rgb(var(--accent-cyan-rgb) / 0.35), inset 0 0 16px rgb(var(--shade-rgb) / 0.7)',
                        padding: '14px 18px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--accent-cyan)',
                          fontFamily: 'var(--font-display)',
                          fontWeight: 900,
                          letterSpacing: '1.2px',
                        }}
                      >
                        {t('profile.currentCombatElo')}
                      </div>
                      <div
                        style={{
                          fontSize: '2.2rem',
                          fontWeight: 900,
                          color: 'var(--text-main)',
                          fontFamily: 'var(--font-display)',
                          margin: '3px 0 6px',
                          textShadow:
                            '0 0 18px rgb(var(--accent-cyan-rgb) / 0.6), 0 0 35px rgb(var(--accent-cyan-rgb) / 0.3)',
                          lineHeight: 1,
                          letterSpacing: '0.03em',
                        }}
                      >
                        {career?.rating ?? 0}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'center',
                          alignItems: 'center',
                          gap: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '11px',
                            fontWeight: 900,
                            color: 'var(--accent-cyan)',
                            background: 'rgb(var(--accent-cyan-rgb) / 0.12)',
                            border: '1px solid rgb(var(--accent-cyan-rgb) / 0.5)',
                            borderRadius: 4,
                            padding: '3px 12px',
                            letterSpacing: '1px',
                            fontFamily: 'var(--font-display)',
                          }}
                        >
                          {t('profile.currentElo')}
                        </div>
                        {lastDelta !== 0 && (
                          <div
                            title={t('profile.ratingDeltaHint')}
                            style={{
                              fontSize: '11px',
                              fontWeight: 900,
                              color: lastDelta > 0 ? 'var(--state-on)' : 'var(--state-off)',
                              background:
                                lastDelta > 0
                                  ? 'rgb(var(--state-on-rgb) / 0.12)'
                                  : 'rgb(var(--state-off-rgb) / 0.12)',
                              border: `1px solid ${
                                lastDelta > 0
                                  ? 'rgb(var(--state-on-rgb) / 0.5)'
                                  : 'rgb(var(--state-off-rgb) / 0.5)'
                              }`,
                              borderRadius: 4,
                              padding: '3px 10px',
                              letterSpacing: '1px',
                              fontFamily: 'var(--font-display)',
                            }}
                          >
                            {t('profile.ratingDeltaChip', { delta: lastDeltaLabel })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Col 3: Spacious Dedicated ALL-TIME PEAK ELO Citadel */}
                    <div
                      style={{
                        borderRadius: 10,
                        background:
                          'radial-gradient(circle at center, rgba(255, 215, 0, 0.15) 0%, rgb(var(--bg-panel-rgb) / 0.95) 85%)',
                        border: '2px solid #ffd700',
                        boxShadow:
                          '0 0 24px rgba(255, 215, 0, 0.35), inset 0 0 16px rgb(var(--shade-rgb) / 0.7)',
                        padding: '14px 18px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: '#ffd700',
                          fontFamily: 'var(--font-display)',
                          fontWeight: 900,
                          letterSpacing: '1.2px',
                        }}
                      >
                        {t('profile.allTimePeakRecord')}
                      </div>
                      <div
                        style={{
                          fontSize: '2.2rem',
                          fontWeight: 900,
                          color: '#ffd700',
                          fontFamily: 'var(--font-display)',
                          margin: '3px 0 6px',
                          textShadow:
                            '0 0 18px rgba(255, 215, 0, 0.6), 0 0 35px rgba(255, 215, 0, 0.3)',
                          lineHeight: 1,
                          letterSpacing: '0.03em',
                        }}
                      >
                        {peakRating}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        <div
                          style={{
                            fontSize: '11px',
                            fontWeight: 900,
                            color: '#ffd700',
                            background: 'rgba(255, 215, 0, 0.12)',
                            border: '1px solid rgba(255, 215, 0, 0.5)',
                            borderRadius: 4,
                            padding: '3px 12px',
                            letterSpacing: '1px',
                            fontFamily: 'var(--font-display)',
                          }}
                        >
                          {t('profile.peakRecord')}
                        </div>
                      </div>
                    </div>
                  </div>
    </>
  );
}
