import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { OFFICIAL_LOGO_URL } from '../mockData';
import { ShieldCheck, UserCheck, AlertCircle, Loader2, LogIn } from 'lucide-react';

export const LoginModal: React.FC = () => {
  const { signInWithGoogle, authError, clearAuthError, isSigningIn } = useAuth();
  const [mode, setMode] = useState<'admin' | 'employee'>('admin');

  const handleTabSwitch = (nextMode: 'admin' | 'employee') => {
    setMode(nextMode);
    clearAuthError();
  };

  return (
    <div className="min-h-screen bg-[#F3F3F3] flex flex-col justify-center items-center p-6">
      <div className="max-w-md w-full bg-white rounded-xl border border-zinc-200 overflow-hidden shadow-sm">
        {/* Header: Logo ONLY (no text name) */}
        <div className="bg-white border-b border-zinc-200 px-6 py-7 flex flex-col items-center justify-center">
          <img
            src={OFFICIAL_LOGO_URL}
            alt="Company Logo"
            referrerPolicy="no-referrer"
            className="h-14 w-auto max-w-[240px] object-contain"
          />
        </div>

        {/* Portal Selector */}
        <div className="flex border-b border-zinc-200 bg-[#F3F3F3]">
          <button
            type="button"
            onClick={() => handleTabSwitch('admin')}
            className={`flex-1 py-3.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
              mode === 'admin'
                ? 'bg-white text-[#641A16] border-b-2 border-[#641A16]'
                : 'text-zinc-500 hover:text-[#292929]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Admin Portal</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabSwitch('employee')}
            className={`flex-1 py-3.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
              mode === 'employee'
                ? 'bg-white text-[#641A16] border-b-2 border-[#641A16]'
                : 'text-zinc-500 hover:text-[#292929]'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Employee Portal</span>
          </button>
        </div>

        {/* Sign In Body */}
        <div className="p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="text-lg font-bold text-[#292929]">
              {mode === 'admin' ? 'Administrator Sign In' : 'Employee Self-Service Sign In'}
            </h1>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              {mode === 'admin'
                ? 'Sign in with your authorized Google administrator account to manage employees, attendance, overtime, approvals, and reports.'
                : 'Sign in with the Google email registered in your employee profile to view your attendance, overtime, and published reports.'}
            </p>
          </div>

          {authError && (
            <div className="p-3 bg-red-50 border border-red-200 text-[#81251E] text-xs rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#641A16] mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => signInWithGoogle(mode)}
            className="w-full h-11 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-60 text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            {isSigningIn ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying Account...</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>
                  {mode === 'admin' ? 'Continue with Google (Admin)' : 'Continue with Google (Employee)'}
                </span>
              </>
            )}
          </button>

          <div className="pt-4 border-t border-zinc-100 text-xs text-zinc-500">
            {mode === 'admin'
              ? 'Protected by Firebase Authentication and Firestore security rules.'
              : 'Employees can access only their own records and published monthly statements.'}
          </div>
        </div>
      </div>
    </div>
  );
};
