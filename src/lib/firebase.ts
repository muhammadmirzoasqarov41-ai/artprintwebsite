import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import type { Analytics } from 'firebase/analytics';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import {
  getFirebaseClientConfig,
  hasValidMeasurementId,
  validateFirestoreDatabaseConfig,
} from '@/lib/firebaseConfig';

const firebaseConfig = getFirebaseClientConfig();

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

validateFirestoreDatabaseConfig(firebaseConfig);

const app: FirebaseApp = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

const auth: Auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
// CRITICAL: Always pass validated named firebaseConfig.firestoreDatabaseId (never rely on '(default)')
const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const storage: FirebaseStorage = getStorage(app);

let analyticsInstance: Analytics | null = null;
let analyticsPromise: Promise<Analytics | null> | null = null;

/**
 * Optionally initializes Firebase Analytics in the browser only, when a valid
 * GA4 measurementId is configured and firebase/analytics isSupported() returns true.
 * Safe under Next.js SSR; App, Auth, and Firestore work normally if it returns null.
 */
export function initFirebaseAnalytics(): Promise<Analytics | null> {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  if (!hasValidMeasurementId(firebaseConfig.measurementId)) {
    return Promise.resolve(null);
  }
  if (analyticsPromise) {
    return analyticsPromise;
  }

  analyticsPromise = import('firebase/analytics')
    .then(async ({ isSupported, getAnalytics }) => {
      const supported = await isSupported();
      if (!supported) return null;
      analyticsInstance = getAnalytics(app);
      return analyticsInstance;
    })
    .catch(() => null);

  return analyticsPromise;
}

export function getAnalyticsInstance(): Analytics | null {
  return analyticsInstance;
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

if (typeof window !== 'undefined') {
  testConnection();
  void initFirebaseAnalytics();
}

export { app, auth, googleProvider, db, storage };
