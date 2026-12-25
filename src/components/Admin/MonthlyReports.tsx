import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { exportAttendanceToExcel } from '../../utils/excelExport';
import { generateCombinedMonthlyPdfReport } from '../../utils/pdfGenerator';
import { Pagination } from '../Shared/Pagination';
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  Download,
  Search,
  Loader2,
  ArrowUpDown,
} from 'lucide-react';

function getPreviousMonthKey(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return '';
  const [y, m] = monthKey.split('-').map(Number);
  const prev = new Date(y, m - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

type SortKey = 'id' | 'name' | 'department' | 'present' | 'absent' | 'totalOt';

export const MonthlyReports: React.FC = () => {
  const {
    employees,
    attendanceRecords,
    settings,
    ensureMonthLoaded,
    loadingHistorical,
    getMonthApproval,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'System Admin';

  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [selectedDept, setSelectedDept] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const prevMonthKey = getPreviousMonthKey(selectedMonth);

  useEffect(() => {
    ensureMonthLoaded(selectedMonth);
    if (prevMonthKey) ensureMonthLoaded(prevMonthKey);
  }, [selectedMonth, prevMonthKey, ensureMonthLoaded]);

  const monthRecords = useMemo(
    () => attendanceRecords.filter((r) => r.date.startsWith(selectedMonth)),
    [attendanceRecords, selectedMonth]
  );

  const prevMonthRecords = useMemo(
    () => attendanceRecords.filter((r) => prevMonthKey && r.date.startsWith(prevMonthKey)),
    [attendanceRecords, prevMonthKey]
  );

  // Real Department-wise summary
  const deptSummary = useMemo(() => {
    const map: Record<
      string,
      { present: number; absent: number; leave: number; ot: number; count: number }
    > = {};
    employees.forEach((emp) => {
      if (!map[emp.department]) {
        map[emp.department] = { present: 0, absent: 0, leave: 0, ot: 0, count: 0 };
      }
      map[emp.department].count++;
    });

    monthRecords.forEach((r) => {
      if (!map[r.department]) {
        map[r.department] = { present: 0, absent: 0, leave: 0, ot: 0, count: 0 };
      }
      if (r.attendanceStatus === 'Present' || r.attendanceStatus === 'Half Day') {
        map[r.department].present++;
      } else if (r.attendanceStatus === 'Absent') {
        map[r.department].absent++;
      } else if (
        r.attendanceStatus === 'Leave' ||
        r.attendanceStatus === 'Annual Leave' ||
        r.attendanceStatus === 'Sick Leave' ||
        r.attendanceStatus === 'Public Holiday'
      ) {
        map[r.department].leave++;
      }
      map[r.department].ot += Number(r.otHours || 0);
    });
    return map;
  }, [employees, monthRecords]);

  // Employee-wise monthly summary matrix
  const employeeSummary = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = employees
      .filter((e) => selectedDept === 'All' || e.department === selectedDept)
      .filter((e) => {
        if (!q) return true;
        return (
          e.id.toLowerCase().includes(q) ||
          e.name.toLowerCase().includes(q) ||
          e.designation.toLowerCase().includes(q)
        );
      })
      .map((emp) => {
        const empRecs = monthRecords.filter((r) => r.employeeId === emp.id);
        let present = 0,
          absent = 0,
          leave = 0,
          weeklyOff = 0,
          halfDay = 0,
          pending = 0,
          normalOt = 0,
          holidayOt = 0,
          otherOt = 0,
          totalOt = 0;

        empRecs.forEach((r) => {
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
          else if (r.attendanceStatus === 'Pending') pending++;

          const ot = Number(r.otHours || 0);
          totalOt += ot;
          if (r.otType === 'Normal OT') normalOt += ot;
          else if (r.otType === 'Holiday OT') holidayOt += ot;
          else otherOt += ot;
        });

        return {
          ...emp,
          present,
          absent,
          leave,
          weeklyOff,
          halfDay,
          pending,
          normalOt,
          holidayOt,
          otherOt,
          totalOt,
        };
      });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'present' || sortKey === 'absent' || sortKey === 'totalOt') {
        cmp = a[sortKey] - b[sortKey];
      } else {
        cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [employees, monthRecords, selectedDept, searchTerm, sortKey, sortDir]);

  const paginatedSummary = useMemo(() => {
    const start = (page - 1) * pageSize;
    return employeeSummary.slice(start, start + pageSize);
  }, [employeeSummary, page, pageSize]);

  // Company-wide totals for Selected Month vs Previous Month
  const totals = useMemo(() => {
    let ot = 0,
      present = 0,
      absent = 0,
      leave = 0,
      pending = 0;
    monthRecords.forEach((r) => {
      ot += Number(r.otHours || 0);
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
    });

    const prevOt = prevMonthRecords.reduce((acc, r) => acc + Number(r.otHours || 0), 0);
    const prevPresent = prevMonthRecords.filter(
      (r) => r.attendanceStatus === 'Present' || r.attendanceStatus === 'Half Day'
    ).length;

    return { ot, present, absent, leave, pending, prevOt, prevPresent };
  }, [monthRecords, prevMonthRecords]);

  const maxDeptOt = useMemo(
    () => Math.max(1, ...Object.values(deptSummary).map((d) => d.ot)),
    [deptSummary]
  );

  const maxDeptPresent = useMemo(
    () => Math.max(1, ...Object.values(deptSummary).map((d) => d.present)),
    [deptSummary]
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleQuickExcel = async () => {
    setIsExportingExcel(true);
    try {
      const scopedEmployees = employees.filter(
        (e) => selectedDept === 'All' || e.department === selectedDept
      );
      const empIds = new Set(scopedEmployees.map((e) => e.id));
      const scopedRecords = monthRecords.filter((r) => empIds.has(r.employeeId));

      await exportAttendanceToExcel({
        records: scopedRecords,
        employees: scopedEmployees,
        settings,
        title: `Monthly Summary — ${selectedMonth}`,
        scopeDescription: `Department: ${selectedDept} · Month: ${selectedMonth}`,
        filename: `Mardas_Monthly_Summary_${selectedDept}_${selectedMonth}`,
      });
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleQuickPdf = async () => {
    setIsExportingPdf(true);
    try {
      await generateCombinedMonthlyPdfReport({
        employees,
        records: attendanceRecords,
        monthKey: selectedMonth,
        departmentFilter: selectedDept,
        settings,
        preparedBy: actorName,
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const approval = getMonthApproval(selectedMonth);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#641A16]" />
            <span>Monthly Attendance & OT Summary</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Aggregated monthly employee matrix, department analytics, and month-over-month totals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleQuickPdf}
            disabled={isExportingPdf || employees.length === 0}
            className="h-10 px-4 bg-[#292929] hover:bg-zinc-800 disabled:opacity-50 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            {isExportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            <span>Combined PDF</span>
          </button>
          <button
            type="button"
            onClick={handleQuickExcel}
            disabled={isExportingExcel || employees.length === 0}
            className="h-10 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-50 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            {isExportingExcel ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Export Branded Excel</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1">Reporting Month</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => {
              setSelectedMonth(e.target.value);
              setPage(1);
            }}
            className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono text-[#292929]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1">Department</label>
          <select
            value={selectedDept}
            onChange={(e) => {
              setSelectedDept(e.target.value);
              setPage(1);
            }}
            className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
          >
            <option value="All">All Departments</option>
            <option value="Production">Production</option>
            <option value="Quality Control">Quality Control</option>
            <option value="Maintenance">Maintenance</option>
            <option value="Logistics">Logistics</option>
            <option value="Administration">Administration</option>
            <option value="Engineering">Engineering</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-zinc-600 mb-1">Search Employee</label>
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by ID, name, or designation..."
              className="w-full h-10 pl-9 pr-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929] focus:outline-none focus:ring-2 focus:ring-[#641A16]"
            />
          </div>
        </div>
      </div>

      {/* Month Comparison Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Total OT ({selectedMonth})</div>
          <div className="text-2xl font-bold text-[#641A16] font-mono tabular-nums mt-1.5">
            {totals.ot.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1 tabular-nums">
            Prev ({prevMonthKey}): {totals.prevOt.toFixed(2)}h
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Present Shifts</div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {totals.present}
          </div>
          <div className="text-xs text-zinc-500 mt-1 tabular-nums">
            Prev ({prevMonthKey}): {totals.prevPresent}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Absent / Leave / Pending</div>
          <div className="text-2xl font-bold text-[#292929] tabular-nums mt-1.5">
            {totals.absent} / {totals.leave} / {totals.pending}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Logged month entries</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Month Close Status</div>
          <div className="text-2xl font-bold text-[#641A16] mt-1.5">
            {approval?.status || 'Open'}
          </div>
          <div className="text-xs text-zinc-500 mt-1 tabular-nums">
            {employeeSummary.length} staff in view
          </div>
        </div>
      </div>

      {/* Department Real Breakdown */}
      <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#292929]">
              Department Breakdown ({selectedMonth})
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Calculated directly from actual daily attendance & OT database records.
            </p>
          </div>
          {loadingHistorical && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#641A16]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading month...
            </span>
          )}
        </div>

        {Object.keys(deptSummary).length === 0 ? (
          <div className="py-6 text-center text-sm text-zinc-500 border border-dashed border-zinc-200 rounded-lg">
            No department data available yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.entries(deptSummary).map(([dept, data]) => {
              const pPct = Math.round((data.present / maxDeptPresent) * 100);
              const otPct = Math.round((data.ot / maxDeptOt) * 100);
              return (
                <div
                  key={dept}
                  className="p-4 rounded-lg border border-zinc-200 bg-[#F3F3F3]/40 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#292929]">{dept}</span>
                    <span className="text-xs font-mono text-zinc-500 tabular-nums">
                      {data.count} staff
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <div className="text-zinc-500">Present</div>
                      <div className="font-mono font-bold text-emerald-700">{data.present}</div>
                    </div>
                    <div>
                      <div className="text-zinc-500">Absent</div>
                      <div className="font-mono font-bold text-[#81251E]">{data.absent}</div>
                    </div>
                    <div>
                      <div className="text-zinc-500">Total OT</div>
                      <div className="font-mono font-bold text-[#641A16]">
                        {data.ot.toFixed(2)}h
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="h-1.5 bg-zinc-200 rounded overflow-hidden">
                      <div className="h-full bg-emerald-700" style={{ width: `${pPct}%` }} />
                    </div>
                    <div className="h-1.5 bg-zinc-200 rounded overflow-hidden">
                      <div className="h-full bg-[#641A16]" style={{ width: `${otPct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Employee Monthly Summary Matrix */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 bg-[#F3F3F3] flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-[#292929] text-sm">
            <FileSpreadsheet className="w-4 h-4 text-[#641A16]" />
            <span>Employee Monthly Matrix ({selectedMonth})</span>
          </div>
          <span className="text-xs text-zinc-500 tabular-nums">
            {employeeSummary.length} Employee(s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-[#F3F3F3] text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Employee</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('department')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Department</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-center">
                  <button
                    type="button"
                    onClick={() => handleSort('present')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Pres</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-center">
                  <button
                    type="button"
                    onClick={() => handleSort('absent')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Abs</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-center">Leave</th>
                <th className="py-3 px-3 text-center">W.Off</th>
                <th className="py-3 px-3 text-center">Half</th>
                <th className="py-3 px-3 text-center">Pend</th>
                <th className="py-3 px-3 text-right">Normal OT</th>
                <th className="py-3 px-3 text-right">Holiday OT</th>
                <th className="py-3 px-3 text-right">Other OT</th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('totalOt')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Total OT</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {paginatedSummary.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-zinc-500 text-sm">
                    No employee records found for the selected filter.
                  </td>
                </tr>
              ) : (
                paginatedSummary.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#F3F3F3]/60">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#292929]">{emp.name}</div>
                      <div className="text-xs font-mono text-zinc-500">
                        {emp.id} · {emp.designation}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-zinc-700">{emp.department}</td>
                    <td className="py-3 px-3 text-center font-mono font-semibold text-emerald-700">
                      {emp.present}
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-semibold text-[#81251E]">
                      {emp.absent}
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-amber-700">{emp.leave}</td>
                    <td className="py-3 px-3 text-center font-mono text-zinc-600">
                      {emp.weeklyOff}
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-zinc-700">{emp.halfDay}</td>
                    <td className="py-3 px-3 text-center font-mono text-[#B99A62]">
                      {emp.pending}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-zinc-700">
                      {emp.normalOt.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-zinc-700">
                      {emp.holidayOt.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-zinc-700">
                      {emp.otherOt.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#641A16]">
                      {emp.totalOt.toFixed(2)}h
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          totalItems={employeeSummary.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
};
