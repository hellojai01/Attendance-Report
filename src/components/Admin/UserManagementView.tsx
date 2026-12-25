import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../../mockData';
import { Employee } from '../../types';
import { Pagination } from '../Shared/Pagination';
import { ConfirmModal } from '../Shared/ConfirmModal';
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  Search,
  Users,
  CheckCircle2,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';

interface UserManagementViewProps {
  setActiveTab: (tab: string) => void;
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({ setActiveTab }) => {
  const {
    adminEmails,
    addAdminEmail,
    removeAdminEmail,
    employees,
    toggleEmployeeStatus,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'Admin';

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [empSearch, setEmpSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [confirmAdminRevoke, setConfirmAdminRevoke] = useState<string | null>(null);
  const [confirmEmpToggle, setConfirmEmpToggle] = useState<Employee | null>(null);
  const [busy, setBusy] = useState(false);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setErrorMsg('');
    const cleaned = newEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setErrorMsg('Enter a valid Google email address.');
      return;
    }
    try {
      await addAdminEmail(cleaned, newName.trim() || 'Administrator', actorName);
      setFeedback(`Granted Administrator access to ${cleaned}.`);
      setNewEmail('');
      setNewName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add admin.');
    }
  };

  const handleRevokeAdmin = async () => {
    if (!confirmAdminRevoke) return;
    setBusy(true);
    setFeedback('');
    setErrorMsg('');
    try {
      await removeAdminEmail(confirmAdminRevoke, actorName);
      setFeedback(`Revoked Administrator access for ${confirmAdminRevoke}.`);
      setConfirmAdminRevoke(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to revoke admin.');
      setConfirmAdminRevoke(null);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleEmployee = async () => {
    if (!confirmEmpToggle) return;
    setBusy(true);
    setFeedback('');
    setErrorMsg('');
    try {
      await toggleEmployeeStatus(confirmEmpToggle.id, actorName);
      setFeedback(
        `Updated portal access for ${confirmEmpToggle.name} (${confirmEmpToggle.id}).`
      );
      setConfirmEmpToggle(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update employee status.');
      setConfirmEmpToggle(null);
    } finally {
      setBusy(false);
    }
  };

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (statusFilter !== 'All' && e.status !== statusFilter) return false;
      if (!q) return true;
      return (
        e.id.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
      );
    });
  }, [employees, empSearch, statusFilter]);

  const paginatedEmployees = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, page, pageSize]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#641A16]" />
            <span>User & Role Access Management</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Control Administrator permissions and audit Employee Portal Google Sign-In credentials.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('employees')}
          className="h-10 px-4 bg-[#F3F3F3] hover:bg-zinc-200 border border-zinc-200 text-[#292929] font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
        >
          <Users className="w-4 h-4 text-[#641A16]" />
          <span>Open Employee Directory</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-[#81251E] text-xs sm:text-sm rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Authorized Administrators */}
        <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#292929]">Authorized Administrators</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Admins can manage employees, attendance, OT, approvals, and settings.
            </p>
          </div>

          <div className="p-3 bg-[#F3F3F3] rounded-lg border border-zinc-200 text-xs">
            <span className="text-zinc-500">Primary Owner:</span>{' '}
            <strong className="text-[#292929] break-all">{BOOTSTRAPPED_ADMIN_EMAIL}</strong>
          </div>

          <form onSubmit={handleAddAdmin} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Google Email <span className="text-[#81251E]">*</span>
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="admin@company.com"
                className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="HR Manager"
                className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
              />
            </div>
            <button
              type="submit"
              className="w-full h-10 bg-[#641A16] hover:bg-[#81251E] text-white font-semibold rounded-lg text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>Grant Admin Access</span>
            </button>
          </form>

          <div className="pt-2 border-t border-zinc-200 space-y-2">
            <div className="text-xs font-semibold text-zinc-500">
              Additional Admin Accounts ({adminEmails.length})
            </div>
            {adminEmails.length === 0 ? (
              <div className="text-xs text-zinc-500 py-2">
                Only the primary owner has admin access right now.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {adminEmails.map((adm) => (
                  <div
                    key={adm.email}
                    className="p-2.5 bg-[#F3F3F3] rounded-lg border border-zinc-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#292929] truncate">{adm.email}</div>
                      {adm.name && <div className="text-zinc-500 truncate">{adm.name}</div>}
                    </div>
                    {adm.email !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && (
                      <button
                        type="button"
                        onClick={() => setConfirmAdminRevoke(adm.email)}
                        className="p-1.5 text-zinc-500 hover:text-[#81251E] rounded"
                        title="Revoke Admin Access"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Employee Portal Access Directory */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col">
          <div className="p-5 border-b border-zinc-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#292929]">
                  Employee Portal Access Mapping
                </h2>
                <p className="text-xs text-zinc-500">
                  Active employees sign in with Google using their registered corporate/personal email.
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-500 tabular-nums">
                {filteredEmployees.length} accounts
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={empSearch}
                  onChange={(e) => {
                    setEmpSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search employee name, ID, or email..."
                  className="w-full h-10 pl-9 pr-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'All' | 'Active' | 'Inactive');
                  setPage(1);
                }}
                className="h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active Portal Access</option>
                <option value="Inactive">Inactive / Blocked</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-[#F3F3F3] text-xs text-zinc-600 font-semibold">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Sign-In Email</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Portal Access</th>
                  <th className="py-3 px-4 text-right">Toggle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {paginatedEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-zinc-500 text-sm">
                      No employee portal accounts found.
                    </td>
                  </tr>
                ) : (
                  paginatedEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-[#F3F3F3]/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#292929]">{emp.name}</div>
                        <div className="text-xs font-mono text-zinc-500">{emp.id}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-700 break-all">{emp.email}</td>
                      <td className="py-3 px-4 text-xs text-zinc-600">{emp.department}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold ${
                            emp.status === 'Active' ? 'text-emerald-700' : 'text-[#81251E]'
                          }`}
                        >
                          {emp.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmEmpToggle(emp)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#292929] hover:text-[#641A16]"
                          title={
                            emp.status === 'Active'
                              ? 'Disable Employee Portal Access'
                              : 'Restore Employee Portal Access'
                          }
                        >
                          {emp.status === 'Active' ? (
                            <ToggleRight className="w-5 h-5 text-emerald-700" />
                          ) : (
                            <ToggleLeft className="w-5 h-5 text-zinc-400" />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            totalItems={filteredEmployees.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmAdminRevoke)}
        title="Revoke Admin Permissions"
        message={`Remove administrator privileges from ${confirmAdminRevoke}? They will no longer be able to access the Admin panel.`}
        confirmLabel="Revoke Access"
        destructive
        busy={busy}
        onConfirm={handleRevokeAdmin}
        onCancel={() => setConfirmAdminRevoke(null)}
      />

      <ConfirmModal
        open={Boolean(confirmEmpToggle)}
        title={
          confirmEmpToggle?.status === 'Active'
            ? 'Deactivate Employee Access'
            : 'Activate Employee Access'
        }
        message={
          confirmEmpToggle
            ? `Change status of ${confirmEmpToggle.name} (${confirmEmpToggle.id}) to ${
                confirmEmpToggle.status === 'Active' ? 'Inactive' : 'Active'
              }? Inactive employees cannot sign into the Employee Portal.`
            : ''
        }
        confirmLabel={confirmEmpToggle?.status === 'Active' ? 'Deactivate' : 'Activate'}
        destructive={confirmEmpToggle?.status === 'Active'}
        busy={busy}
        onConfirm={handleToggleEmployee}
        onCancel={() => setConfirmEmpToggle(null)}
      />
    </div>
  );
};
