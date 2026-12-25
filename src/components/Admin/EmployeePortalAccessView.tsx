import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { UserCheck, ArrowRight, Users, ShieldCheck } from 'lucide-react';

interface EmployeePortalAccessViewProps {
  setActiveTab: (tab: string) => void;
}

export const EmployeePortalAccessView: React.FC<EmployeePortalAccessViewProps> = ({
  setActiveTab,
}) => {
  const { firebaseUser, hasEmployeeProfile, currentEmployee, switchPortalMode } = useAuth();

  if (hasEmployeeProfile && currentEmployee) {
    return (
      <div className="bg-white rounded-xl border border-zinc-200 p-8 max-w-2xl mx-auto space-y-4">
        <div className="flex items-center gap-2.5 text-[#641A16]">
          <UserCheck className="w-6 h-6" />
          <h1 className="text-lg font-bold text-[#292929]">Employee Self-Service Portal</h1>
        </div>
        <p className="text-sm text-zinc-600 leading-relaxed">
          Your signed-in account (<strong>{firebaseUser?.email}</strong>) is linked to employee{' '}
          <strong>
            {currentEmployee.name} ({currentEmployee.id})
          </strong>
          . Switch to the Employee Portal view to inspect personal attendance, OT logs, and
          published monthly A4 PDF statements.
        </p>
        <button
          type="button"
          onClick={() => {
            switchPortalMode('employee');
            setActiveTab('emp_dashboard');
          }}
          className="h-10 px-5 bg-[#641A16] hover:bg-[#81251E] text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2 transition-colors"
        >
          <span>Open Employee Portal View</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-zinc-200 p-8 max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-2.5 text-[#641A16]">
        <ShieldCheck className="w-6 h-6" />
        <h1 className="text-lg font-bold text-[#292929]">Employee Portal Access</h1>
      </div>

      <p className="text-sm text-zinc-600 leading-relaxed">
        Employees sign in with Google on the main login screen using their registered email in
        Employee Master. Only active employees are granted access, and security rules restrict each
        employee to their own attendance, OT records, and Published monthly PDF statements.
      </p>

      <div className="p-4 rounded-lg bg-[#F3F3F3] border border-zinc-200 text-xs text-zinc-700 space-y-1.5">
        <div>
          Current Admin Account: <strong className="text-[#292929]">{firebaseUser?.email}</strong>
        </div>
        <div>
          To preview the Employee Portal yourself, register an active employee record with{' '}
          <strong>{firebaseUser?.email}</strong> in the Employees directory.
        </div>
      </div>

      <button
        type="button"
        onClick={() => setActiveTab('employees')}
        className="h-10 px-5 bg-[#641A16] hover:bg-[#81251E] text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2 transition-colors"
      >
        <Users className="w-4 h-4" />
        <span>Go to Employees Directory</span>
      </button>
    </div>
  );
};
