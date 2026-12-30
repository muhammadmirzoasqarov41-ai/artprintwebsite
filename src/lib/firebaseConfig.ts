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

export const EXPECTED_FIRESTORE_DATABASE_ID = appletConfig.firestoreDatabaseId.trim();
export const EXPECTED_FIREBASE_PROJECT_ID = appletConfig.projectId.trim();

const GA4_MEASUREMENT_ID_RE = /^G-[A-Z0-9]+$/i;

export function hasValidMeasurementId(measurementId?: string): measurementId is string {
  return typeof measurementId === 'string' && GA4_MEASUREMENT_ID_RE.test(measurementId.trim());
}

function resolveEnv(envValue: string | undefined, fallback: string): string {
  const trimmed = typeof envValue === 'string' ? envValue.trim() : '';
  return trimmed.length > 0 ? trimmed : fallback.trim();
}

/**
 * Ensures ARTPRINT CRM never connects silently to `(default)` or to a mismatched
 * Firestore database ID for the primary production project.
 */
export function validateFirestoreDatabaseConfig(config: FirebaseClientConfig): void {
  const projectId = (config.projectId || '').trim();
  const databaseId = (config.firestoreDatabaseId || '').trim();

  if (!databaseId || databaseId === '(default)' || databaseId === 'default') {
    throw new Error(
      `[ARTPRINT Firebase Config] Noto'g'ri Firestore Database ID: "${databaseId || 'bo\'sh'}". ` +
        `(default) bazasiga ulanish taqiqlangan. Kutilgan baza: "${EXPECTED_FIRESTORE_DATABASE_ID}".`
    );
  }

  if (projectId === EXPECTED_FIREBASE_PROJECT_ID && databaseId !== EXPECTED_FIRESTORE_DATABASE_ID) {
    throw new Error(
      `[ARTPRINT Firebase Config] Project "${projectId}" uchun Firestore Database ID mos emas: ` +
        `"${databaseId}". Kutilgan baza: "${EXPECTED_FIRESTORE_DATABASE_ID}".`
    );
  }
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
    projectId: resolveEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, appletConfig.projectId),
    appId: resolveEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID, appletConfig.appId),
    apiKey: resolveEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY, appletConfig.apiKey),
    authDomain: resolveEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, appletConfig.authDomain),
    firestoreDatabaseId: resolveEnv(
      process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID,
      appletConfig.firestoreDatabaseId
    ),
    storageBucket: resolveEnv(
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      appletConfig.storageBucket
    ),
    messagingSenderId: resolveEnv(
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appletConfig.messagingSenderId
    ),
  };

  if (hasValidMeasurementId(rawMeasurementId)) {
    config.measurementId = rawMeasurementId;
  }

  return config;
}
