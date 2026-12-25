import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  Users,
  UserCheck,
  UserX,
  Calendar,
  Clock,
  ArrowRight,
  FileSpreadsheet,
  FileText,
  AlertTriangle,
  Loader2,
  Hourglass,
  CheckCircle2,
} from 'lucide-react';

interface AdminDashboardProps {
  setActiveTab: (tab: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ setActiveTab }) => {
  const {
    employees,
    attendanceRecords,
    verifiedDemoEmployees,
    verifiedDemoAttendanceCount,
    flaggedReviewEmployees,
    dataLoading,
    ensureMonthLoaded,
    removeVerifiedDemoData,
    getMonthApproval,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'Admin';

  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [cleaningDemo, setCleaningDemo] = useState(false);
  const [cleanupFeedback, setCleanupFeedback] = useState('');

  const selectedMonth = selectedDate.slice(0, 7);

  useEffect(() => {
    ensureMonthLoaded(selectedMonth);
  }, [selectedMonth, ensureMonthLoaded]);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === 'Active'),
    [employees]
  );

  const todayRecords = useMemo(
    () => attendanceRecords.filter((r) => r.date === selectedDate),
    [attendanceRecords, selectedDate]
  );

  const dailyStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    let weeklyOff = 0;
    let halfDay = 0;
    let explicitPending = 0;
    let otEmployees = 0;
    let totalOtHours = 0;

    const recordedIds = new Set<string>();

    todayRecords.forEach((r) => {
      recordedIds.add(r.employeeId);
      if (r.attendanceStatus === 'Present') present++;
      else if (r.attendanceStatus === 'Absent') absent++;
      else if (
        r.attendanceStatus === 'Leave' ||
        r.attendanceStatus === 'Annual Leave' ||
        r.attendanceStatus === 'Sick Leave' ||
        r.attendanceStatus === 'Public Holiday'
      ) {
        leave++;
      } else if (r.attendanceStatus === 'Weekly Off') weeklyOff++;
      else if (r.attendanceStatus === 'Half Day') halfDay++;
      else if (r.attendanceStatus === 'Pending') explicitPending++;

      const ot = Number(r.otHours || 0);
      if (ot > 0) {
        otEmployees++;
        totalOtHours += ot;
      }
    });

    // Unmarked active employees remain Pending (never converted to Absent)
    const unmarkedActive = activeEmployees.filter((e) => !recordedIds.has(e.id)).length;
    const pending = explicitPending + unmarkedActive;

    return {
      present,
      absent,
      leave,
      weeklyOff,
      halfDay,
      pending,
      otEmployees,
      totalOtHours,
    };
  }, [todayRecords, activeEmployees]);

  const monthlyStats = useMemo(() => {
    const monthRecords = attendanceRecords.filter((r) => r.date.startsWith(selectedMonth));
    let monthlyAttendance = 0;
    let totalOt = 0;
    let normalOt = 0;
    let holidayOt = 0;
    let otherOt = 0;

    const deptMap: Record<string, { present: number; absent: number; leave: number; ot: number }> = {};

    monthRecords.forEach((r) => {
      if (r.attendanceStatus === 'Present' || r.attendanceStatus === 'Half Day') {
        monthlyAttendance++;
      }
      const ot = Number(r.otHours || 0);
      totalOt += ot;
      if (r.otType === 'Normal OT') normalOt += ot;
      else if (r.otType === 'Holiday OT') holidayOt += ot;
      else otherOt += ot;

      if (!deptMap[r.department]) {
        deptMap[r.department] = { present: 0, absent: 0, leave: 0, ot: 0 };
      }
      if (r.attendanceStatus === 'Present' || r.attendanceStatus === 'Half Day') {
        deptMap[r.department].present++;
      } else if (r.attendanceStatus === 'Absent') {
        deptMap[r.department].absent++;
      } else if (
        r.attendanceStatus === 'Leave' ||
        r.attendanceStatus === 'Annual Leave' ||
        r.attendanceStatus === 'Sick Leave' ||
        r.attendanceStatus === 'Public Holiday'
      ) {
        deptMap[r.department].leave++;
      }
      deptMap[r.department].ot += ot;
    });

    const maxDeptOt = Math.max(1, ...Object.values(deptMap).map((d) => d.ot));
    const maxDeptPresent = Math.max(1, ...Object.values(deptMap).map((d) => d.present));

    return {
      monthlyAttendance,
      totalOt,
      normalOt,
      holidayOt,
      otherOt,
      deptBreakdown: Object.entries(deptMap),
      maxDeptOt,
      maxDeptPresent,
    };
  }, [attendanceRecords, selectedMonth]);

  const monthApproval = getMonthApproval(selectedMonth);

  const handleCleanupVerifiedDemo = async () => {
    setCleaningDemo(true);
    setCleanupFeedback('');
    try {
      const res = await removeVerifiedDemoData(actorName);
      setCleanupFeedback(
        `Safely removed ${res.employeesRemoved} verified demo employee(s) and ${res.attendanceRemoved} demo attendance record(s).`
      );
    } finally {
      setCleaningDemo(false);
    }
  };

  const hasDemoWarning =
    verifiedDemoEmployees.length > 0 ||
    verifiedDemoAttendanceCount > 0 ||
    flaggedReviewEmployees.length > 0;

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] tracking-tight">
            Operations Attendance & Overtime Dashboard
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Live database figures for {selectedDate} and monthly summary for {selectedMonth}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 bg-[#F3F3F3] px-3 h-10 rounded-lg border border-zinc-200">
            <label htmlFor="dash-date" className="text-xs font-semibold text-zinc-600">
              Date:
            </label>
            <input
              id="dash-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-[#292929] font-mono font-semibold text-sm focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className="h-10 px-4 bg-[#641A16] hover:bg-[#81251E] text-white font-semibold rounded-lg text-sm whitespace-nowrap transition-colors"
          >
            Mark Daily Attendance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ot_management')}
            className="h-10 px-4 bg-[#292929] hover:bg-zinc-800 text-white font-semibold rounded-lg text-sm whitespace-nowrap transition-colors"
          >
            Manage OT
          </button>
        </div>
      </div>

      {/* Data Hygiene Alert if legacy/demo records exist in Firestore */}
      {hasDemoWarning && (
        <div className="bg-white rounded-xl border border-[#B99A62] p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#B99A62] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#292929] space-y-1">
              <div className="font-semibold">
                Test / Legacy Data Detected in Database (Excluded from Production Metrics)
              </div>
              <p className="text-zinc-600">
                {verifiedDemoEmployees.length > 0 || verifiedDemoAttendanceCount > 0
                  ? `${verifiedDemoEmployees.length} verified demo employee(s) and ${verifiedDemoAttendanceCount} demo attendance record(s) are still stored in Firestore. `
                  : ''}
                {flaggedReviewEmployees.length > 0
                  ? `${flaggedReviewEmployees.length} unflagged record(s) match legacy test patterns and are preserved for manual admin review in Employees.`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(verifiedDemoEmployees.length > 0 || verifiedDemoAttendanceCount > 0) && (
              <button
                type="button"
                disabled={cleaningDemo}
                onClick={handleCleanupVerifiedDemo}
                className="h-9 px-3.5 bg-[#81251E] hover:bg-[#641A16] text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                {cleaningDemo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Remove Verified Demo Records</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="h-9 px-3.5 bg-[#F3F3F3] hover:bg-zinc-200 text-[#292929] font-semibold rounded-lg text-xs transition-colors"
            >
              Review in Settings
            </button>
          </div>
        </div>
      )}

      {cleanupFeedback && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{cleanupFeedback}</span>
        </div>
      )}

      {/* Professional Empty State when no real employees exist */}
      {!dataLoading && employees.length === 0 && (
        <div className="bg-white rounded-xl border border-zinc-200 p-8 text-center space-y-3">
          <Users className="w-8 h-8 text-[#641A16] mx-auto" />
          <h2 className="text-base font-bold text-[#292929]">
            No employee records found. Add employees to get started.
          </h2>
          <p className="text-sm text-zinc-500 max-w-lg mx-auto">
            Add employees individually or import your staff roster via Excel in the Employees module.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('employees')}
              className="h-10 px-5 bg-[#641A16] hover:bg-[#81251E] text-white font-semibold rounded-lg text-sm transition-colors"
            >
              Go to Employees
            </button>
          </div>
        </div>
      )}

      {/* 12 Standardized Desktop KPI Cards (4x3 grid on xl, 3x4 on md, 2x6 on mobile) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Total Employees</span>
            <Users className="w-4 h-4 text-[#641A16]" />
          </div>
          <div className="text-2xl font-bold text-[#292929] tabular-nums mt-2">
            {employees.length}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Registered workforce</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Active Employees</span>
            <UserCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-[#292929] tabular-nums mt-2">
            {activeEmployees.length}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Eligible for daily entry</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Present Today</span>
            <UserCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-2">
            {dailyStats.present}
          </div>
          <div className="text-xs text-zinc-500 mt-1">{selectedDate}</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Absent Today</span>
            <UserX className="w-4 h-4 text-[#81251E]" />
          </div>
          <div className="text-2xl font-bold text-[#81251E] tabular-nums mt-2">
            {dailyStats.absent}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Confirmed absent</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Leave Today</span>
            <Calendar className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-bold text-amber-700 tabular-nums mt-2">
            {dailyStats.leave}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Approved / Holiday</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Weekly Off</span>
            <Calendar className="w-4 h-4 text-zinc-500" />
          </div>
          <div className="text-2xl font-bold text-[#292929] tabular-nums mt-2">
            {dailyStats.weeklyOff}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Scheduled rest day</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Half Day</span>
            <Clock className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-bold text-amber-700 tabular-nums mt-2">
            {dailyStats.halfDay}
          </div>
          <div className="text-xs text-zinc-500 mt-1">{selectedDate}</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Pending Attendance</span>
            <Hourglass className="w-4 h-4 text-[#B99A62]" />
          </div>
          <div className="text-2xl font-bold text-[#292929] tabular-nums mt-2">
            {dailyStats.pending}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Unmarked (not counted absent)</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">OT Employees</span>
            <Users className="w-4 h-4 text-[#641A16]" />
          </div>
          <div className="text-2xl font-bold text-[#292929] tabular-nums mt-2">
            {dailyStats.otEmployees}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Staff with OT on {selectedDate}</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Total OT Hours</span>
            <Clock className="w-4 h-4 text-[#641A16]" />
          </div>
          <div className="text-2xl font-bold text-[#641A16] font-mono tabular-nums mt-2">
            {dailyStats.totalOtHours.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">Logged on {selectedDate}</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Monthly Attendance</span>
            <Calendar className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-2">
            {monthlyStats.monthlyAttendance}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Present shifts in {selectedMonth}</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-semibold">Monthly OT Summary</span>
            <Clock className="w-4 h-4 text-[#641A16]" />
          </div>
          <div className="text-2xl font-bold text-[#641A16] font-mono tabular-nums mt-2">
            {monthlyStats.totalOt.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">Total OT in {selectedMonth}</div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 Columns: Daily Snapshot + Real Department Chart */}
        <div className="xl:col-span-2 space-y-6">
          {/* Daily Attendance Snapshot Table */}
          <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#292929]">
                  Daily Attendance Snapshot ({selectedDate})
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Showing first 8 active employees. Open Attendance for full batch control.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('attendance')}
                className="text-xs font-semibold text-[#641A16] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Open Attendance Sheet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs text-zinc-500 font-semibold bg-[#F3F3F3]">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">OT Hours</th>
                    <th className="py-3 px-4">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {activeEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-zinc-500 text-sm">
                        No active employees in database.
                      </td>
                    </tr>
                  ) : (
                    activeEmployees.slice(0, 8).map((emp) => {
                      const rec = todayRecords.find((r) => r.employeeId === emp.id);
                      const status = rec ? rec.attendanceStatus : 'Pending';
                      const ot = rec ? rec.otHours : 0;
                      return (
                        <tr key={emp.id} className="hover:bg-[#F3F3F3]/60">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#292929]">{emp.name}</div>
                            <div className="text-xs font-mono text-zinc-500">{emp.id}</div>
                          </td>
                          <td className="py-3 px-4 text-zinc-700">{emp.department}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-xs font-semibold ${
                                status === 'Present'
                                  ? 'text-emerald-700'
                                  : status === 'Absent'
                                  ? 'text-[#81251E]'
                                  : status === 'Pending'
                                  ? 'text-[#B99A62]'
                                  : status === 'Weekly Off'
                                  ? 'text-zinc-600'
                                  : 'text-amber-700'
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-[#292929] tabular-nums">
                            {ot > 0 ? `${Number(ot).toFixed(2)}h` : '0.00h'}
                          </td>
                          <td className="py-3 px-4 text-xs text-zinc-500 truncate max-w-[200px]">
                            {rec?.remarks || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Real Database Chart: Monthly Department Attendance & OT */}
          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#292929]">
                  Department Activity ({selectedMonth})
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Actual logged shifts and overtime hours from Firestore.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('monthly_summary')}
                className="text-xs font-semibold text-[#641A16] hover:underline inline-flex items-center gap-1"
              >
                <span>Full Analytics</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {monthlyStats.deptBreakdown.length === 0 ? (
              <div className="py-8 text-center text-sm text-zinc-500 border border-dashed border-zinc-200 rounded-lg">
                No attendance or overtime records logged for {selectedMonth} yet.
              </div>
            ) : (
              <div className="space-y-4">
                {monthlyStats.deptBreakdown.map(([dept, vals]) => {
                  const presentWidth = Math.round((vals.present / monthlyStats.maxDeptPresent) * 100);
                  const otWidth = Math.round((vals.ot / monthlyStats.maxDeptOt) * 100);
                  return (
                    <div key={dept} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#292929]">{dept}</span>
                        <span className="font-mono text-zinc-600 tabular-nums">
                          Present: {vals.present} · Absent: {vals.absent} · OT: {vals.ot.toFixed(2)}h
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="h-2 bg-[#F3F3F3] rounded overflow-hidden" title={`Present shifts: ${vals.present}`}>
                          <div
                            className="h-full bg-emerald-700"
                            style={{ width: `${presentWidth}%` }}
                          />
                        </div>
                        <div className="h-2 bg-[#F3F3F3] rounded overflow-hidden" title={`OT Hours: ${vals.ot.toFixed(2)}`}>
                          <div
                            className="h-full bg-[#641A16]"
                            style={{ width: `${otWidth}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div className="flex items-center gap-5 pt-2 text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-700 inline-block" />
                    Present Shifts
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#641A16] inline-block" />
                    Overtime Hours
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Monthly OT Summary + Approval Status + Quick Actions */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#292929]">
                Monthly OT Breakdown ({selectedMonth})
              </h2>
              <span className="text-xs font-semibold text-[#641A16]">
                {monthApproval?.status || 'Open'}
              </span>
            </div>

            <div className="divide-y divide-zinc-100 text-sm">
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-zinc-600">Normal OT Hours</span>
                <span className="font-mono font-semibold text-[#292929] tabular-nums">
                  {monthlyStats.normalOt.toFixed(2)} hrs
                </span>
              </div>
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-zinc-600">Holiday OT Hours</span>
                <span className="font-mono font-semibold text-[#292929] tabular-nums">
                  {monthlyStats.holidayOt.toFixed(2)} hrs
                </span>
              </div>
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-zinc-600">Other OT Hours</span>
                <span className="font-mono font-semibold text-[#292929] tabular-nums">
                  {monthlyStats.otherOt.toFixed(2)} hrs
                </span>
              </div>
              <div className="pt-3 flex justify-between items-center">
                <span className="font-bold text-[#641A16]">Total Monthly OT</span>
                <span className="font-mono font-bold text-[#641A16] tabular-nums">
                  {monthlyStats.totalOt.toFixed(2)} hrs
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-2.5">
            <h2 className="text-sm font-bold text-[#292929] mb-2">Quick Actions</h2>

            <button
              type="button"
              onClick={() => setActiveTab('employees')}
              className="w-full h-10 px-3.5 rounded-lg bg-[#F3F3F3] hover:bg-zinc-200 text-xs font-semibold text-[#292929] flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#641A16]" />
                <span>Add or Import Employees</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('daily_records')}
              className="w-full h-10 px-3.5 rounded-lg bg-[#F3F3F3] hover:bg-zinc-200 text-xs font-semibold text-[#292929] flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#641A16]" />
                <span>View Daily Records Ledger</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('approvals')}
              className="w-full h-10 px-3.5 rounded-lg bg-[#F3F3F3] hover:bg-zinc-200 text-xs font-semibold text-[#292929] flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#641A16]" />
                <span>Approve & Publish Month</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className="w-full h-10 px-3.5 rounded-lg bg-[#F3F3F3] hover:bg-zinc-200 text-xs font-semibold text-[#292929] flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#641A16]" />
                <span>Export PDF, Excel & Print</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('monthly_summary')}
              className="w-full h-10 px-3.5 rounded-lg bg-[#F3F3F3] hover:bg-zinc-200 text-xs font-semibold text-[#292929] flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#641A16]" />
                <span>Monthly Summary Matrix</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
