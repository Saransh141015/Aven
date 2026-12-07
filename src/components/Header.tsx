import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ScreenTab, UserProfile } from '../types';

interface HeaderProps {
  currentTab: ScreenTab;
  onOpenChat: () => void;
  onOpenTelemetry: () => void;
  onOpenProfile: () => void;
  isChatOpen: boolean;
  userProfile: UserProfile | null;
  authUser: User | null;
  isSigningIn?: boolean;
  onGoogleSignIn: () => void | Promise<void>;
  hasQuotaBanner?: boolean;
}

const TAB_LABELS: Record<ScreenTab, string> = {
  image: 'Images',
  research: 'Research',
  atmosphere: 'Weather',
  voyage: 'Travel',
};

const GoogleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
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

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onOpenChat,
  onOpenTelemetry,
  onOpenProfile,
  isChatOpen,
  userProfile,
  authUser,
  isSigningIn = false,
  onGoogleSignIn,
  hasQuotaBanner = false,
}) => {
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [authUser?.photoURL]);

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 0 || !parts[0]) return 'A';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  const displayName = userProfile?.name || authUser?.displayName || authUser?.email || 'Account';

  return (
    <header
      className={`fixed inset-x-0 z-40 bg-surface/95 backdrop-blur-md pt-safe border-b border-outline-variant transition-all ${
        hasQuotaBanner ? 'top-10' : 'top-0'
      }`}
    >
      <div className="h-16 px-4 flex items-center justify-between max-w-7xl mx-auto">
        {/* Brand & Active Section */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary-container flex items-center justify-center text-primary font-headline-md font-semibold text-base">
            A
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-headline-md text-[19px] leading-none text-black font-normal">
                Aven
              </span>
              <span className="text-outline-variant text-sm">/</span>
              <span className="font-body-md text-[15px] text-primary font-medium">
                {TAB_LABELS[currentTab]}
              </span>
            </div>
            <span className="font-body-sm text-[11px] text-black/60 leading-tight">
              Quiet Personal Workspace
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Workspace Overview Button */}
          <button
            onClick={onOpenTelemetry}
            aria-label="Workspace Overview"
            title="Workspace Overview"
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-surface-container-low text-black/75 hover:text-black hover:bg-surface-container transition-all active:scale-95 border border-outline-variant"
          >
            <span className="material-symbols-outlined text-[19px]">tune</span>
          </button>

          {/* Quick Chat Drawer Launcher */}
          <button
            onClick={onOpenChat}
            aria-label="Open Aven Chat"
            title="Open Aven Chat"
            className={`h-9 px-3 flex items-center gap-1.5 rounded-xl transition-all active:scale-95 border text-xs font-medium ${
              isChatOpen
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-low text-primary hover:bg-primary-container/60 border-outline-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">chat_bubble_outline</span>
            <span className="hidden sm:inline">Chat</span>
          </button>

          {/* Google Sign-In / Signed-In Account Selector */}
          {authUser ? (
            <button
              onClick={onOpenProfile}
              aria-label="Google Account"
              title={`${authUser.email || displayName} — Manage Google account`}
              className="h-9 pl-1.5 pr-2.5 rounded-full bg-surface hover:bg-surface-container-low text-black flex items-center gap-2 transition-all active:scale-95 text-xs font-medium border border-outline-variant"
            >
              {authUser.photoURL && !avatarError ? (
                <img
                  src={authUser.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-6 h-6 rounded-full object-cover border border-outline-variant shrink-0"
                />
              ) : (
                <span
                  className="w-6 h-6 rounded-full text-white flex items-center justify-center text-[11px] font-semibold shrink-0"
                  style={{ backgroundColor: userProfile?.avatarColor || '#244f46' }}
                >
                  {getInitials(displayName)}
                </span>
              )}
              <span className="hidden md:inline font-medium text-[12px] max-w-[110px] truncate text-black">
                {displayName}
              </span>
              <span className="material-symbols-outlined text-[16px] text-black/60">
                arrow_drop_down
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={isSigningIn}
              aria-label="Sign in with Google"
              title="Sign in with Google"
              className="h-9 px-3 rounded-xl bg-surface hover:bg-surface-container-low text-black flex items-center gap-2 transition-all active:scale-95 text-xs font-semibold border border-outline-variant hover:border-primary/50 disabled:opacity-60"
            >
              <GoogleLogoIcon className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">
                {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
              </span>
              <span className="sm:hidden">
                {isSigningIn ? '...' : 'Sign in'}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
