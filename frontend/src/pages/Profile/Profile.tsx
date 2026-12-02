import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavDock } from '../../components/NavDock';
import { ProfileEditModal } from '../../components/ProfileEditModal';
import { useRoute } from '../../router';
import { useApp } from '../../store';
import { STATUS_STYLE } from '../../theme';
import {
  CRT_SCREEN,
  HERO_SECTION,
  HERO_TITLE,
  RETRO_WINDOW,
  WINDOW_HEADER,
  WINDOW_CONTROLS,
  WINDOW_BTN_MIN,
  WINDOW_BTN_MAX,
  WINDOW_BODY,
} from '../../styles/tw';
import { ACHIEVEMENTS_DEF } from './achievementDefs';
import { BlockedProfileCard } from './BlockedProfileCard';
import { CareerStatsStrip } from './CareerStatsStrip';
import { ProfileActivityTabs } from './ProfileActivityTabs';
import { ProfileFriendsSidebar } from './ProfileFriendsSidebar';
import { ProfileHero } from './ProfileHero';
import { useAvatarActions } from './useAvatarActions';
import { useProfileData } from './useProfileData';
import { useProfileUnblock } from './useProfileUnblock';
import { useUsernameCopy } from './useUsernameCopy';

export function Profile() {
  const { t } = useTranslation();
  const { query } = useRoute();
  const { user, setUser } = useApp();
  const username = query.get('u') ?? user?.username;
  const isOwnProfile = user?.username === username;

  // **CRT CONTROLS**
  // Read once at mount: the CRT look is a page-level choice, not a dock control.
  const [crtEnabled] = useState(() => localStorage.getItem('retro_crt') !== 'false');

  // The bell's destinations name the tab (22.7 item 3): `? tab=` is the initial value, and later
  // changes are followed in an effect because the bell is a portal — a second click while already
  // here changes only the query, not the page.
  const [mainTab, setMainTab] = useState<'history' | 'achievements'>(() =>
    query.get('tab') === 'achievements' ? 'achievements' : 'history',
  );
  const tab = query.get('tab');
  const wantedTab = tab === 'achievements' || tab === 'history' ? tab : null;
  const [seenTab, setSeenTab] = useState(wantedTab);
  if (wantedTab !== seenTab) {
    // Adjusted during render rather than in an effect, so the page never paints the
    // old tab for a frame on the way to the new destination.
    setSeenTab(wantedTab);
    if (wantedTab) setMainTab(wantedTab);
  }

  const [showEdit, setShowEdit] = useState(false);

  const {
    profile,
    setProfile,
    refreshProfile,
    bumpAvatar,
    gamesData,
    gamesLoading,
    friendsData,
    getAchievementReport,
    loading,
    hasMoreMatches,
    loadMoreMatches,
  } = useProfileData({ username, isOwnProfile });

  const {
    fileInputRef,
    uploading,
    uploadError,
    photoWarning,
    handleFileChange,
    handleRemoveAvatar,
    handlePhotoError,
  } = useAvatarActions({ t, user, setUser, profile, setProfile, bumpAvatar });

  const { unblocking, handleUnblock } = useProfileUnblock({
    profile,
    onUnblocked: refreshProfile,
  });

  // The window header line is the handle's copy target (`… [COPY]`), the same
  // shape the PvP waiting room gives its room code.
  const { copied: usernameCopied, copyUsername: copyUsernameToClipboard } = useUsernameCopy(
    profile?.username ?? '',
  );

  // A block between the viewer and this player: the payload carries the identity
  // and avatar only, so nothing below may read a stat or `status`.
  const isBlockedView =
    profile?.visibility === 'blocked-by-you' || profile?.visibility === 'blocked-by-them';

  // The career row, or null when the viewer may not see stats (a blocked pair) or
  // the payload predates the split. Every stat below reads it, never the account.
  const career = profile && !isBlockedView ? (profile.stats ?? null) : null;
  const totalGames = career ? career.gamesPlayed : 0;
  const winRate = career && totalGames > 0 ? Math.round((career.wins / totalGames) * 100) : 0;
  const statusStyle =
    profile && !isBlockedView ? STATUS_STYLE[profile.status] : STATUS_STYLE.offline;
  const peakRating = career ? career.highestRating || career.rating : 1200;

  const unlockedCount = ACHIEVEMENTS_DEF.filter(
    (a) => getAchievementReport(a.key)?.unlocked === true,
  ).length;
  const totalAchievements = ACHIEVEMENTS_DEF.length;
  const achievementPercent = Math.round((unlockedCount / totalAchievements) * 100);

  // Degraded render: the three collateral reads were skipped, so this branch is
  // the only one that may paint anything for a blocked pair. `!loading` keeps a
  // stale card from flashing while a different username is being fetched.
  if (profile && isBlockedView && !loading) {
    return (
      <BlockedProfileCard
        profile={profile}
        crtEnabled={crtEnabled}
        unblocking={unblocking}
        onUnblock={() => void handleUnblock()}
      />
    );
  }

  return (
    <>
      {/* CRT Monitor Overlay FX Container */}
      <div className={`${CRT_SCREEN} crt-screen ${crtEnabled ? 'relative' : ''}`} id="crtScreen">
        {/* Dynamic Full-Width Seated Sidebar & Content Layout Container */}
        <div className="page-fit-shell relative z-10 box-border flex min-h-screen w-full flex-row items-start justify-center gap-7 px-6 py-8">
          {/* Left-Seated Navigation Dock */}
          <NavDock activeRoute="/profile" />

          {/* Main Content Flow */}
          <div
            className="page-fit-column sticky top-8 w-full min-w-0 flex-1"
            style={{ margin: 0, padding: 0 }}
          >
            {/* One-shot notice after an emailed email-change link is redeemed. */}
            {query.get('emailChanged') === '1' && (
              <div
                style={{
                  marginBottom: 12,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--accent-cyan)',
                  color: 'var(--accent-cyan)',
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.82rem',
                  textAlign: 'center',
                }}
              >
                {t('profileEdit.emailChangedNotice')}
              </div>
            )}
            {query.get('error') === 'email-taken' && (
              <div
                style={{
                  marginBottom: 12,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--state-off)',
                  color: 'var(--state-off)',
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.82rem',
                  textAlign: 'center',
                }}
              >
                {t('profileEdit.emailTaken')}
              </div>
            )}
            {/* Top Hero Banner */}
            <header
              className={HERO_SECTION}
              style={{ marginTop: 0, padding: '16px 0 18px', marginBottom: 12, flexShrink: 0 }}
            >
              <h1
                className={HERO_TITLE}
                style={{ fontSize: '1.45rem', margin: 0, letterSpacing: '1.5px' }}
              >
                {t('profile.heroTitle')}
              </h1>
            </header>

            {loading ? (
              <div
                style={{
                  flex: 1,
                  display: 'grid',
                  placeItems: 'center',
                  color: 'var(--accent-yellow)',
                  fontSize: '1rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.04em',
                }}
              >
                {t('profile.initTelemetry')}
              </div>
            ) : !profile ? (
              <div
                style={{
                  flex: 1,
                  display: 'grid',
                  placeItems: 'center',
                  color: 'var(--state-off)',
                  fontSize: '1rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.04em',
                }}
              >
                {t('profile.playerNotFoundArchives', { username })}
              </div>
            ) : (
              // Full-Width Unified Retro Window Container
              <section
                className={RETRO_WINDOW}
                style={{
                  width: '100%',
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  minHeight: 0,
                }}
              >
                {/* Window Header */}
                <div
                  className={WINDOW_HEADER}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 18px',
                    fontSize: 'calc(0.85rem + 2pt)',
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      minWidth: 0,
                      fontWeight: 'bold',
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.04em',
                    }}
                  >
                    <span
                      style={{
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t('profile.windowHeader', {
                        name: (profile.displayName ?? profile.username).toUpperCase(),
                        username: profile.username,
                      })}
                    </span>
                    {/* The handle ends the header line as a `[COPY]` badge — the
                        shape the PvP badge gives `// ROOM: {{code}} [COPY]`.
                        Worth a control of its own because the handle is the
                        immutable identifier while the display name is not. */}
                    <button
                      type="button"
                      onClick={copyUsernameToClipboard}
                      title={t('profile.copyUsernameTooltip')}
                      style={{
                        flexShrink: 0,
                        margin: 0,
                        padding: '1px 6px',
                        background: 'rgb(var(--shade-rgb) / 0.45)',
                        border: '1px solid rgb(var(--accent-cyan-rgb) / 0.45)',
                        borderRadius: 4,
                        cursor: 'pointer',
                        color: usernameCopied ? 'var(--state-on)' : 'var(--accent-cyan)',
                        font: 'inherit',
                        letterSpacing: 'inherit',
                      }}
                    >
                      [{usernameCopied ? t('profile.usernameCopiedOk') : t('profile.usernameCopy')}]
                    </button>
                  </div>
                  <div
                    className={WINDOW_CONTROLS}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
                  >
                    <span className={WINDOW_BTN_MIN} />
                    <span className={WINDOW_BTN_MAX} />
                  </div>
                </div>

                {/* Fixed Viewport Window Body (No Page Scroll) */}
                <div
                  className={WINDOW_BODY}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    padding: '14px 20px 16px',
                    flex: 1,
                    overflow: 'hidden',
                    minHeight: 0,
                  }}
                >
                  <ProfileHero
                    profile={profile}
                    isOwnProfile={isOwnProfile}
                    career={career}
                    peakRating={peakRating}
                    statusStyle={statusStyle}
                    fileInputRef={fileInputRef}
                    uploading={uploading}
                    uploadError={uploadError}
                    photoWarning={photoWarning}
                    setShowEdit={setShowEdit}
                    handleFileChange={handleFileChange}
                    handleRemoveAvatar={handleRemoveAvatar}
                    handlePhotoError={handlePhotoError}
                  />

                  <CareerStatsStrip career={career} totalGames={totalGames} winRate={winRate} />

                  {/* **3. STEAM 2-COLUMN SHOWCASE (Main Left Tabs + Sidebar Right)** */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 2.2fr) minmax(310px, 1fr)',
                      gap: 14,
                      flex: 1,
                      minHeight: 0,
                    }}
                  >
                    <ProfileActivityTabs
                      mainTab={mainTab}
                      setMainTab={setMainTab}
                      gamesData={gamesData}
                      gamesLoading={gamesLoading}
                      hasMoreMatches={hasMoreMatches}
                      loadMoreMatches={loadMoreMatches}
                      getAchievementReport={getAchievementReport}
                      unlockedCount={unlockedCount}
                      totalAchievements={totalAchievements}
                      achievementPercent={achievementPercent}
                    />

                    <ProfileFriendsSidebar
                      friendsData={friendsData}
                      isOwnProfile={isOwnProfile}
                    />
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {showEdit && (
        <ProfileEditModal
          onClose={() => {
            setShowEdit(false);
            // The edit modal updates the store (`setUser`); refetch this page's
            // public-profile payload so the header/display name reflects the change.
            refreshProfile();
          }}
        />
      )}
    </>
  );
}
