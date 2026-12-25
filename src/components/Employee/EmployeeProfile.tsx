import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { User, ShieldCheck, Building2 } from 'lucide-react';

export const EmployeeProfile: React.FC = () => {
  const { currentEmployee, firebaseUser } = useAuth();
  const { settings } = useApp();

  if (!currentEmployee) return null;

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-zinc-200">
        <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
          <User className="w-5 h-5 text-[#641A16]" />
          <span>My Employee Profile</span>
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          Registered employment details and verified Google Sign-In identity.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
          <h2 className="text-sm font-bold text-[#292929] pb-3 border-b border-zinc-200">
            Personal & Job Information
          </h2>

          <dl className="divide-y divide-zinc-100 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-zinc-500 font-medium">Employee ID</dt>
              <dd className="font-mono font-bold text-[#292929]">{currentEmployee.id}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-zinc-500 font-medium">Full Name</dt>
              <dd className="font-semibold text-[#292929]">{currentEmployee.name}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-zinc-500 font-medium">Department</dt>
              <dd className="text-zinc-800">{currentEmployee.department}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-zinc-500 font-medium">Designation</dt>
              <dd className="text-zinc-800">{currentEmployee.designation}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-zinc-500 font-medium">Joining Date</dt>
              <dd className="font-mono text-zinc-800 tabular-nums">
                {currentEmployee.joiningDate}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-zinc-500 font-medium">Contact Number</dt>
              <dd className="font-mono text-zinc-800 tabular-nums">
                {currentEmployee.contactNumber || '—'}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-zinc-500 font-medium">Registered Email</dt>
              <dd className="text-zinc-800">{currentEmployee.email}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-zinc-500 font-medium">Employment Status</dt>
              <dd>
                <span className="text-xs font-semibold text-emerald-700">
                  {currentEmployee.status}
                </span>
              </dd>
            </div>
          </dl>
        </div>

        <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-5">
          <h2 className="text-sm font-bold text-[#292929] pb-3 border-b border-zinc-200 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#641A16]" />
            <span>Portal Access & Security</span>
          </h2>

          <div className="p-4 bg-[#F3F3F3] border border-zinc-200 rounded-lg space-y-2">
            <div className="text-xs font-semibold text-zinc-500">Verified Google Account</div>
            <div className="text-sm font-semibold text-[#292929]">
              {firebaseUser?.email || currentEmployee.email}
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Your portal access is protected by Google Sign-In and server-side security rules.
              Only your personal attendance, overtime records, and published statements are visible.
            </p>
          </div>

          <div className="p-4 bg-[#F3F3F3] border border-zinc-200 rounded-lg space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#292929]">
              <Building2 className="w-4 h-4 text-[#641A16]" />
              <span>Need to update profile details?</span>
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Contact HR / Administration at{' '}
              <span className="font-semibold text-[#292929]">{settings.email}</span> or{' '}
              <span className="font-semibold text-[#292929]">{settings.phone}</span> if any
              personal or department information needs updating.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
