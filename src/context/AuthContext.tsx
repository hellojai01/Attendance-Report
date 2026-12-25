import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { Employee } from '../types';
import { isBootstrappedAdminEmail } from '../mockData';

export type PortalMode = 'admin' | 'employee' | null;

interface AuthContextType {
  authReady: boolean;
  firebaseUser: User | null;
  isAdmin: boolean;
  hasEmployeeProfile: boolean;
  currentEmployee: Employee | null;
  portalMode: PortalMode;
  authError: string;
  isSigningIn: boolean;
  signInWithGoogle: (requestedMode: 'admin' | 'employee') => Promise<void>;
  switchPortalMode: (mode: 'admin' | 'employee') => void;
  clearAuthError: () => void;
  logout: () => Promise<void>;
  refreshIdentity: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function tsToIso(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentEmployee, setCurrentEmployee] = useState<Employee | null>(null);
  const [portalMode, setPortalMode] = useState<PortalMode>(null);
  const [authError, setAuthError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  const requestedModeRef = useRef<'admin' | 'employee' | null>(null);

  const resolveUserIdentity = async (user: User | null, requested?: 'admin' | 'employee' | null) => {
    if (!user) {
      setFirebaseUser(null);
      setIsAdmin(false);
      setCurrentEmployee(null);
      setPortalMode(null);
      setAuthReady(true);
      return;
    }

    setFirebaseUser(user);
    const emailLower = (user.email || '').trim().toLowerCase();

    if (!user.emailVerified || !emailLower) {
      setIsAdmin(false);
      setCurrentEmployee(null);
      setPortalMode(null);
      setAuthError('Your Google account email is not verified.');
      setAuthReady(true);
      return;
    }

    let resolvedAdmin = isBootstrappedAdminEmail(emailLower);

    if (!resolvedAdmin) {
      try {
        const adminDoc = await getDoc(doc(db, 'admins', user.uid));
        if (adminDoc.exists()) {
          resolvedAdmin = true;
        } else {
          const emailDoc = await getDoc(doc(db, 'adminEmails', emailLower));
          if (emailDoc.exists()) {
            resolvedAdmin = true;
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `admins/${user.uid}`);
      }
    }

    if (resolvedAdmin) {
      try {
        const adminRef = doc(db, 'admins', user.uid);
        const existingAdmin = await getDoc(adminRef);
        if (!existingAdmin.exists()) {
          await setDoc(adminRef, {
            uid: user.uid,
            email: emailLower,
            name: (user.displayName || 'Administrator').slice(0, 120),
            role: 'admin',
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${user.uid}`);
      }
    }

    let resolvedEmployee: Employee | null = null;
    let inactiveEmployeeFound = false;

    try {
      const mapSnap = await getDoc(doc(db, 'employeeAuthMap', emailLower));
      if (mapSnap.exists()) {
        const mapData = mapSnap.data();
        if (mapData.status === 'Active' && mapData.employeeId) {
          const empSnap = await getDoc(doc(db, 'employees', mapData.employeeId));
          if (empSnap.exists()) {
            const d = empSnap.data();
            if (d.status === 'Active') {
              resolvedEmployee = {
                id: String(d.id),
                name: String(d.name),
                designation: String(d.designation),
                department: d.department,
                joiningDate: String(d.joiningDate),
                contactNumber: String(d.contactNumber),
                email: String(d.email),
                status: d.status,
                username: String(d.username),
                isDemo: Boolean(d.isDemo),
                createdAt: tsToIso(d.createdAt),
                updatedAt: tsToIso(d.updatedAt),
              };
            } else {
              inactiveEmployeeFound = true;
            }
          }
        } else if (mapData.status === 'Inactive') {
          inactiveEmployeeFound = true;
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `employeeAuthMap/${emailLower}`);
    }

    setIsAdmin(resolvedAdmin);
    setCurrentEmployee(resolvedEmployee);

    const savedMode = sessionStorage.getItem('almardas_portal_mode') as PortalMode;
    const desired = requested || requestedModeRef.current || savedMode;
    requestedModeRef.current = null;

    if (desired === 'employee') {
      if (resolvedEmployee) {
        setPortalMode('employee');
        sessionStorage.setItem('almardas_portal_mode', 'employee');
        setAuthError('');
      } else if (inactiveEmployeeFound) {
        setPortalMode(null);
        sessionStorage.removeItem('almardas_portal_mode');
        setAuthError('Your employee account is currently Inactive. Please contact HR/Admin.');
        await signOut(auth);
      } else if (resolvedAdmin) {
        setPortalMode(null);
        sessionStorage.removeItem('almardas_portal_mode');
        setAuthError(
          `No active employee profile is linked to ${emailLower}. Sign in to the Admin Panel and add your email to Employees to preview the Employee Portal.`
        );
      } else {
        setPortalMode(null);
        sessionStorage.removeItem('almardas_portal_mode');
        setAuthError(
          `No active employee record was found for ${emailLower}. Please ask your Admin to register your email in Employee Master.`
        );
        await signOut(auth);
      }
    } else if (desired === 'admin') {
      if (resolvedAdmin) {
        setPortalMode('admin');
        sessionStorage.setItem('almardas_portal_mode', 'admin');
        setAuthError('');
      } else {
        setPortalMode(null);
        sessionStorage.removeItem('almardas_portal_mode');
        setAuthError(
          `Access denied: ${emailLower} is not authorized as an Administrator.`
        );
        await signOut(auth);
      }
    } else {
      if (resolvedAdmin) {
        setPortalMode('admin');
        sessionStorage.setItem('almardas_portal_mode', 'admin');
        setAuthError('');
      } else if (resolvedEmployee) {
        setPortalMode('employee');
        sessionStorage.setItem('almardas_portal_mode', 'employee');
        setAuthError('');
      } else if (inactiveEmployeeFound) {
        setPortalMode(null);
        setAuthError('Your employee account is Inactive. Please contact HR/Admin.');
        await signOut(auth);
      } else {
        setPortalMode(null);
        setAuthError(`Account ${emailLower} is not registered in Al Mardas.`);
        await signOut(auth);
      }
    }

    setAuthReady(true);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      resolveUserIdentity(user).catch((err) => {
        console.error('Auth resolution error:', err);
        setAuthError('Failed to verify account permissions. Please try again.');
        setAuthReady(true);
      });
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = async (requestedMode: 'admin' | 'employee') => {
    setAuthError('');
    setIsSigningIn(true);
    requestedModeRef.current = requestedMode;
    sessionStorage.setItem('almardas_portal_mode', requestedMode);

    try {
      const result = await signInWithPopup(auth, googleProvider);
      await resolveUserIdentity(result.user, requestedMode);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing.');
      } else if (code === 'auth/cancelled-popup-request') {
        // Ignore duplicate click
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domain "${window.location.hostname}" is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Sign-in popup was blocked by the browser. Please allow popups for this site and try again.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const switchPortalMode = (mode: 'admin' | 'employee') => {
    if (mode === 'admin' && isAdmin) {
      setPortalMode('admin');
      sessionStorage.setItem('almardas_portal_mode', 'admin');
    } else if (mode === 'employee' && currentEmployee) {
      setPortalMode('employee');
      sessionStorage.setItem('almardas_portal_mode', 'employee');
    }
  };

  const logout = async () => {
    setAuthError('');
    requestedModeRef.current = null;
    sessionStorage.removeItem('almardas_portal_mode');
    await signOut(auth);
    setIsAdmin(false);
    setCurrentEmployee(null);
    setPortalMode(null);
  };

  const refreshIdentity = async () => {
    if (auth.currentUser) {
      await resolveUserIdentity(auth.currentUser, portalMode);
    }
  };

  const clearAuthError = () => setAuthError('');

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        isAdmin,
        hasEmployeeProfile: Boolean(currentEmployee),
        currentEmployee,
        portalMode,
        authError,
        isSigningIn,
        signInWithGoogle,
        switchPortalMode,
        clearAuthError,
        logout,
        refreshIdentity,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
