import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import {
  FileText,
  CalendarCheck,
  Clock,
  ArrowRight,
  Building2,
  Hourglass,
} from 'lucide-react';

interface EmployeeDashboardProps {
  setActiveTab: (tab: string) => void;
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({ setActiveTab }) => {
  const { currentEmployee } = useAuth();
  const { attendanceRecords, settings, monthlyApprovals } = useApp();

  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7)
  );

  const monthRecords = useMemo(() => {
    if (!currentEmployee) return [];
    return attendanceRecords
      .filter((r) => r.employeeId === currentEmployee.id && r.date.startsWith(selectedMonth))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceRecords, currentEmployee, selectedMonth]);

  if (!currentEmployee) return null;

  let presentDays = 0;
  let halfDays = 0;
  let absentDays = 0;
  let leaveDays = 0;
  let weeklyOffDays = 0;
  let pendingDays = 0;
  let totalOtHours = 0;

  monthRecords.forEach((r) => {
    if (r.attendanceStatus === 'Present') presentDays++;
    else if (r.attendanceStatus === 'Half Day') halfDays++;
    else if (r.attendanceStatus === 'Absent') absentDays++;
    else if (r.attendanceStatus === 'Pending') pendingDays++;
    else if (
      r.attendanceStatus === 'Leave' ||
      r.attendanceStatus === 'Annual Leave' ||
      r.attendanceStatus === 'Sick Leave' ||
      r.attendanceStatus === 'Public Holiday'
    ) {
      leaveDays++;
    } else if (r.attendanceStatus === 'Weekly Off') {
      weeklyOffDays++;
    }
    totalOtHours += Number(r.otHours || 0);
  });

  const isPublished = monthlyApprovals.some(
    (m) => m.monthKey === selectedMonth && m.status === 'Published'
  );

  const getStatusClass = (status: string) => {
    switch (status) {
      case 'Present':
        return 'text-emerald-700';
      case 'Absent':
        return 'text-[#81251E]';
      case 'Pending':
        return 'text-[#B99A62]';
      case 'Weekly Off':
        return 'text-zinc-600';
      default:
        return 'text-amber-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* Corporate Header Banner */}
      <div className="bg-[#641A16] rounded-xl p-6 text-white border-b-4 border-[#B99A62] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-white/85">
            <Building2 className="w-3.5 h-3.5 text-[#F5E4C3]" />
            <span>{settings.legalName} · Employee Portal</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome, {currentEmployee.name}</h1>
          <p className="text-xs sm:text-sm text-white/85">
            {currentEmployee.designation} · {currentEmployee.department} · ID:{' '}
            <span className="font-mono font-semibold text-white">{currentEmployee.id}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Select Month"
            className="h-10 bg-white/10 border border-white/25 rounded-lg px-3 text-sm font-mono text-white focus:outline-none focus:ring-2 focus:ring-white/40 [color-scheme:dark]"
          />
          <button
            type="button"
            onClick={() => setActiveTab('emp_reports')}
            className="h-10 px-4 bg-white text-[#641A16] hover:bg-[#F3F3F3] font-semibold rounded-lg text-sm inline-flex items-center gap-2 transition-colors"
          >
            <FileText className="w-4 h-4" />
            <span>Published Reports</span>
          </button>
        </div>
      </div>

      {/* Monthly KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Present</div>
          <div className="text-2xl font-bold text-emerald-700 mt-2 tabular-nums">
            {presentDays}
            {halfDays > 0 && (
              <span className="text-xs font-medium text-amber-700 ml-1">(+{halfDays}h)</span>
            )}
          </div>
          <div className="text-xs text-zinc-500 mt-1">{selectedMonth}</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Absent</div>
          <div className="text-2xl font-bold text-[#81251E] mt-2 tabular-nums">{absentDays}</div>
          <div className="text-xs text-zinc-500 mt-1">{selectedMonth}</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Leave / Holiday</div>
          <div className="text-2xl font-bold text-amber-700 mt-2 tabular-nums">{leaveDays}</div>
          <div className="text-xs text-zinc-500 mt-1">Approved / Holiday</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Weekly Off</div>
          <div className="text-2xl font-bold text-[#292929] mt-2 tabular-nums">
            {weeklyOffDays}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Rest days</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500 flex items-center justify-between">
            <span>Pending</span>
            <Hourglass className="w-3.5 h-3.5 text-[#B99A62]" />
          </div>
          <div className="text-2xl font-bold text-[#B99A62] mt-2 tabular-nums">{pendingDays}</div>
          <div className="text-xs text-zinc-500 mt-1">Awaiting confirmation</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Total OT Hours</div>
          <div className="text-2xl font-bold text-[#641A16] font-mono mt-2 tabular-nums">
            {totalOtHours.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            {isPublished ? 'Published statement ready' : 'In progress'}
          </div>
        </div>
      </div>

      {/* Recent Attendance History Table */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 bg-[#F3F3F3] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-[#292929] text-sm">
            <CalendarCheck className="w-4 h-4 text-[#641A16]" />
            <span>Recent Attendance & OT Entries ({selectedMonth})</span>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('emp_attendance')}
              className="text-[#641A16] hover:underline font-semibold inline-flex items-center gap-1"
            >
              <span>All Attendance</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('emp_ot')}
              className="text-zinc-600 hover:text-[#292929] font-semibold inline-flex items-center gap-1"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>OT Log</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs text-zinc-600 bg-[#F3F3F3]">
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">OT Hours</th>
                <th className="py-3 px-4 font-semibold">OT Type</th>
                <th className="py-3 px-4 font-semibold">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {monthRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-zinc-500 text-sm">
                    No attendance records found for {selectedMonth}.
                  </td>
                </tr>
              ) : (
                monthRecords.slice(0, 12).map((r) => (
                  <tr key={r.id} className="hover:bg-[#F3F3F3]/60">
                    <td className="py-3 px-4 font-mono text-[#292929]">{r.date}</td>
                    <td className="py-3 px-4">
                      <span className={`text-xs font-semibold ${getStatusClass(r.attendanceStatus)}`}>
                        {r.attendanceStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#641A16] text-right">
                      {r.otHours > 0 ? `${Number(r.otHours).toFixed(2)}h` : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-600">
                      {r.otHours > 0 ? r.otType : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-500">{r.remarks || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
