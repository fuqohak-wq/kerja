import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  increment,
  arrayUnion,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

let firebaseInitPromise = null;
let appInstance = null;
let authInstance = null;
let dbInstance = null;
let googleProvider = null;

export function handleFirestoreError(error, operationType, path) {
  const user = authInstance?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo: (user?.providerData || []).map((provider) => ({
        providerId: provider.providerId,
        email: provider.email
      }))
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(db) {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    // permission-denied proves backend is reachable; offline means network/iframe delay
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.info('Firestore sedang dalam mode offline sementara; akan otomatis tersinkron saat koneksi stabil.');
    }
  }
}

export async function initFirebase() {
  if (firebaseInitPromise) return firebaseInitPromise;

  firebaseInitPromise = (async () => {
    const res = await fetch('/firebase-applet-config.json');
    if (!res.ok) throw new Error('Gagal memuat konfigurasi Firebase.');
    const cfg = await res.json();

    if (!cfg?.projectId || !cfg?.apiKey) {
      throw new Error('Konfigurasi Firebase tidak lengkap.');
    }

    appInstance = getApps().length ? getApp() : initializeApp(cfg);
    // Auto-detect long polling avoids 10s WebChannel timeouts in preview iframes / mobile proxies.
    try {
      dbInstance = initializeFirestore(
        appInstance,
        { experimentalAutoDetectLongPolling: true },
        cfg.firestoreDatabaseId
      );
    } catch {
      dbInstance = getFirestore(appInstance, cfg.firestoreDatabaseId);
    }
    authInstance = getAuth(appInstance);
    googleProvider = new GoogleAuthProvider();

    if (typeof window !== 'undefined') {
      testConnection(dbInstance);
    }

    return { app: appInstance, auth: authInstance, db: dbInstance, googleProvider };
  })();

  return firebaseInitPromise;
}

export async function signInWithGoogle() {
  const { auth, googleProvider: provider } = await initFirebase();
  return signInWithPopup(auth, provider);
}

export async function signOutUser() {
  const { auth } = await initFirebase();
  return signOut(auth);
}

export {
  onAuthStateChanged,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  increment,
  arrayUnion,
  serverTimestamp
};
