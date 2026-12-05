import { useEffect, useState } from 'react';
import { applyAvatarChange } from '../../avatarCache';
import {
  HISTORY_PAGE_SIZE,
  type AchievementReport,
  type AchievementsResponse,
  type Friend,
  type MatchHistory,
  type UserProfile,
} from './profileTypes';

export function useProfileData({
  username,
  isOwnProfile,
}: {
  username: string | undefined;
  isOwnProfile: boolean;
}) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [gamesData, setGamesData] = useState<MatchHistory | null>(null);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [friendsData, setFriendsData] = useState<Friend[] | null>(null);
  const [achievements, setAchievements] = useState<AchievementsResponse>({});
  const [loading, setLoading] = useState(true);
  const [avatarBuster, setAvatarBuster] = useState(Date.now());
  // Bump to refetch the profile after the edit modal saves/closes.
  const [profileRefresh, setProfileRefresh] = useState(0);

  // The backend only returns entries for achievements the user has touched, so
  // a missing key must read as "no report yet" even though the map type is dense.
  const getAchievementReport = (key: string): AchievementReport | undefined => achievements[key];
  const refreshProfile = () => setProfileRefresh((n) => n + 1);
  const bumpAvatar = () => setAvatarBuster(Date.now());

  useEffect(() => {
    if (!username) return;
    let cancelled = false;
    setLoading(true);

    // Profile first: `visibility` decides whether the three collateral reads are
    // allowed at all. They are skipped (not sent and failed) for a blocked pair.
    const loadProfile = async () => {
      try {
        const res = await fetch(`/api/user/${username}`, { credentials: 'include' });
        const data: UserProfile | null = res.ok ? await res.json() : null;
        if (cancelled) return;
        setProfile(data);
        setLoading(false);

        if (!data || (data.visibility && data.visibility !== 'full')) {
          setGamesData(null);
          setAchievements({});
          setFriendsData(null);
          return;
        }

        // The server's stamp is the real `?v=`: applying it here means the first
        // paint revalidates the photo instead of reusing a cached byte-identical
        // URL. No stamp from the server = no override, so nothing is minted.
        if (typeof data.avatarV === 'number') {
          applyAvatarChange(data.id, {
            has: data.hasAvatarPhoto,
            style: data.avatarStyle,
            v: data.avatarV,
          });
        }

        // One page at a time: the backend keeps the newest 50 rows per player and
        // returns `pagination`, which is what "load more" walks.
        fetch(`/api/user/${username}/games?page=1&limit=${HISTORY_PAGE_SIZE}`, {
          credentials: 'include',
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((games) => {
            if (!cancelled) setGamesData(games);
          })
          .catch(() => {
            if (!cancelled) setGamesData(null);
          });

        const achUrl = `/api/achievements?username=${encodeURIComponent(username)}`;
        fetch(achUrl, { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data2) => {
            if (!cancelled && data2) setAchievements(data2);
          })
          .catch(() => {
            if (!cancelled) setAchievements({});
          });

        const friendsUrl = `/api/friends?username=${encodeURIComponent(username)}`;
        fetch(friendsUrl, { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data2) => {
            if (!cancelled && data2) {
              const list = Array.isArray(data2) ? data2 : (data2?.friends ?? []);
              const sorted = [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
              setFriendsData(sorted);
            }
          })
          .catch(() => {
            if (!cancelled) setFriendsData([]);
          });
      } catch {
        if (!cancelled) {
          setProfile(null);
          setLoading(false);
        }
      }
    };

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, [username, avatarBuster, isOwnProfile, profileRefresh]);

  const hasMoreMatches = gamesData
    ? gamesData.pagination.page < gamesData.pagination.totalPages
    : false;

  // Append the next page. The list is the server's order (newest first), so the rows
  // are concatenated rather than merged, and `pagination` moves to the page just
  // fetched so a second click continues from there.
  const loadMoreMatches = () => {
    if (!username || !gamesData || gamesLoading || !hasMoreMatches) return;
    const next = gamesData.pagination.page + 1;
    setGamesLoading(true);
    fetch(`/api/user/${username}/games?page=${next}&limit=${HISTORY_PAGE_SIZE}`, {
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((page: MatchHistory | null) => {
        if (!page) return;
        setGamesData((prev) =>
          prev ? { games: [...prev.games, ...page.games], pagination: page.pagination } : page,
        );
      })
      .catch(() => {})
      .finally(() => setGamesLoading(false));
  };

  return {
    profile,
    setProfile,
    refreshProfile,
    avatarBuster,
    bumpAvatar,
    gamesData,
    gamesLoading,
    friendsData,
    achievements,
    getAchievementReport,
    loading,
    hasMoreMatches,
    loadMoreMatches,
  };
}
