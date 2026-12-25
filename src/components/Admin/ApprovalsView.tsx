import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../Shared/ConfirmModal';
import {
  CheckCircle2,
  Lock,
  Unlock,
  Send,
  AlertCircle,
  Loader2,
  Calendar,
} from 'lucide-react';

export const ApprovalsView: React.FC = () => {
  const {
    employees,
    attendanceRecords,
    monthlyApprovals,
    getMonthApproval,
    ensureMonthLoaded,
    approveMonth,
    publishMonth,
    reopenMonth,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'Admin';

  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [notes, setNotes] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [confirmType, setConfirmType] = useState<'approve' | 'publish' | 'reopen' | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    ensureMonthLoaded(selectedMonth);
  }, [selectedMonth, ensureMonthLoaded]);

  const currentApproval = getMonthApproval(selectedMonth);
  const currentStatus = currentApproval?.status || 'Open';

  const monthStats = useMemo(() => {
    const recs = attendanceRecords.filter((r) => r.date.startsWith(selectedMonth));
    let present = 0,
      absent = 0,
      leave = 0,
      pending = 0,
      totalOt = 0;

    recs.forEach((r) => {
      if (r.attendanceStatus === 'Present' || r.attendanceStatus === 'Half Day') present++;
      else if (r.attendanceStatus === 'Absent') absent++;
      else if (r.attendanceStatus === 'Pending') pending++;
      else if (
        r.attendanceStatus === 'Leave' ||
        r.attendanceStatus === 'Annual Leave' ||
        r.attendanceStatus === 'Sick Leave' ||
        r.attendanceStatus === 'Public Holiday'
      ) {
        leave++;
      }
      totalOt += Number(r.otHours || 0);
    });

    const activeStaff = employees.filter((e) => e.status === 'Active').length;
    return {
      totalEntries: recs.length,
      present,
      absent,
      leave,
      pending,
      totalOt,
      activeStaff,
    };
  }, [attendanceRecords, employees, selectedMonth]);

  const handleConfirmedAction = async () => {
    if (!confirmType) return;
    setBusy(true);
    setErrorMsg('');
    setFeedback('');
    try {
      if (confirmType === 'approve') {
        await approveMonth(selectedMonth, notes, actorName);
        setFeedback(`Month ${selectedMonth} has been marked Approved.`);
      } else if (confirmType === 'publish') {
        await publishMonth(selectedMonth, notes, actorName);
        setFeedback(
          `Month ${selectedMonth} is now Published to the Employee Portal and locked for edits.`
        );
      } else if (confirmType === 'reopen') {
        await reopenMonth(selectedMonth, notes, actorName);
        setFeedback(`Month ${selectedMonth} has been reopened for attendance & OT edits.`);
      }
      setNotes('');
      setConfirmType(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
      setConfirmType(null);
    } finally {
      setBusy(false);
    }
  };

  const statusStyle = (status: string) => {
    if (status === 'Published') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (status === 'Approved') return 'bg-[#B99A62]/15 text-[#292929] border-[#B99A62]';
    return 'bg-[#F3F3F3] text-zinc-700 border-zinc-300';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[#641A16]" />
            <span>Monthly Approvals & Report Publishing</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Verify monthly attendance and OT totals, approve the register, and publish official statements to Employees.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-[#F3F3F3] px-3 h-10 rounded-lg border border-zinc-200">
          <Calendar className="w-4 h-4 text-[#641A16]" />
          <label htmlFor="app-month" className="text-xs font-semibold text-zinc-600">
            Month:
          </label>
          <input
            id="app-month"
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-transparent text-sm font-mono font-semibold text-[#292929] focus:outline-none"
          />
        </div>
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

      {/* Selected Month Verification Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-zinc-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4">
            <div>
              <h2 className="text-base font-bold text-[#292929]">
                Month Summary: <span className="font-mono">{selectedMonth}</span>
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Employees can only download statements for Published months.
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-md border text-xs font-bold ${statusStyle(
                currentStatus
              )}`}
            >
              {currentStatus}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 tabular-nums">
            <div className="p-4 rounded-lg bg-[#F3F3F3] border border-zinc-200">
              <div className="text-xs text-zinc-500">Logged Entries</div>
              <div className="text-xl font-bold text-[#292929] mt-1">{monthStats.totalEntries}</div>
            </div>
            <div className="p-4 rounded-lg bg-[#F3F3F3] border border-zinc-200">
              <div className="text-xs text-zinc-500">Present Shifts</div>
              <div className="text-xl font-bold text-emerald-700 mt-1">{monthStats.present}</div>
            </div>
            <div className="p-4 rounded-lg bg-[#F3F3F3] border border-zinc-200">
              <div className="text-xs text-zinc-500">Absent / Leave</div>
              <div className="text-xl font-bold text-[#81251E] mt-1">
                {monthStats.absent} / {monthStats.leave}
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#F3F3F3] border border-zinc-200">
              <div className="text-xs text-zinc-500">Pending Entries</div>
              <div className="text-xl font-bold text-[#B99A62] mt-1">{monthStats.pending}</div>
            </div>
            <div className="p-4 rounded-lg bg-[#F3F3F3] border border-zinc-200">
              <div className="text-xs text-zinc-500">Active Workforce</div>
              <div className="text-xl font-bold text-[#292929] mt-1">{monthStats.activeStaff}</div>
            </div>
            <div className="p-4 rounded-lg bg-[#F3F3F3] border border-zinc-200">
              <div className="text-xs text-zinc-500">Total OT Hours</div>
              <div className="text-xl font-bold font-mono text-[#641A16] mt-1">
                {monthStats.totalOt.toFixed(2)}h
              </div>
            </div>
          </div>

          {monthStats.pending > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                There are {monthStats.pending} Pending record(s) in {selectedMonth}. Review Daily
                Records before publishing if all shifts should be finalized.
              </span>
            </div>
          )}
        </div>

        {/* Action Panel */}
        <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-[#292929]">Workflow Actions</h2>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">
                Approval / Publish / Reopen Notes
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional audit note (recorded in approval history)..."
                className="w-full p-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-xs text-[#292929] focus:outline-none focus:ring-2 focus:ring-[#641A16]"
              />
            </div>

            {currentApproval && (
              <div className="p-3 bg-[#F3F3F3] rounded-lg border border-zinc-200 text-xs space-y-1 text-zinc-600">
                <div>
                  Last updated by: <strong className="text-[#292929]">{currentApproval.updatedBy}</strong>
                </div>
                {currentApproval.approvedBy && (
                  <div>Approved by: {currentApproval.approvedBy}</div>
                )}
                {currentApproval.publishedBy && (
                  <div>Published by: {currentApproval.publishedBy}</div>
                )}
                {currentApproval.notes && <div>Note: {currentApproval.notes}</div>}
              </div>
            )}
          </div>

          <div className="space-y-2.5 pt-2">
            {currentStatus === 'Open' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmType('approve')}
                className="w-full h-10 px-4 bg-[#292929] hover:bg-zinc-800 text-white font-semibold rounded-lg text-xs inline-flex items-center justify-center gap-2 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approve Month</span>
              </button>
            )}

            {currentStatus !== 'Published' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmType('publish')}
                className="w-full h-10 px-4 bg-[#641A16] hover:bg-[#81251E] text-white font-semibold rounded-lg text-xs inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>Publish to Employee Portal (Lock Month)</span>
              </button>
            )}

            {currentStatus !== 'Open' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmType('reopen')}
                className="w-full h-10 px-4 bg-[#F3F3F3] hover:bg-zinc-200 border border-zinc-300 text-[#292929] font-semibold rounded-lg text-xs inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Unlock className="w-4 h-4 text-[#641A16]" />
                <span>Reopen Month for Edits</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Approval History Table */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 bg-[#F3F3F3] font-bold text-sm text-[#292929]">
          Monthly Approval & Publishing History
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-[#F3F3F3] text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4">Month</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Approved By</th>
                <th className="py-3 px-4">Published By</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4 text-right">Select</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {monthlyApprovals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500 text-sm">
                    No monthly approvals recorded yet. Select a month above to approve or publish.
                  </td>
                </tr>
              ) : (
                monthlyApprovals.map((m) => (
                  <tr key={m.monthKey} className="hover:bg-[#F3F3F3]/60">
                    <td className="py-3 px-4 font-mono font-bold text-[#292929]">{m.monthKey}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded border text-xs font-semibold ${statusStyle(
                          m.status
                        )}`}
                      >
                        {m.status === 'Published' && <Lock className="w-3 h-3" />}
                        <span>{m.status}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-600">{m.approvedBy || '—'}</td>
                    <td className="py-3 px-4 text-xs text-zinc-600">{m.publishedBy || '—'}</td>
                    <td className="py-3 px-4 text-xs text-zinc-500 max-w-[260px] truncate">
                      {m.notes || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedMonth(m.monthKey)}
                        className="text-xs font-semibold text-[#641A16] hover:underline"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmType)}
        title={
          confirmType === 'approve'
            ? `Approve ${selectedMonth}`
            : confirmType === 'publish'
            ? `Publish ${selectedMonth} to Employee Portal`
            : `Reopen ${selectedMonth}`
        }
        message={
          confirmType === 'approve'
            ? `Mark ${selectedMonth} attendance and OT totals as Approved?`
            : confirmType === 'publish'
            ? `Publishing ${selectedMonth} locks all attendance and OT entries for that month and allows employees to download their official PDF statements.`
            : `Reopening ${selectedMonth} unlocks attendance & OT edits and temporarily hides published statements until republished.`
        }
        confirmLabel={
          confirmType === 'approve'
            ? 'Confirm Approval'
            : confirmType === 'publish'
            ? 'Publish & Lock Month'
            : 'Reopen Month'
        }
        destructive={confirmType === 'reopen'}
        busy={busy}
        onConfirm={handleConfirmedAction}
        onCancel={() => setConfirmType(null)}
      />
    </div>
  );
};
