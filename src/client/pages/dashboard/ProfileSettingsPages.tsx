import { Camera, CheckCircle2, Trash2, Upload } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { UserAvatar } from '../../components/UserAvatar.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';

const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_CLIENT_AVATAR_BYTES = 2 * 1024 * 1024;

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [homeCity, setHomeCity] = useState(user?.homeCity || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // User-only Profile Picture state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSuccess, setAvatarSuccess] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAvatarError(null);
    setAvatarSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      setAvatarError('Please choose a JPG, JPEG, PNG, or WebP image.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_CLIENT_AVATAR_BYTES) {
      setAvatarError('Image must be 2 MB or smaller.');
      e.target.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleUploadAvatar = async () => {
    if (!selectedFile) return;
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarSuccess(null);
    try {
      const formData = new FormData();
      formData.append('avatar', selectedFile);
      const res = await apiRequest<{ user: any; message: string }>('/api/auth/profile/avatar', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      setUser(res.user);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setAvatarSuccess(res.message);
    } catch (err: any) {
      setAvatarError(err?.message || 'Unable to upload profile picture.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarSuccess(null);
    try {
      const res = await apiRequest<{ user: any; message: string }>('/api/auth/profile/avatar', {
        method: 'DELETE',
      });
      setUser(res.user);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setAvatarSuccess(res.message);
    } catch (err: any) {
      setAvatarError(err?.message || 'Unable to remove profile picture.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const clearPendingSelection = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(null);
    setError(null);
    try {
      const res = await apiRequest<{ user: any; message: string }>('/api/auth/profile', {
        method: 'PATCH',
        body: { fullName, phone, homeCity, bio },
      });
      setUser(res.user);
      setSuccess(res.message);
    } catch (err: any) {
      setError(err?.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Profile">
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Traveler Profile</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Keep your contact information and default home city up to date.
          </p>
        </div>

        {/* User-Only Profile Picture Management (Strictly hidden for Admin / Super Admin) */}
        {user?.role === 'USER' && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Profile Picture</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a JPG, JPEG, PNG, or WebP photo (max 2 MB). EXIF metadata is stripped automatically.
              </p>
            </div>

            {avatarSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{avatarSuccess}</span>
              </div>
            )}
            {avatarError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {avatarError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <UserAvatar
                src={previewUrl || user.avatarUrl}
                name={user.fullName}
                size="xl"
              />

              <div className="flex-1 space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={handleSelectAvatar}
                  className="hidden"
                  id="user-avatar-file-input"
                />

                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    htmlFor="user-avatar-file-input"
                    className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-[#064E3B] border border-[#064E3B] hover:bg-emerald-50 min-h-[40px]"
                  >
                    <Camera className="w-4 h-4" />
                    <span>
                      {user.avatarUrl ? 'Replace Picture' : 'Upload Profile Picture'}
                    </span>
                  </label>

                  {selectedFile && (
                    <>
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={handleUploadAvatar}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50 min-h-[40px]"
                      >
                        <Upload className="w-4 h-4" />
                        <span>{avatarBusy ? 'Uploading...' : 'Save Selected Photo'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={clearPendingSelection}
                        className="px-3 py-2.5 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 min-h-[40px]"
                      >
                        Cancel
                      </button>
                    </>
                  )}

                  {user.avatarUrl && !selectedFile && (
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={handleRemoveAvatar}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50 min-h-[40px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{avatarBusy ? 'Removing...' : 'Remove Picture'}</span>
                    </button>
                  )}
                </div>

                {selectedFile && (
                  <p className="text-xs text-slate-600">
                    Previewing <span className="font-mono">{selectedFile.name}</span> — click{' '}
                    <strong>Save Selected Photo</strong> to upload.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          {success && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>{success}</span>
            </div>
          )}
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+880 17XX-XXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Home City</label>
                <input
                  type="text"
                  value={homeCity}
                  onChange={(e) => setHomeCity(e.target.value)}
                  placeholder="Dhaka"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Travel Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}

export function SettingsPage() {
  const { user, emailVerificationRequired } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess(null);
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setSuccess(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err?.message || 'Unable to change password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Account Settings">
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Account Settings</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Review verification status and update your account password.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2 text-sm">
          <div className="font-semibold text-slate-900">Account Status</div>
          <div className="text-slate-600">
            Email: <span className="font-medium text-slate-900">{user?.email}</span> · Verification:{' '}
            {user?.emailVerified ? (
              <span className="font-semibold text-emerald-700">Verified</span>
            ) : !emailVerificationRequired ? (
              <span className="font-semibold text-slate-700">Disabled (Local Dev)</span>
            ) : (
              <span className="font-semibold text-amber-700">Pending</span>
            )}{' '}
            · Role: <span className="font-mono text-xs">{user?.role}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <h2 className="text-base font-bold text-slate-900">Change Password</h2>
          {success && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              {success}
            </div>
          )}
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#064E3B] hover:bg-[#065F46] disabled:opacity-50"
            >
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
