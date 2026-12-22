import appletConfig from '../../firebase-applet-config.json';

export interface FirebaseClientConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
}

const GA4_MEASUREMENT_ID_RE = /^G-[A-Z0-9]+$/i;

export function hasValidMeasurementId(measurementId?: string): measurementId is string {
  return typeof measurementId === 'string' && GA4_MEASUREMENT_ID_RE.test(measurementId.trim());
}

/**
 * Resolves Firebase client config from NEXT_PUBLIC_FIREBASE_* env vars (Vercel / custom deploy)
 * with fallback to firebase-applet-config.json (AI Studio Starter Tier).
 */
export function getFirebaseClientConfig(): FirebaseClientConfig {
  const rawMeasurementId = (
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ||
    appletConfig.measurementId ||
    ''
  ).trim();

  const config: FirebaseClientConfig = {
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || appletConfig.projectId,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || appletConfig.appId,
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || appletConfig.apiKey,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || appletConfig.authDomain,
    firestoreDatabaseId:
      process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || appletConfig.firestoreDatabaseId,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || appletConfig.storageBucket,
    messagingSenderId:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || appletConfig.messagingSenderId,
  };

  if (hasValidMeasurementId(rawMeasurementId)) {
    config.measurementId = rawMeasurementId;
  }

  return config;
}
