import { useRef, useState } from 'react';
import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import type { TFunction } from 'i18next';
import { applyAvatarChange } from '../../avatarCache';
import { fetchWithCsrf, translateErrorCode } from '../../api';
import type { AuthUser } from '../../store';
import { retroAudio } from '../../utils/audio';
import type { UserProfile } from './profileTypes';

export function useAvatarActions({
  t,
  user,
  setUser,
  profile,
  setProfile,
  bumpAvatar,
}: {
  t: TFunction;
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
  profile: UserProfile | null;
  setProfile: Dispatch<SetStateAction<UserProfile | null>>;
  bumpAvatar: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [photoWarning, setPhotoWarning] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setUploadError(t('profile.fileSizeError'));
      return;
    }

    const allowedTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setUploadError(t('profile.fileTypeError'));
      return;
    }

    setUploading(true);
    setUploadError('');
    setPhotoWarning('');
    const formData = new FormData();
    formData.append('avatar', file);

    try {
      const res = await fetchWithCsrf('/api/user/avatar', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });
      if (!res.ok) {
        const err: { code?: string; message?: string } | null = await res.json().catch(() => null);
        if (err?.message) console.error('[avatar]', err.message);
        setUploadError(translateErrorCode(err?.code) ?? t('profile.uploadFailed'));
      } else {
        retroAudio.playUiBeep(880, 0.06);
        if (user) setUser({ ...user, hasAvatarPhoto: true });
        if (profile) setProfile({ ...profile, hasAvatarPhoto: true });
        // Update the shared avatar store directly rather than waiting for the SSE
        // echo, so our own upload shows even while the stream is reconnecting.
        if (user) applyAvatarChange(user.id, { has: true, style: profile?.avatarStyle });
        bumpAvatar();
      }
    } catch {
      setUploadError(t('profile.uploadErrorGeneric'));
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      const res = await fetchWithCsrf('/api/user/avatar', {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        retroAudio.playUiBeep(440, 0.06);
        // Fall back to the generated (pre-upload) avatar everywhere
        if (user) setUser({ ...user, hasAvatarPhoto: false });
        if (profile) setProfile({ ...profile, hasAvatarPhoto: false });
        if (user) applyAvatarChange(user.id, { has: false, style: profile?.avatarStyle });
        bumpAvatar();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handlePhotoError = () => setPhotoWarning(t('profile.photoLoadError'));

  return {
    fileInputRef,
    uploading,
    uploadError,
    photoWarning,
    handleFileChange,
    handleRemoveAvatar,
    handlePhotoError,
  };
}
