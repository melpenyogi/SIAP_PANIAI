import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// In-memory local session token (never stored in localStorage/sessionStorage)
let memoryLocalToken: string | null = null;
let previewRoleSlug: string | null = null;
let previewOpdId: number | null = null;

export function setLocalSessionToken(token: string | null) {
  memoryLocalToken = token;
}

export function getLocalSessionToken(): string | null {
  return memoryLocalToken;
}

export function setPreviewContext(roleSlug: string | null, opdId: number | null) {
  previewRoleSlug = roleSlug;
  previewOpdId = opdId;
}

export function getPreviewContext() {
  return { roleSlug: previewRoleSlug, opdId: previewOpdId };
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export const logOutAll = async () => {
  memoryLocalToken = null;
  previewRoleSlug = null;
  previewOpdId = null;
  if (auth.currentUser) {
    await signOut(auth);
  }
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);

  if (memoryLocalToken) {
    headers.set('Authorization', `Bearer ${memoryLocalToken}`);
  } else {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Pengguna belum login.');
    }
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (previewRoleSlug) {
    headers.set('X-Preview-Role', previewRoleSlug);
  }
  if (previewOpdId) {
    headers.set('X-Preview-Opd', String(previewOpdId));
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  return fetch(input, { ...init, headers });
}
