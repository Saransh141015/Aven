import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ScreenTab, UserProfile } from './types';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { ImageScreen } from './components/screens/ImageScreen';
import { ResearchScreen } from './components/screens/ResearchScreen';
import { AtmosphereScreen } from './components/screens/AtmosphereScreen';
import { VoyageScreen } from './components/screens/VoyageScreen';
import { JarvisChatModal } from './components/JarvisChatModal';
import { TelemetryDrawer } from './components/TelemetryDrawer';
import { ProfileModal } from './components/ProfileModal';
import { Toast } from './components/Toast';
import {
  auth,
  db,
  formatFirestoreDate,
  handleFirestoreError,
  OperationType,
  sanitizeAccountData,
  sanitizeId,
  signInWithGoogle,
  signOutFirebase,
} from './firebase';

function buildInitialGoogleAccount(user: User): UserProfile {
  const emailPrefix = user.email ? user.email.split('@')[0] : '';
  const displayName = (user.displayName || emailPrefix || 'Aven User').trim().slice(0, 80);
  const firstToken = (displayName.split(/\s+/)[0] || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const callsign = (firstToken || 'HOME').toUpperCase().slice(0, 32);

  return {
    id: 'acc-prime',
    name: displayName,
    callsign,
    baseLocation: 'Malibu, CA',
    clearanceLevel: 'Personal',
    avatarColor: '#244f46',
    createdAt: 'Saved Account',
  };
}

export default function App() {
  const [currentTab, setCurrentTab] = useState<ScreenTab>('image');
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string>('');
  const [isTelemetryOpen, setIsTelemetryOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Firebase Google Auth state (no local sign-in)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudProfile, setCloudProfile] = useState<UserProfile | null>(null);
  const activeAccountIdRef = useRef<string>('acc-prime');

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  // Clear any legacy local-account storage keys so only Google Sign-In is used
  useEffect(() => {
    try {
      localStorage.removeItem('jarvis_registered_accounts');
      localStorage.removeItem('jarvis_active_account_id');
      localStorage.removeItem('jarvis_custom_user_profile');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setMapsQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  // Firebase Auth listener + Firestore live profile sync
  useEffect(() => {
    let unsubWorkspace: (() => void) | null = null;
    let unsubAccounts: (() => void) | null = null;

    const authLoadTimeout = window.setTimeout(() => {
      setIsAuthLoading(false);
    }, 2000);

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      window.clearTimeout(authLoadTimeout);
      if (unsubWorkspace) {
        unsubWorkspace();
        unsubWorkspace = null;
      }
      if (unsubAccounts) {
        unsubAccounts();
        unsubAccounts = null;
      }

      setAuthUser(user);
      setIsAuthLoading(false);

      if (!user) {
        setCloudProfile(null);
        setIsSyncingCloud(false);
        return;
      }

      setAuthError(null);

      const uid = user.uid;
      const userDocRef = doc(db, 'users', uid);
      const accountsColRef = collection(db, 'users', uid, 'accounts');
      const accountsQuery = query(accountsColRef, where('ownerId', '==', uid), limit(25));

      setIsSyncingCloud(true);
      try {
        const [wsSnap, existingAccSnap] = await Promise.all([
          getDoc(userDocRef).catch((err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)),
          getDocs(accountsQuery).catch((err) =>
            handleFirestoreError(err, OperationType.LIST, `users/${uid}/accounts`)
          ),
        ]);

        const needsAccountSeed = existingAccSnap.empty;
        const seedProfile = buildInitialGoogleAccount(user);
        const preferredActiveId = sanitizeId(
          (wsSnap.exists() && typeof wsSnap.data().activeAccountId === 'string'
            ? wsSnap.data().activeAccountId
            : '') ||
            existingAccSnap.docs[0]?.id ||
            seedProfile.id
        );
        activeAccountIdRef.current = preferredActiveId;

        if (!wsSnap.exists() || needsAccountSeed) {
          const batch = writeBatch(db);
          if (!wsSnap.exists()) {
            const wsPayload: Record<string, unknown> = {
              ownerId: uid,
              activeAccountId: preferredActiveId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (user.email) wsPayload.email = user.email.slice(0, 254);
            if (user.displayName) wsPayload.displayName = user.displayName.slice(0, 120);
            batch.set(userDocRef, wsPayload);
          }

          if (needsAccountSeed) {
            const safeAccId = sanitizeId(seedProfile.id);
            const cleanData = sanitizeAccountData(seedProfile);
            batch.set(doc(db, 'users', uid, 'accounts', safeAccId), {
              ownerId: uid,
              ...cleanData,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          await batch
            .commit()
            .catch((err) => handleFirestoreError(err, OperationType.WRITE, `users/${uid}/accounts`));
        }

        unsubWorkspace = onSnapshot(
          userDocRef,
          (snapshot) => {
            if (snapshot.exists()) {
              const data = snapshot.data();
              if (typeof data.activeAccountId === 'string' && data.activeAccountId) {
                activeAccountIdRef.current = data.activeAccountId;
              }
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, `users/${uid}`);
          }
        );

        unsubAccounts = onSnapshot(
          accountsQuery,
          (snapshot) => {
            const fetchedWithOrder = snapshot.docs.map((d) => {
              const data = d.data();
              const createdMs =
                data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0;
              const profile: UserProfile = {
                id: d.id,
                name: String(data.name || user.displayName || 'Aven User'),
                callsign: String(data.callsign || 'HOME'),
                baseLocation: String(data.baseLocation || 'Malibu, CA'),
                clearanceLevel: String(data.clearanceLevel || 'Personal'),
                avatarColor: String(data.avatarColor || '#244f46'),
                createdAt: formatFirestoreDate(data.createdAt),
              };
              return { profile, createdMs };
            });

            fetchedWithOrder.sort((a, b) => a.createdMs - b.createdMs);
            const fetched = fetchedWithOrder.map((entry) => entry.profile);

            if (fetched.length > 0) {
              const active =
                fetched.find((p) => p.id === activeAccountIdRef.current) || fetched[0];
              activeAccountIdRef.current = active.id;
              setCloudProfile(active);
            } else {
              setCloudProfile(buildInitialGoogleAccount(user));
            }
            setIsSyncingCloud(false);
          },
          (error) => {
            setIsSyncingCloud(false);
            handleFirestoreError(error, OperationType.LIST, `users/${uid}/accounts`);
          }
        );
      } catch {
        setIsSyncingCloud(false);
        triggerToast('Could not load your Google workspace profile.');
      }
    });

    return () => {
      window.clearTimeout(authLoadTimeout);
      unsubAuth();
      if (unsubWorkspace) unsubWorkspace();
      if (unsubAccounts) unsubAccounts();
    };
  }, []);

  const handleUpdateProfile = async (updatedProfile: UserProfile) => {
    if (!authUser) {
      setIsProfileOpen(true);
      triggerToast('Please sign in with Google to save your profile.');
      return;
    }

    setCloudProfile(updatedProfile);

    try {
      const uid = authUser.uid;
      const safeId = sanitizeId(updatedProfile.id || activeAccountIdRef.current || 'acc-prime');
      const userDocRef = doc(db, 'users', uid);
      const accDocRef = doc(db, 'users', uid, 'accounts', safeId);
      const cleanData = sanitizeAccountData(updatedProfile);

      const [wsSnap, accSnap] = await Promise.all([
        getDoc(userDocRef).catch((err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)),
        getDoc(accDocRef).catch((err) =>
          handleFirestoreError(err, OperationType.GET, `users/${uid}/accounts/${safeId}`)
        ),
      ]);

      if (wsSnap.exists() && accSnap.exists()) {
        await updateDoc(accDocRef, {
          ...cleanData,
          updatedAt: serverTimestamp(),
        }).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/accounts/${safeId}`)
        );
      } else {
        const batch = writeBatch(db);
        if (!wsSnap.exists()) {
          const wsPayload: Record<string, unknown> = {
            ownerId: uid,
            activeAccountId: safeId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (authUser.email) wsPayload.email = authUser.email.slice(0, 254);
          if (authUser.displayName) wsPayload.displayName = authUser.displayName.slice(0, 120);
          batch.set(userDocRef, wsPayload);
        }
        batch.set(accDocRef, {
          ownerId: uid,
          ...cleanData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch
          .commit()
          .catch((err) =>
            handleFirestoreError(err, OperationType.WRITE, `users/${uid}/accounts/${safeId}`)
          );
      }

      triggerToast('Profile saved to your Google account.');
    } catch {
      triggerToast('Could not save changes to your Google account.');
    }
  };

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      triggerToast('Signed in with Google.');
    } catch (err) {
      if (auth.currentUser) {
        setAuthUser(auth.currentUser);
        triggerToast('Signed in with Google.');
        return;
      }
      const code = (err as { code?: string })?.code || '';
      const rawMessage = err instanceof Error ? err.message : '';
      let message = 'Google sign-in could not be completed. Please try again.';
      if (code === 'auth/popup-blocked') {
        message =
          'Your browser blocked the Google sign-in popup. Allow popups for this site or open Aven in a new tab below.';
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        message =
          'The Google sign-in window closed before finishing. If your browser blocks sign-in popups inside embedded previews, open Aven in a new tab below.';
      } else if (code === 'auth/unauthorized-domain') {
        message = `This domain (${window.location.hostname}) is not authorized for Google Sign-In.`;
      } else if (code === 'auth/operation-not-allowed') {
        message = 'Google Sign-In is not enabled in Firebase Authentication for this project.';
      } else if (code === 'auth/web-storage-unsupported') {
        message =
          'Browser storage is blocked in this embedded preview. Please allow site storage or open Aven in a new tab.';
      } else if (code === 'auth/network-request-failed') {
        message = 'Network error during Google Sign-In. Please check your connection and try again.';
      } else {
        console.error('Google Sign-In failed:', err);
        if (code) {
          message = `Google sign-in failed (${code}).`;
        } else if (rawMessage) {
          message = `Google sign-in failed: ${rawMessage}`;
        }
      }
      setAuthError(message);
      setIsProfileOpen(true);
      triggerToast(message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await signOutFirebase();
      setCloudProfile(null);
      setAuthError(null);
      triggerToast('Signed out of Google.');
    } catch {
      triggerToast('Could not sign out.');
    }
  };

  const handleOpenChatWithPrompt = (prompt: string) => {
    setChatInitialPrompt(prompt);
    setIsChatOpen(true);
  };

  return (
    <div className="bg-background text-on-surface font-body-md text-body-md flex flex-col min-h-screen antialiased selection:bg-primary/20 selection:text-primary relative overflow-x-hidden">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Fixed Header */}
      <Header
        currentTab={currentTab}
        onOpenChat={() => setIsChatOpen(true)}
        onOpenTelemetry={() => setIsTelemetryOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
        isChatOpen={isChatOpen}
        userProfile={cloudProfile}
        authUser={authUser}
        isSigningIn={isSigningIn}
        onGoogleSignIn={handleGoogleSignIn}
        hasQuotaBanner={mapsQuotaExceeded}
      />

      {/* Main Screen Viewport */}
      <main
        className={`flex flex-col relative w-full pb-24 bg-background min-h-screen ${
          mapsQuotaExceeded ? 'pt-20' : 'pt-16'
        }`}
      >
        {currentTab === 'image' && (
          <ImageScreen
            onTriggerToast={triggerToast}
            onOpenChatWithPrompt={handleOpenChatWithPrompt}
          />
        )}
        {currentTab === 'research' && (
          <ResearchScreen
            onTriggerToast={triggerToast}
            onOpenChatWithPrompt={handleOpenChatWithPrompt}
          />
        )}
        {currentTab === 'atmosphere' && (
          <AtmosphereScreen
            homeCity={cloudProfile?.baseLocation || 'Malibu, CA'}
            isSignedIn={Boolean(authUser)}
            onOpenProfile={() => setIsProfileOpen(true)}
            onTriggerToast={triggerToast}
            onOpenChatWithPrompt={handleOpenChatWithPrompt}
          />
        )}
        {currentTab === 'voyage' && (
          <VoyageScreen
            homeCity={cloudProfile?.baseLocation || 'Malibu, CA'}
            onTriggerToast={triggerToast}
            onOpenChatWithPrompt={handleOpenChatWithPrompt}
          />
        )}
      </main>

      {/* Floating Calm AI Assistant Button */}
      <div className="fixed bottom-20 right-4 z-40">
        <button
          onClick={() => setIsChatOpen(true)}
          className="flex items-center gap-2 bg-surface text-primary px-3.5 py-2 rounded-full shadow-sm border border-outline-variant hover:border-primary/50 active:scale-95 transition-all group"
          title="Ask Aven"
        >
          <span className="material-symbols-outlined text-[18px] group-hover:scale-105 transition-transform">
            chat_bubble_outline
          </span>
          <span className="font-body-sm text-xs font-medium text-black">
            Ask Aven
          </span>
        </button>
      </div>

      {/* Fixed Bottom Navigation */}
      <Navigation currentTab={currentTab} onSelectTab={setCurrentTab} />

      {/* Multi-Turn Gemini Chatbot Modal */}
      <JarvisChatModal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        initialPrompt={chatInitialPrompt}
      />

      {/* Workspace Overview Drawer */}
      <TelemetryDrawer
        isOpen={isTelemetryOpen}
        onClose={() => setIsTelemetryOpen(false)}
        homeCity={cloudProfile?.baseLocation || 'Malibu, CA'}
      />

      {/* Google Account & Profile Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        userProfile={cloudProfile}
        onUpdateProfile={handleUpdateProfile}
        authUser={authUser}
        isAuthLoading={isAuthLoading}
        isSigningIn={isSigningIn}
        authError={authError}
        isSyncingCloud={isSyncingCloud}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
      />

      {/* Notification Toast */}
      <Toast message={toastMessage} />
    </div>
  );
}
