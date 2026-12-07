import React, { useState, useEffect } from 'react';
import type { User } from 'firebase/auth';
import { UserProfile } from '../types';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile | null;
  onUpdateProfile: (updatedProfile: UserProfile) => void | Promise<void>;
  authUser: User | null;
  isAuthLoading?: boolean;
  isSigningIn?: boolean;
  authError?: string | null;
  isSyncingCloud?: boolean;
  onGoogleSignIn: () => void | Promise<void>;
  onGoogleSignOut: () => void | Promise<void>;
}

const ROLE_OPTIONS = [
  'Personal',
  'Studio Member',
  'Traveler',
  'Researcher',
];

const GoogleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45c-.29 1.48-1.14 2.73-2.4 3.58v3h3.88c2.27-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96z"
    />
  </svg>
);

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  userProfile,
  onUpdateProfile,
  authUser,
  isAuthLoading = false,
  isSigningIn = false,
  authError = null,
  isSyncingCloud = false,
  onGoogleSignIn,
  onGoogleSignOut,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [googleAvatarError, setGoogleAvatarError] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const activeProfile: UserProfile = userProfile || {
    id: 'acc-prime',
    name: authUser?.displayName || authUser?.email?.split('@')[0] || 'Aven User',
    callsign: 'HOME',
    baseLocation: 'Malibu, CA',
    clearanceLevel: 'Personal',
    avatarColor: '#244f46',
  };

  const [editForm, setEditForm] = useState<UserProfile>(activeProfile);

  useEffect(() => {
    setGoogleAvatarError(false);
  }, [authUser?.photoURL]);

  useEffect(() => {
    if (isOpen && userProfile) {
      setEditForm(userProfile);
    }
  }, [isOpen, userProfile]);

  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false);
      setFeedbackMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 0 || !parts[0]) return 'A';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = editForm.name.trim();
    if (!cleanedName) return;

    await onUpdateProfile({
      ...editForm,
      name: cleanedName,
      callsign: editForm.callsign.trim() || 'HOME',
      baseLocation: editForm.baseLocation.trim() || 'Malibu, CA',
    });
    setFeedbackMsg('Saved to your Google account.');
    setIsEditing(false);
    setTimeout(() => setFeedbackMsg(null), 2500);
  };

  const editRoleChoices = ROLE_OPTIONS.includes(editForm.clearanceLevel)
    ? ROLE_OPTIONS
    : [editForm.clearanceLevel, ...ROLE_OPTIONS];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-surface border border-outline-variant rounded-2xl shadow-xl relative flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-5 py-4 bg-surface-container-low border-b border-outline-variant">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary text-[22px]">
              account_circle
            </span>
            <div>
              <h3 className="font-headline-md text-xl text-black font-normal">
                {authUser ? 'Google Account' : 'Sign in with Google'}
              </h3>
              <p className="font-body-sm text-xs text-black/70">
                {authUser
                  ? 'Manage your Google account and home city'
                  : 'Sign in with your Google account to continue'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-black/60 hover:text-black hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Feedback Alert Bar */}
        {feedbackMsg && (
          <div className="px-5 py-2.5 bg-primary-container/60 border-b border-outline-variant text-primary font-body-sm text-xs flex items-center gap-2 animate-in fade-in">
            <span className="material-symbols-outlined text-[16px]">check_circle</span>
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 no-scrollbar">
          {!authUser ? (
            /* GOOGLE SIGN-IN ONLY */
            <div className="rounded-2xl bg-surface-container-low border border-outline-variant p-6 sm:p-8 flex flex-col items-center text-center space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-primary-container flex items-center justify-center text-primary font-headline-md text-xl font-semibold">
                A
              </div>

              <div className="space-y-2 max-w-md">
                <h4 className="font-headline-md text-xl text-black font-normal">
                  Sign in with Google
                </h4>
                <p className="font-body-sm text-xs sm:text-sm text-black/70 leading-relaxed">
                  Connect your Google account so your profile and home city for local Weather and Travel maps stay saved across sessions.
                </p>
              </div>

              {authError && (
                <div className="w-full max-w-md px-4 py-3 rounded-xl bg-error/10 border border-error/30 text-error text-xs text-left space-y-2">
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
                      info
                    </span>
                    <span>{authError}</span>
                  </div>
                  {typeof window !== 'undefined' && window.self !== window.top && (
                    <div className="pl-6">
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline text-primary hover:opacity-80"
                      >
                        <span>Open Aven in a new tab to sign in</span>
                        <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                      </a>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={isSigningIn}
                onClick={onGoogleSignIn}
                className="w-full max-w-xs py-3 px-5 rounded-xl bg-surface hover:bg-surface-container text-black text-sm font-semibold border border-outline-variant hover:border-primary/50 shadow-xs transition-all active:scale-95 flex items-center justify-center gap-3 disabled:opacity-60"
              >
                <GoogleLogoIcon className="w-5 h-5 shrink-0" />
                <span>
                  {isSigningIn ? 'Signing in with Google...' : 'Continue with Google'}
                </span>
              </button>

              {isAuthLoading && !isSigningIn && (
                <p className="font-body-sm text-[11px] text-black/55">
                  Checking session...
                </p>
              )}
            </div>
          ) : (
            /* SIGNED-IN GOOGLE ACCOUNT & PREFERENCES */
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-surface-container-low border border-outline-variant">
                <div className="flex items-center gap-3 min-w-0">
                  {authUser.photoURL && !googleAvatarError ? (
                    <img
                      src={authUser.photoURL}
                      alt={authUser.displayName || 'Google Account'}
                      referrerPolicy="no-referrer"
                      onError={() => setGoogleAvatarError(true)}
                      className="w-11 h-11 rounded-full object-cover border border-outline-variant shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center font-semibold text-sm shrink-0">
                      {getInitials(authUser.displayName || authUser.email || 'A')}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-body-sm text-sm font-semibold text-black truncate">
                        {authUser.displayName || activeProfile.name}
                      </span>
                      <span className="font-body-sm text-[10px] font-medium text-primary bg-primary-container px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                        Google Signed In
                      </span>
                    </div>
                    <div className="font-body-sm text-xs text-black/65 truncate mt-0.5">
                      {isSyncingCloud ? 'Syncing account...' : authUser.email}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={onGoogleSignIn}
                    className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-container text-black text-xs font-medium border border-outline-variant transition-colors disabled:opacity-60"
                  >
                    Switch Google
                  </button>
                  <button
                    type="button"
                    onClick={onGoogleSignOut}
                    className="px-3 py-1.5 rounded-lg bg-surface hover:bg-surface-container text-black text-xs font-medium border border-outline-variant transition-colors"
                  >
                    Sign Out
                  </button>
                </div>
              </div>

              {isEditing ? (
                <form onSubmit={handleEditSubmit} className="space-y-3.5 rounded-2xl bg-surface-container-low p-4 sm:p-5 border border-outline-variant animate-in fade-in">
                  <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                    <h4 className="font-headline-sm text-base text-black font-semibold">
                      Edit Preferences
                    </h4>
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="text-xs text-primary hover:underline font-medium"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="font-body-sm text-xs font-medium text-black">
                      Display Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      className="w-full bg-surface text-black px-3 py-2.5 rounded-xl text-sm border border-outline-variant focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-body-sm text-xs font-medium text-black">
                        Home City (Weather &amp; Travel)
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={editForm.baseLocation}
                        onChange={(e) =>
                          setEditForm({ ...editForm, baseLocation: e.target.value })
                        }
                        placeholder="e.g. Malibu, CA"
                        className="w-full bg-surface text-black px-3 py-2.5 rounded-xl text-sm border border-outline-variant focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-body-sm text-xs font-medium text-black">
                        Role
                      </label>
                      <select
                        value={editForm.clearanceLevel}
                        onChange={(e) =>
                          setEditForm({ ...editForm, clearanceLevel: e.target.value })
                        }
                        className="w-full bg-surface text-black px-3 py-2.5 rounded-xl text-sm border border-outline-variant focus:border-primary focus:outline-none"
                      >
                        {editRoleChoices.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 active:scale-95 transition-all"
                    >
                      Save to Google Account
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-2xl bg-surface-container-low p-4 sm:p-5 border border-outline-variant space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="font-headline-sm text-base text-black font-semibold">
                        Workspace Preferences
                      </h4>
                      <p className="font-body-sm text-xs text-black/65">
                        Synced to your Google account across devices
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditForm(activeProfile);
                        setIsEditing(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-container text-black text-xs font-medium flex items-center gap-1.5 border border-outline-variant transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="flex flex-col p-2.5 rounded-xl bg-surface border border-outline-variant">
                      <span className="font-body-sm text-[11px] text-black/60">Name</span>
                      <span className="font-body-sm text-xs text-black font-semibold mt-0.5 truncate">
                        {activeProfile.name}
                      </span>
                    </div>
                    <div className="flex flex-col p-2.5 rounded-xl bg-surface border border-outline-variant">
                      <span className="font-body-sm text-[11px] text-black/60">Home City</span>
                      <span className="font-body-sm text-xs text-black font-semibold mt-0.5 truncate">
                        {activeProfile.baseLocation}
                      </span>
                    </div>
                    <div className="flex flex-col p-2.5 rounded-xl bg-surface border border-outline-variant">
                      <span className="font-body-sm text-[11px] text-black/60">Role</span>
                      <span className="font-body-sm text-xs text-secondary font-semibold mt-0.5 truncate">
                        {activeProfile.clearanceLevel}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 bg-surface-container-low border-t border-outline-variant flex items-center justify-between">
          <span className="font-body-sm text-xs text-black/60">
            {authUser ? 'Saved to your Google account' : 'Google Sign-In required to save settings'}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-surface hover:bg-surface-container text-black text-xs font-semibold transition-colors border border-outline-variant"
          >
            {authUser ? 'Done' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
