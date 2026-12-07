import { FirebaseApp, initializeApp } from 'firebase/app';
import {
  Auth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setLogLevel,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { UserProfile } from './types';

const isHostedPreviewOrigin =
  typeof window !== 'undefined' &&
  window.location.protocol === 'https:' &&
  (window.location.hostname.endsWith('.run.app') ||
    window.location.hostname.endsWith('.ai.studio'));

const effectiveConfig = {
  ...firebaseConfig,
  authDomain: isHostedPreviewOrigin ? window.location.host : firebaseConfig.authDomain,
};

const app: FirebaseApp = initializeApp(effectiveConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
setLogLevel('error');

function createResilientAuth(firebaseApp: FirebaseApp): Auth {
  try {
    return initializeAuth(firebaseApp, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(firebaseApp);
  }
}

export const auth = createResilientAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

export function sanitizeId(rawId: string, fallbackPrefix = 'acc'): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (cleaned.length > 0 && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`;
}

export function sanitizeAccountData(account: UserProfile) {
  const name = (account.name || 'Aven User').trim().slice(0, 80) || 'Aven User';
  const callsign = (account.callsign || 'HOME').trim().toUpperCase().slice(0, 32) || 'HOME';
  const baseLocation = (account.baseLocation || 'Malibu, CA').trim().slice(0, 120) || 'Malibu, CA';
  const clearanceLevel = (account.clearanceLevel || 'Personal').trim().slice(0, 40) || 'Personal';
  const rawColor = (account.avatarColor || '#244f46').trim();
  const avatarColor = VALID_HEX_REGEX.test(rawColor) ? rawColor : '#244f46';

  return {
    name,
    callsign,
    baseLocation,
    clearanceLevel,
    avatarColor,
  };
}

export function formatFirestoreDate(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleDateString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return 'Saved Account';
}
