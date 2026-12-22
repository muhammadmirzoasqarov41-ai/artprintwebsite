import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { getFirebaseClientConfig } from '@/lib/firebaseConfig';
import { normalizeUsername, usernameToAuthEmail } from '@/lib/authUtils';

/**
 * Provisions a real Firebase Auth account using a temporary secondary Firebase App instance.
 * This ensures the currently authenticated Super Admin or Boss session is NEVER interrupted
 * and NO plaintext password is ever stored in Firestore or exposed after creation.
 */
export async function provisionStaffAuthAccount(params: {
  username: string;
  initialPassword: string;
  displayName: string;
}): Promise<{ uid: string; email: string; username: string }> {
  const firebaseConfig = getFirebaseClientConfig();
  const cleanUsername = normalizeUsername(params.username);
  const email = usernameToAuthEmail(cleanUsername);
  const tempAppName = `artprint-provision-${Date.now()}`;

  const existing = getApps().find((a) => a.name === tempAppName);
  const secondaryApp: FirebaseApp = existing ?? initializeApp(firebaseConfig, tempAppName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const credential = await createUserWithEmailAndPassword(
      secondaryAuth,
      email,
      params.initialPassword
    );
    await updateProfile(credential.user, {
      displayName: params.displayName.trim(),
    });
    const uid = credential.user.uid;
    await signOut(secondaryAuth);
    return { uid, email, username: cleanUsername };
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}
