"use client";

import type { User } from 'firebase/auth';
import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  browserLocalPersistence,
  setPersistence,
  onAuthStateChanged,
  signOut as firebaseSignOut,
  reauthenticateWithCredential,
  EmailAuthProvider,
  updatePassword,
  updateEmail,
} from 'firebase/auth';
import { useRouter, usePathname } from 'next/navigation';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  setDoc,
  updateDoc,
  type DocumentReference,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '@/lib/firebase';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type BusinessMember,
  type UserPreferences,
  type UserRole,
} from '@/types';
import {
  isValidUsername,
  normalizeRole,
  normalizeUsername,
  usernameToAuthEmail,
} from '@/lib/authUtils';
import { buildFirestoreErrorInfo, logFirestoreDiagnostic, OperationType } from '@/lib/firestoreErrors';

export type { UserPreferences };

interface AuthContextType {
  user: User | null;
  userPreferences: UserPreferences | null;
  businessId: string | null;
  role: UserRole;
  memberRecord: BusinessMember | null;
  mustChangePassword: boolean;
  loading: boolean;
  authReady: boolean;
  deactivatedNotice: string | null;
  clearDeactivatedNotice: () => void;
  logout: () => Promise<void>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  changeOwnUsername: (currentPassword: string, newUsername: string) => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  setUserPreferences: React.Dispatch<React.SetStateAction<UserPreferences | null>>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PUBLIC_PATHS = ['/login'];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userPreferences, setUserPreferences] = useState<UserPreferences | null>(null);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>('employee');
  const [memberRecord, setMemberRecord] = useState<BusinessMember | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [deactivatedNotice, setDeactivatedNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const memberUnsubRef = useRef<(() => void) | null>(null);

  const clearDeactivatedNotice = useCallback(() => setDeactivatedNotice(null), []);

  const recordAudit = useCallback(
    async (
      bId: string,
      uid: string,
      actorName: string,
      actorRole: UserRole,
      action: string,
      targetType: string,
      targetId: string,
      metadata?: Record<string, string | number | boolean | null>
    ) => {
      try {
        await addDoc(collection(db, 'businesses', bId, 'auditLogs'), {
          businessId: bId,
          actorUid: uid,
          actorName: actorName.slice(0, 120),
          actorRole,
          action: action.slice(0, 80),
          targetType: targetType.slice(0, 60),
          targetId: targetId.slice(0, 128),
          metadata: metadata || {},
          createdAt: new Date().toISOString(),
        });
      } catch {
        // Non-blocking audit write
      }
    },
    []
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      setAuthReady(true);
      return;
    }

    setPersistence(auth, browserLocalPersistence).catch(() => {});

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (memberUnsubRef.current) {
        memberUnsubRef.current();
        memberUnsubRef.current = null;
      }

      if (!currentUser) {
        setUser(null);
        setUserPreferences(null);
        setBusinessId(null);
        setRole('employee');
        setMemberRecord(null);
        setMustChangePassword(false);
        setLoading(false);
        setAuthReady(true);
        return;
      }

      setLoading(true);
      setUser(currentUser);
      const nowIso = new Date().toISOString();
      const userDocRef = doc(db, 'users', currentUser.uid);

      const readDocFresh = async (ref: DocumentReference) => {
        try {
          return await getDocFromServer(ref);
        } catch {
          return await getDoc(ref);
        }
      };

      try {
        let userReadError: unknown = null;
        let sysReadError: unknown = null;
        const [userSnap, sysSnap] = await Promise.all([
          readDocFresh(userDocRef).catch((err) => {
            userReadError = err;
            logFirestoreDiagnostic({
              operation: 'auth_user_read',
              path: `users/${currentUser.uid}`,
              authUid: currentUser.uid,
              businessId: null,
              role: null,
              error: err,
            });
            return null;
          }),
          readDocFresh(doc(db, 'system', 'config')).catch((err) => {
            sysReadError = err;
            logFirestoreDiagnostic({
              operation: 'auth_system_config_read',
              path: 'system/config',
              authUid: currentUser.uid,
              businessId: null,
              role: null,
              error: err,
            });
            return null;
          }),
        ]);
        const sysData = sysSnap?.exists() ? sysSnap.data() : null;
        const userData = userSnap?.exists() ? userSnap.data() : null;

        const hasUserBusinessId = Boolean(
          userData && typeof userData.businessId === 'string' && userData.businessId.trim()
        );
        const hasSysBusinessId = Boolean(
          sysData && typeof sysData.businessId === 'string' && sysData.businessId.trim()
        );

        // Allow first-time owner bootstrap ONLY when BOTH reads succeeded cleanly and neither doc exists.
        const canBootstrapOwner =
          !userReadError && !sysReadError && !userSnap?.exists() && !sysSnap?.exists();

        if (!hasUserBusinessId && !hasSysBusinessId && !canBootstrapOwner) {
          setDeactivatedNotice(
            "Foydalanuvchi profili yoki biznes konfiguratsiyasi o'qilmadi. Administrator bilan bog'laning."
          );
          await firebaseSignOut(auth);
          setLoading(false);
          setAuthReady(true);
          return;
        }

        const isPrimaryAdmin =
          Boolean(sysData?.primaryAdminUid && currentUser.uid === sysData.primaryAdminUid);

        const resolvedBusinessId =
          (hasUserBusinessId ? (userData!.businessId as string).trim() : '') ||
          (hasSysBusinessId ? (sysData!.businessId as string).trim() : '') ||
          currentUser.uid;

        let username =
          (userData && typeof userData.username === 'string' && userData.username) ||
          normalizeUsername(currentUser.email?.split('@')[0] || currentUser.uid.slice(0, 8));

        let displayName =
          (userData && typeof userData.displayName === 'string' && userData.displayName.trim()) ||
          currentUser.displayName ||
          username;

        let phone = (userData && typeof userData.phone === 'string' && userData.phone) || '';
        const profileImg: string | null =
          (userData && typeof userData.profileImageBase64 === 'string'
            ? userData.profileImageBase64
            : null) ||
          currentUser.photoURL ||
          null;

        let resolvedMustChange = userData
          ? Boolean(userData.mustChangePassword)
          : username === 'admin';
        const isActive = userData ? userData.active !== false : true;
        const isSelfOwner = resolvedBusinessId === currentUser.uid || isPrimaryAdmin;
        let resolvedRole: UserRole = normalizeRole(userData?.role, isSelfOwner);

        // Read authoritative member record from server before committing role or writing anything
        const memberRef = doc(db, 'businesses', resolvedBusinessId, 'members', currentUser.uid);
        let memberReadError: unknown = null;
        const memberSnap = await readDocFresh(memberRef).catch((err) => {
          memberReadError = err;
          logFirestoreDiagnostic({
            operation: 'auth_member_read',
            path: `businesses/${resolvedBusinessId}/members/${currentUser.uid}`,
            authUid: currentUser.uid,
            businessId: resolvedBusinessId,
            role: resolvedRole,
            error: err,
          });
          return null;
        });

        if (memberReadError && !isSelfOwner) {
          setDeactivatedNotice(
            "A'zolik ma'lumotlarini o'qib bo'lmadi. Administrator bilan bog'laning."
          );
          await firebaseSignOut(auth);
          setLoading(false);
          setAuthReady(true);
          return;
        }

        const mData = memberSnap?.exists() ? memberSnap.data() : null;

        if (mData) {
          resolvedRole = normalizeRole(mData.role, isSelfOwner);
          if (typeof mData.active !== 'boolean' && !isSelfOwner) {
            logFirestoreDiagnostic({
              operation: 'auth_member_schema_mismatch',
              path: `businesses/${resolvedBusinessId}/members/${currentUser.uid}`,
              authUid: currentUser.uid,
              businessId: resolvedBusinessId,
              role: resolvedRole,
              error: new Error("members/{uid}.active is missing or not boolean; Firestore Rules require active == true."),
            });
          }
          if (
            'maxExpenseAmount' in mData &&
            mData.maxExpenseAmount !== null &&
            typeof mData.maxExpenseAmount !== 'number' &&
            !isSelfOwner
          ) {
            logFirestoreDiagnostic({
              operation: 'auth_member_schema_mismatch',
              path: `businesses/${resolvedBusinessId}/members/${currentUser.uid}`,
              authUid: currentUser.uid,
              businessId: resolvedBusinessId,
              role: resolvedRole,
              error: new Error("members/{uid}.maxExpenseAmount is not numeric; Firestore Rules require number."),
            });
          }
          if (mData.active !== true && !isSelfOwner) {
            setDeactivatedNotice("Sizning hisobingiz faol emas (bloklangan yoki to'liq sozlanmagan). Administrator bilan bog'laning.");
            await firebaseSignOut(auth);
            setLoading(false);
            setAuthReady(true);
            return;
          }
          if (typeof mData.mustChangePassword === 'boolean') {
            resolvedMustChange = mData.mustChangePassword;
          }
          if (typeof mData.username === 'string' && mData.username) {
            username = mData.username;
          }
          if (typeof mData.displayName === 'string' && mData.displayName.trim()) {
            displayName = mData.displayName.trim();
          }
          if (typeof mData.phone === 'string' && mData.phone) {
            phone = mData.phone;
          }
        } else if (!isActive && !isSelfOwner) {
          setDeactivatedNotice("Sizning hisobingiz faol emas (bloklangan). Administrator bilan bog'laning.");
          await firebaseSignOut(auth);
          setLoading(false);
          setAuthReady(true);
          return;
        }

        // Commit authoritative identity & role immediately so non-critical writes can never leave role stuck on 'employee'
        setBusinessId(resolvedBusinessId);
        setRole(resolvedRole);
        setMustChangePassword(resolvedMustChange);
        if (mData) {
          const safeMaxExpense =
            typeof mData.maxExpenseAmount === 'number' && Number.isFinite(mData.maxExpenseAmount)
              ? mData.maxExpenseAmount
              : 0;
          setMemberRecord({
            id: memberSnap!.id,
            uid: mData.uid || currentUser.uid,
            username: mData.username || username,
            email: mData.email || currentUser.email || '',
            displayName: mData.displayName || displayName,
            phone: mData.phone || '',
            role: resolvedRole,
            canAddTransactions: Boolean(mData.canAddTransactions),
            maxExpenseAmount: safeMaxExpense,
            active: isSelfOwner ? true : mData.active === true,
            mustChangePassword: Boolean(mData.mustChangePassword),
            createdAt: mData.createdAt || nowIso,
            lastLoginAt: mData.lastLoginAt || nowIso,
          });
        }
        setUserPreferences({
          businessId: resolvedBusinessId,
          username,
          displayName,
          email: currentUser.email || '',
          phone,
          role: resolvedRole,
          active: true,
          mustChangePassword: resolvedMustChange,
          currency: 'UZS',
          profileImageBase64: profileImg,
          lastLoginAt: nowIso,
        });

        // Subscribe to own member record for instant deactivation & live role updates
        memberUnsubRef.current = onSnapshot(
          memberRef,
          (snap) => {
            if (!snap.exists()) return;
            const d = snap.data();
            const liveIsOwner = resolvedBusinessId === currentUser.uid || isPrimaryAdmin;
            if (d.active !== true && !liveIsOwner) {
              setDeactivatedNotice("Sizning hisobingiz administrator tomonidan faolsizlantirildi.");
              firebaseSignOut(auth);
              return;
            }
            const liveRole = normalizeRole(d.role, liveIsOwner);
            const liveMaxExpense =
              typeof d.maxExpenseAmount === 'number' && Number.isFinite(d.maxExpenseAmount)
                ? d.maxExpenseAmount
                : 0;
            setRole(liveRole);
            setMustChangePassword(Boolean(d.mustChangePassword));
            setMemberRecord({
              id: snap.id,
              uid: d.uid || currentUser.uid,
              username: d.username || username,
              email: d.email || currentUser.email || '',
              displayName: d.displayName || displayName,
              phone: d.phone || '',
              role: liveRole,
              canAddTransactions: Boolean(d.canAddTransactions),
              maxExpenseAmount: liveMaxExpense,
              active: liveIsOwner ? true : d.active === true,
              mustChangePassword: Boolean(d.mustChangePassword),
              createdAt: d.createdAt || nowIso,
              lastLoginAt: d.lastLoginAt || nowIso,
            });
            setUserPreferences((prev) =>
              prev
                ? {
                    ...prev,
                    role: liveRole,
                    username: d.username || prev.username,
                    displayName: d.displayName || prev.displayName,
                    mustChangePassword: Boolean(d.mustChangePassword),
                  }
                : prev
            );
          },
          () => {}
        );

        // Non-critical bootstrap & lastLoginAt writes (wrapped so failures never break role resolution)
        try {
          if (!sysSnap?.exists() && isSelfOwner) {
            await setDoc(doc(db, 'system', 'config'), {
              businessId: currentUser.uid,
              primaryAdminUid: currentUser.uid,
              initializedAt: nowIso,
            }).catch(() => {});
          }

          if (isSelfOwner) {
            const bizRef = doc(db, 'businesses', resolvedBusinessId);
            const bizSnap = await getDoc(bizRef).catch(() => null);
            if (!bizSnap || !bizSnap.exists()) {
              await setDoc(bizRef, {
                name: 'ARTPRINT',
                ownerId: currentUser.uid,
                phone: '',
                address: '',
                openingCashBalance: 0,
                openingBankBalance: 0,
                incomeCategories: [...DEFAULT_INCOME_CATEGORIES],
                expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
                createdAt: nowIso,
                updatedAt: nowIso,
              }).catch(() => {});
            }
          }

          if (!userSnap?.exists()) {
            await setDoc(userDocRef, {
              businessId: resolvedBusinessId,
              username,
              displayName,
              email: currentUser.email || '',
              phone,
              role: resolvedRole,
              active: true,
              mustChangePassword: resolvedMustChange,
              currency: 'UZS',
              createdAt: nowIso,
              lastLoginAt: nowIso,
            }).catch(() => {});
          } else {
            await updateDoc(userDocRef, { lastLoginAt: nowIso }).catch(() => {});
          }

          if (!memberSnap?.exists() && isSelfOwner) {
            await setDoc(memberRef, {
              uid: currentUser.uid,
              username,
              email: currentUser.email || '',
              displayName,
              phone,
              role: 'super_admin',
              canAddTransactions: true,
              maxExpenseAmount: 0,
              active: true,
              mustChangePassword: resolvedMustChange,
              createdAt: nowIso,
              lastLoginAt: nowIso,
            }).catch(() => {});
            if (isValidUsername(username)) {
              await setDoc(doc(db, 'businesses', resolvedBusinessId, 'usernames', username), {
                uid: currentUser.uid,
                username,
                createdAt: nowIso,
              }).catch(() => {});
            }
          } else if (memberSnap?.exists()) {
            await updateDoc(memberRef, { lastLoginAt: nowIso }).catch(() => {});
          }

          void recordAudit(
            resolvedBusinessId,
            currentUser.uid,
            displayName,
            resolvedRole,
            'login',
            'user',
            currentUser.uid,
            { username }
          );
        } catch {
          // Non-blocking background sync
        }
      } catch (err) {
        const errInfo = buildFirestoreErrorInfo(err, OperationType.GET, `users/${currentUser.uid}`);
        console.error('Auth Bootstrap Error:', JSON.stringify(errInfo));
      } finally {
        setLoading(false);
        setAuthReady(true);
      }
    });

    return () => {
      unsubscribe();
      if (memberUnsubRef.current) {
        memberUnsubRef.current();
      }
    };
  }, [recordAudit]);

  useEffect(() => {
    if (!loading && authReady && !user && !PUBLIC_PATHS.includes(pathname)) {
      router.push('/login');
    }
  }, [user, loading, authReady, router, pathname]);

  const logout = useCallback(async () => {
    if (user && businessId) {
      await recordAudit(
        businessId,
        user.uid,
        memberRecord?.displayName || userPreferences?.displayName || 'Foydalanuvchi',
        role,
        'logout',
        'user',
        user.uid
      );
    }
    if (memberUnsubRef.current) {
      memberUnsubRef.current();
      memberUnsubRef.current = null;
    }
    if (isFirebaseConfigured && auth) {
      await firebaseSignOut(auth);
    }
    setUser(null);
    setUserPreferences(null);
    setBusinessId(null);
    setMemberRecord(null);
    setMustChangePassword(false);
    router.push('/login');
  }, [user, businessId, memberRecord?.displayName, userPreferences?.displayName, role, recordAudit, router]);

  const changeOwnPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!auth.currentUser || !auth.currentUser.email || !businessId) {
        throw new Error('Autentifikatsiya seansi topilmadi.');
      }
      const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await updatePassword(auth.currentUser, newPassword);

      await Promise.all([
        updateDoc(doc(db, 'users', auth.currentUser.uid), { mustChangePassword: false }).catch(() => {}),
        updateDoc(doc(db, 'businesses', businessId, 'members', auth.currentUser.uid), {
          mustChangePassword: false,
        }).catch(() => {}),
      ]);

      setMustChangePassword(false);
      setUserPreferences((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      await recordAudit(
        businessId,
        auth.currentUser.uid,
        memberRecord?.displayName || userPreferences?.displayName || 'Foydalanuvchi',
        role,
        'password_changed',
        'user',
        auth.currentUser.uid
      );
    },
    [businessId, memberRecord?.displayName, userPreferences?.displayName, role, recordAudit]
  );

  const changeOwnUsername = useCallback(
    async (currentPassword: string, rawNewUsername: string) => {
      if (!auth.currentUser || !auth.currentUser.email || !businessId) {
        throw new Error('Autentifikatsiya seansi topilmadi.');
      }
      if (role !== 'super_admin') {
        throw new Error("Foydalanuvchi nomini faqat Super Admin o'zgartira oladi.");
      }
      const nextUsername = normalizeUsername(rawNewUsername);
      if (!isValidUsername(nextUsername)) {
        throw new Error("Foydalanuvchi nomi 3–32 ta lotin harf, raqam yoki (._-) belgilaridan iborat bo'lsin.");
      }

      const oldUsername = normalizeUsername(userPreferences?.username || memberRecord?.username || '');
      if (nextUsername === oldUsername) return;

      const existingRef = doc(db, 'businesses', businessId, 'usernames', nextUsername);
      const existingSnap = await getDoc(existingRef);
      if (existingSnap.exists()) {
        throw new Error('Bu foydalanuvchi nomi allaqachon band.');
      }

      const nextEmail = usernameToAuthEmail(nextUsername);
      const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await updateEmail(auth.currentUser, nextEmail);

      await setDoc(existingRef, {
        uid: auth.currentUser.uid,
        username: nextUsername,
        createdAt: new Date().toISOString(),
      });
      if (oldUsername) {
        await deleteDoc(doc(db, 'businesses', businessId, 'usernames', oldUsername)).catch(() => {});
      }
      await Promise.all([
        updateDoc(doc(db, 'users', auth.currentUser.uid), {
          username: nextUsername,
          email: nextEmail,
        }),
        updateDoc(doc(db, 'businesses', businessId, 'members', auth.currentUser.uid), {
          username: nextUsername,
          email: nextEmail,
        }),
      ]);

      setUserPreferences((prev) => (prev ? { ...prev, username: nextUsername, email: nextEmail } : prev));
      await recordAudit(
        businessId,
        auth.currentUser.uid,
        memberRecord?.displayName || userPreferences?.displayName || 'Super Admin',
        role,
        'username_changed',
        'user',
        auth.currentUser.uid,
        { oldUsername, newUsername: nextUsername }
      );
    },
    [businessId, userPreferences?.username, memberRecord?.username, memberRecord?.displayName, userPreferences?.displayName, role, recordAudit]
  );

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      userPreferences,
      businessId,
      role,
      memberRecord,
      mustChangePassword,
      loading,
      authReady,
      deactivatedNotice,
      clearDeactivatedNotice,
      logout,
      changeOwnPassword,
      changeOwnUsername,
      setUser,
      setUserPreferences,
    }),
    [
      user,
      userPreferences,
      businessId,
      role,
      memberRecord,
      mustChangePassword,
      loading,
      authReady,
      deactivatedNotice,
      clearDeactivatedNotice,
      logout,
      changeOwnPassword,
      changeOwnUsername,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}