import { useState } from 'react';
import { fetchWithCsrf } from '../../api';
import { retroAudio } from '../../utils/audio';
import type { UserProfile } from './profileTypes';

export function useProfileUnblock({
  profile,
  onUnblocked,
}: {
  profile: UserProfile | null;
  onUnblocked: () => void;
}) {
  const [unblocking, setUnblocking] = useState(false);

  // Lift our own block from the degraded card, then refetch: the next read
  // comes back `full` (or `blocked-by-them` when they hold a block too, which
  // just swaps the copy for the "you have been blocked" line).
  const handleUnblock = async () => {
    if (!profile) return;
    setUnblocking(true);
    try {
      const res = await fetchWithCsrf(`/api/friends/unblock/${profile.id}`, {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        retroAudio.playUiBeep(660, 0.05);
        onUnblocked();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setUnblocking(false);
    }
  };

  return { unblocking, handleUnblock };
}
