import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  generateEmployeePdfReport,
  generateCombinedMonthlyPdfReport,
} from '../../utils/pdfGenerator';
import { exportAttendanceToExcel } from '../../utils/excelExport';
import { SearchableEmployeeSelect } from '../Shared/SearchableEmployeeSelect';
import {
  FileText,
  Download,
  FileSpreadsheet,
  Printer,
  Loader2,
  Eye,
} from 'lucide-react';

export const PdfReportsCenter: React.FC = () => {
  const { employees, attendanceRecords, settings, ensureMonthLoaded, ensureRangeLoaded } =
    useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'HR / Admin';

  const [reportType, setReportType] = useState<'individual' | 'combined'>('individual');
  const [periodMode, setPeriodMode] = useState<'month' | 'custom'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [customStart, setCustomStart] = useState<string>(
    `${new Date().toISOString().slice(0, 7)}-01`
  );
  const [customEnd, setCustomEnd] = useState<string>(new Date().toISOString().split('T')[0]);

  const [selectedEmpId, setSelectedEmpId] = useState<string>(employees[0]?.id || '');
  const [deptFilter, setDeptFilter] = useState<string>('All');

  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [generatingExcel, setGeneratingExcel] = useState(false);

  const activeEmpId = selectedEmpId || employees[0]?.id || '';
  const selectedEmp = employees.find((e) => e.id === activeEmpId);

  useEffect(() => {
    if (periodMode === 'month') {
      ensureMonthLoaded(selectedMonth);
    } else if (customStart && customEnd && customStart <= customEnd) {
      ensureRangeLoaded(customStart, customEnd);
    }
  }, [periodMode, selectedMonth, customStart, customEnd, ensureMonthLoaded, ensureRangeLoaded]);

  const periodLabel =
    periodMode === 'month' ? selectedMonth : `${customStart} to ${customEnd}`;

  const periodRecords = useMemo(() => {
    return attendanceRecords.filter((r) => {
      if (periodMode === 'month') return r.date.startsWith(selectedMonth);
      return (!customStart || r.date >= customStart) && (!customEnd || r.date <= customEnd);
    });
  }, [attendanceRecords, periodMode, selectedMonth, customStart, customEnd]);

  // Individual preview records & summary
  const individualRecords = useMemo(() => {
    if (!selectedEmp) return [];
    return periodRecords
      .filter((r) => r.employeeId === selectedEmp.id)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [periodRecords, selectedEmp]);

  const individualSummary = useMemo(() => {
    let present = 0,
      absent = 0,
      leave = 0,
      off = 0,
      half = 0,
      pending = 0,
      normalOt = 0,
      holidayOt = 0,
      otherOt = 0;

    individualRecords.forEach((r) => {
      if (r.attendanceStatus === 'Present') present++;
      else if (r.attendanceStatus === 'Absent') absent++;
      else if (
        r.attendanceStatus === 'Leave' ||
        r.attendanceStatus === 'Annual Leave' ||
        r.attendanceStatus === 'Sick Leave' ||
        r.attendanceStatus === 'Public Holiday'
      ) {
        leave++;
      } else if (r.attendanceStatus === 'Weekly Off') off++;
      else if (r.attendanceStatus === 'Half Day') half++;
      else if (r.attendanceStatus === 'Pending') pending++;

      const ot = Number(r.otHours || 0);
      if (r.otType === 'Normal OT') normalOt += ot;
      else if (r.otType === 'Holiday OT') holidayOt += ot;
      else otherOt += ot;
    });

    return {
      present,
      absent,
      leave,
      off,
      half,
      pending,
      normalOt,
      holidayOt,
      otherOt,
      totalOt: normalOt + holidayOt + otherOt,
    };
  }, [individualRecords]);

  // Combined preview rows
  const combinedEmployees = useMemo(
    () => employees.filter((e) => deptFilter === 'All' || e.department === deptFilter),
    [employees, deptFilter]
  );

  const combinedRows = useMemo(() => {
    return combinedEmployees.map((emp) => {
      const recs = periodRecords.filter((r) => r.employeeId === emp.id);
      let present = 0,
        absent = 0,
        leave = 0,
        off = 0,
        half = 0,
        pending = 0,
        normalOt = 0,
        holidayOt = 0,
        otherOt = 0;
      recs.forEach((r) => {
        if (r.attendanceStatus === 'Present') present++;
        else if (r.attendanceStatus === 'Absent') absent++;
        else if (
          r.attendanceStatus === 'Leave' ||
          r.attendanceStatus === 'Annual Leave' ||
          r.attendanceStatus === 'Sick Leave' ||
          r.attendanceStatus === 'Public Holiday'
        ) {
          leave++;
        } else if (r.attendanceStatus === 'Weekly Off') off++;
        else if (r.attendanceStatus === 'Half Day') half++;
        else if (r.attendanceStatus === 'Pending') pending++;

        const ot = Number(r.otHours || 0);
        if (r.otType === 'Normal OT') normalOt += ot;
        else if (r.otType === 'Holiday OT') holidayOt += ot;
        else otherOt += ot;
      });
      return {
        emp,
        present,
        absent,
        leave,
        off,
        half,
        pending,
        normalOt,
        holidayOt,
        otherOt,
        totalOt: normalOt + holidayOt + otherOt,
      };
    });
  }, [combinedEmployees, periodRecords]);

  const handleDownloadPdf = async () => {
    setGeneratingPdf(true);
    try {
      const effectiveRangeTag = `${customStart}_to_${customEnd}`;
      if (reportType === 'individual') {
        if (!selectedEmp) return;
        await generateEmployeePdfReport({
          employee: selectedEmp,
          records: periodRecords,
          monthKey: periodMode === 'month' ? selectedMonth : effectiveRangeTag,
          periodLabel: periodMode === 'month' ? undefined : `${customStart} to ${customEnd}`,
          settings,
          preparedBy: actorName,
        });
      } else {
        await generateCombinedMonthlyPdfReport({
          employees,
          records: periodRecords,
          monthKey: periodMode === 'month' ? selectedMonth : effectiveRangeTag,
          periodLabel: periodMode === 'month' ? undefined : `${customStart} to ${customEnd}`,
          departmentFilter: deptFilter,
          settings,
          preparedBy: actorName,
        });
      }
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadExcel = async () => {
    setGeneratingExcel(true);
    try {
      const scopedEmployees =
        reportType === 'individual' ? (selectedEmp ? [selectedEmp] : []) : combinedEmployees;
      const empIds = new Set(scopedEmployees.map((e) => e.id));
      const scopedRecords = periodRecords.filter((r) => empIds.has(r.employeeId));

      await exportAttendanceToExcel({
        records: scopedRecords,
        employees: scopedEmployees,
        settings,
        title:
          reportType === 'individual'
            ? `Individual Statement — ${selectedEmp?.name || ''}`
            : `Combined Attendance & OT Report`,
        scopeDescription:
          reportType === 'individual'
            ? `Employee: ${selectedEmp?.id} ${selectedEmp?.name} · Period: ${periodLabel}`
            : `Department: ${deptFilter} · Period: ${periodLabel}`,
        filename:
          reportType === 'individual'
            ? `Mardas_${selectedEmp?.id || 'Emp'}_${periodLabel}`
            : `Mardas_Combined_${deptFilter}_${periodLabel}`,
      });
    } finally {
      setGeneratingExcel(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="no-print bg-white rounded-xl border border-zinc-200 p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#641A16]" />
            <span>Reports Center — Preview, PDF, Excel & Print</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Official MARDAS branded A4 statements, editable Excel workbooks, and direct print output.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            disabled={employees.length === 0}
            className="h-10 px-4 bg-[#F3F3F3] hover:bg-zinc-200 disabled:opacity-50 text-[#292929] border border-zinc-200 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <Printer className="w-4 h-4 text-[#641A16]" />
            <span>Print A4</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={generatingExcel || employees.length === 0}
            className="h-10 px-4 bg-[#292929] hover:bg-zinc-800 disabled:opacity-50 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            {generatingExcel ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Download Excel</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={generatingPdf || employees.length === 0 || (reportType === 'individual' && !selectedEmp)}
            className="h-10 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-50 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            {generatingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {/* Report Configuration Bar */}
      <div className="no-print bg-white rounded-xl border border-zinc-200 p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1">Report Template</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as 'individual' | 'combined')}
            className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
          >
            <option value="individual">Individual Employee Statement (A4 Portrait)</option>
            <option value="combined">Combined Company / Dept Report (A4 Landscape)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1">Period Mode</label>
          <select
            value={periodMode}
            onChange={(e) => setPeriodMode(e.target.value as 'month' | 'custom')}
            className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
          >
            <option value="month">Reporting Month</option>
            <option value="custom">Custom Date Range</option>
          </select>
        </div>

        {periodMode === 'month' ? (
          <div>
            <label className="block text-xs font-semibold text-zinc-600 mb-1">Month</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono text-[#292929]"
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">From</label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full h-10 px-2 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-xs font-mono text-[#292929]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">To</label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full h-10 px-2 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-xs font-mono text-[#292929]"
              />
            </div>
          </div>
        )}

        <div>
          {reportType === 'individual' ? (
            <>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">Select Employee</label>
              <SearchableEmployeeSelect
                employees={employees}
                value={activeEmpId}
                onChange={setSelectedEmpId}
              />
            </>
          ) : (
            <>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">Department Scope</label>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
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
            </>
          )}
        </div>
      </div>

      {/* Live Print-Ready A4 Report Preview */}
      <div className="no-print flex items-center gap-2 text-xs font-semibold text-zinc-500">
        <Eye className="w-4 h-4 text-[#641A16]" />
        <span>Live A4 Report Preview (matches PDF & Print layout)</span>
      </div>

      <div className="print-only-container bg-white rounded-xl border border-zinc-200 overflow-hidden shadow-sm">
        {/* Official Corporate Branded Header */}
        <div className="bg-[#641A16] text-white px-6 py-5 border-b-4 border-[#B99A62] flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="bg-white rounded-md px-3 py-2 shrink-0 flex items-center justify-center">
            <img
              src={settings.logoUrl}
              alt="Company Logo"
              referrerPolicy="no-referrer"
              className="h-11 w-auto max-w-[140px] object-contain"
            />
          </div>
          <div className="space-y-0.5 min-w-0">
            <div className="text-base font-bold tracking-tight uppercase">
              {settings.legalName}
            </div>
            <div className="text-xs text-white/85">{settings.address}</div>
            <div className="text-[11px] text-white/80">
              Tel: {settings.phone} &nbsp;|&nbsp; Email: {settings.email} &nbsp;|&nbsp; Web:{' '}
              {settings.website}
            </div>
            <div className="text-xs font-bold text-[#F5E4C3] pt-1 uppercase">
              {reportType === 'individual'
                ? `Individual Attendance & Overtime Statement — ${periodLabel}`
                : `Combined Attendance & Overtime Summary — ${periodLabel}`}
            </div>
          </div>
        </div>

        {/* Report Body */}
        <div className="p-6 space-y-6">
          {reportType === 'individual' ? (
            selectedEmp ? (
              <>
                <div className="bg-[#F3F3F3] border border-zinc-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="space-y-1">
                    <div>
                      <span className="text-zinc-500">Employee Name:</span>{' '}
                      <strong className="text-[#292929]">{selectedEmp.name}</strong>
                    </div>
                    <div>
                      <span className="text-zinc-500">Employee ID:</span>{' '}
                      <strong className="font-mono text-[#292929]">{selectedEmp.id}</strong>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div>
                      <span className="text-zinc-500">Department:</span>{' '}
                      <strong className="text-[#292929]">{selectedEmp.department}</strong>
                    </div>
                    <div>
                      <span className="text-zinc-500">Designation:</span>{' '}
                      <strong className="text-[#292929]">{selectedEmp.designation}</strong>
                    </div>
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <div>
                      <span className="text-zinc-500">Period:</span>{' '}
                      <strong className="font-mono text-[#292929]">{periodLabel}</strong>
                    </div>
                    <div>
                      <span className="text-zinc-500">Logged Entries:</span>{' '}
                      <strong className="font-mono text-[#292929]">{individualRecords.length}</strong>
                    </div>
                  </div>
                </div>

                {/* Summary Strip */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-zinc-300 text-xs tabular-nums">
                    <thead>
                      <tr className="bg-[#F3F3F3] text-[#292929]">
                        <th className="border border-zinc-300 py-2 px-2 text-center">Present</th>
                        <th className="border border-zinc-300 py-2 px-2 text-center">Absent</th>
                        <th className="border border-zinc-300 py-2 px-2 text-center">Leave</th>
                        <th className="border border-zinc-300 py-2 px-2 text-center">Weekly Off</th>
                        <th className="border border-zinc-300 py-2 px-2 text-center">Half Day</th>
                        <th className="border border-zinc-300 py-2 px-2 text-center">Pending</th>
                        <th className="border border-zinc-300 py-2 px-2 text-right">Normal OT</th>
                        <th className="border border-zinc-300 py-2 px-2 text-right">Holiday OT</th>
                        <th className="border border-zinc-300 py-2 px-2 text-right text-[#641A16]">
                          Total OT
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold">
                        <td className="border border-zinc-300 py-2 px-2 text-center">
                          {individualSummary.present}d
                        </td>
                        <td className="border border-zinc-300 py-2 px-2 text-center">
                          {individualSummary.absent}d
                        </td>
                        <td className="border border-zinc-300 py-2 px-2 text-center">
                          {individualSummary.leave}d
                        </td>
                        <td className="border border-zinc-300 py-2 px-2 text-center">
                          {individualSummary.off}d
                        </td>
                        <td className="border border-zinc-300 py-2 px-2 text-center">
                          {individualSummary.half}d
                        </td>
                        <td className="border border-zinc-300 py-2 px-2 text-center">
                          {individualSummary.pending}d
                        </td>
                        <td className="border border-zinc-300 py-2 px-2 text-right font-mono">
                          {individualSummary.normalOt.toFixed(2)}h
                        </td>
                        <td className="border border-zinc-300 py-2 px-2 text-right font-mono">
                          {individualSummary.holidayOt.toFixed(2)}h
                        </td>
                        <td className="border border-zinc-300 py-2 px-2 text-right font-mono text-[#641A16]">
                          {individualSummary.totalOt.toFixed(2)}h
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Daily Log */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="bg-[#641A16] text-white">
                        <th className="py-2 px-3 text-center">#</th>
                        <th className="py-2 px-3 text-left">Date</th>
                        <th className="py-2 px-3 text-left">Status</th>
                        <th className="py-2 px-3 text-right">OT Hours</th>
                        <th className="py-2 px-3 text-left">OT Type</th>
                        <th className="py-2 px-3 text-left">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {individualRecords.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-zinc-500">
                            No attendance records found for {periodLabel}.
                          </td>
                        </tr>
                      ) : (
                        individualRecords.map((r, i) => (
                          <tr key={r.id} className={i % 2 === 1 ? 'bg-[#F3F3F3]/60' : ''}>
                            <td className="py-2 px-3 text-center">{i + 1}</td>
                            <td className="py-2 px-3 font-mono">{r.date}</td>
                            <td className="py-2 px-3 font-semibold">{r.attendanceStatus}</td>
                            <td className="py-2 px-3 text-right font-mono">
                              {Number(r.otHours || 0).toFixed(2)}
                            </td>
                            <td className="py-2 px-3">{r.otHours > 0 ? r.otType : '—'}</td>
                            <td className="py-2 px-3 text-zinc-600">{r.remarks || '—'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Signature Lines */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-8 text-xs">
                  {[
                    { label: 'Prepared By', sub: actorName },
                    { label: 'Checked By (HR)', sub: 'HR Department' },
                    { label: 'Employee Signature', sub: selectedEmp.name },
                    { label: 'Authorized Signature', sub: 'Management' },
                  ].map((s) => (
                    <div key={s.label} className="border-t border-zinc-400 pt-2">
                      <div className="font-bold text-[#292929]">{s.label}</div>
                      <div className="text-zinc-500 truncate">{s.sub}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-sm text-zinc-500">
                No employee selected. Add employees to preview individual statements.
              </div>
            )
          ) : (
            <div className="overflow-x-auto">
              <div className="text-xs text-zinc-600 mb-3">
                Department Scope: <strong>{deptFilter}</strong> &nbsp;|&nbsp; Employees:{' '}
                <strong>{combinedRows.length}</strong> &nbsp;|&nbsp; Prepared By:{' '}
                <strong>{actorName}</strong>
              </div>
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="bg-[#641A16] text-white">
                    <th className="py-2 px-2 text-center">#</th>
                    <th className="py-2 px-2 text-left">Emp ID</th>
                    <th className="py-2 px-2 text-left">Name</th>
                    <th className="py-2 px-2 text-left">Department</th>
                    <th className="py-2 px-2 text-center">Pres</th>
                    <th className="py-2 px-2 text-center">Abs</th>
                    <th className="py-2 px-2 text-center">Leave</th>
                    <th className="py-2 px-2 text-center">W.Off</th>
                    <th className="py-2 px-2 text-center">Half</th>
                    <th className="py-2 px-2 text-center">Pend</th>
                    <th className="py-2 px-2 text-right">Normal OT</th>
                    <th className="py-2 px-2 text-right">Holiday OT</th>
                    <th className="py-2 px-2 text-right">Other OT</th>
                    <th className="py-2 px-2 text-right">Total OT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {combinedRows.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="py-8 text-center text-zinc-500">
                        No employees in selected department.
                      </td>
                    </tr>
                  ) : (
                    combinedRows.map((row, i) => (
                      <tr key={row.emp.id} className={i % 2 === 1 ? 'bg-[#F3F3F3]/60' : ''}>
                        <td className="py-2 px-2 text-center">{i + 1}</td>
                        <td className="py-2 px-2 font-mono">{row.emp.id}</td>
                        <td className="py-2 px-2 font-semibold">{row.emp.name}</td>
                        <td className="py-2 px-2">{row.emp.department}</td>
                        <td className="py-2 px-2 text-center">{row.present}</td>
                        <td className="py-2 px-2 text-center">{row.absent}</td>
                        <td className="py-2 px-2 text-center">{row.leave}</td>
                        <td className="py-2 px-2 text-center">{row.off}</td>
                        <td className="py-2 px-2 text-center">{row.half}</td>
                        <td className="py-2 px-2 text-center">{row.pending}</td>
                        <td className="py-2 px-2 text-right font-mono">{row.normalOt.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right font-mono">{row.holidayOt.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right font-mono">{row.otherOt.toFixed(2)}</td>
                        <td className="py-2 px-2 text-right font-mono font-bold text-[#641A16]">
                          {row.totalOt.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-4 border-t border-zinc-200 flex justify-between text-[11px] text-zinc-500">
            <span>{settings.pdfFooterText || settings.legalName}</span>
            <span>Generated {new Date().toLocaleDateString()}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
