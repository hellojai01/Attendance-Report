import React, { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { generateEmployeePdfReport } from '../../utils/pdfGenerator';
import { FileText, Download, Printer, Lock, AlertCircle, Loader2 } from 'lucide-react';

export const EmployeeReports: React.FC = () => {
  const { currentEmployee } = useAuth();
  const { attendanceRecords, settings, monthlyApprovals } = useApp();

  // Security rule §13: Employees may only access and download Published monthly statements
  const publishedMonths = useMemo(
    () =>
      monthlyApprovals
        .filter((m) => m.status === 'Published')
        .sort((a, b) => b.monthKey.localeCompare(a.monthKey)),
    [monthlyApprovals]
  );

  const [reportMonth, setReportMonth] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (publishedMonths.length > 0 && !publishedMonths.some((m) => m.monthKey === reportMonth)) {
      setReportMonth(publishedMonths[0].monthKey);
    }
  }, [publishedMonths, reportMonth]);

  const activePublished = publishedMonths.find((m) => m.monthKey === reportMonth);

  const monthRecords = useMemo(() => {
    if (!currentEmployee || !activePublished) return [];
    return attendanceRecords
      .filter((r) => r.employeeId === currentEmployee.id && r.date.startsWith(activePublished.monthKey))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [attendanceRecords, currentEmployee, activePublished]);

  const monthSummary = useMemo(() => {
    let present = 0,
      absent = 0,
      leave = 0,
      weeklyOff = 0,
      halfDay = 0,
      pending = 0,
      normalOt = 0,
      holidayOt = 0,
      otherOt = 0;

    monthRecords.forEach((r) => {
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
      if (r.otType === 'Normal OT') normalOt += ot;
      else if (r.otType === 'Holiday OT') holidayOt += ot;
      else otherOt += ot;
    });

    return {
      totalRecords: monthRecords.length,
      present,
      absent,
      leave,
      weeklyOff,
      halfDay,
      pending,
      normalOt,
      holidayOt,
      otherOt,
      totalOt: normalOt + holidayOt + otherOt,
    };
  }, [monthRecords]);

  if (!currentEmployee) return null;

  const handleDownload = async () => {
    if (!activePublished) return;
    setErrorMsg('');
    setIsGenerating(true);
    try {
      await generateEmployeePdfReport({
        employee: currentEmployee,
        records: attendanceRecords,
        monthKey: activePublished.monthKey,
        settings,
        preparedBy: activePublished.publishedBy || 'HR / Admin',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print bg-white p-6 rounded-xl border border-zinc-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#641A16]" />
            <span>My Published Monthly Reports</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Official A4 attendance and overtime statements published by {settings.legalName}.
          </p>
        </div>

        {activePublished && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
              aria-label="Published Month"
              className="h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono text-[#292929]"
            >
              {publishedMonths.map((m) => (
                <option key={m.monthKey} value={m.monthKey}>
                  {m.monthKey} (Published)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => window.print()}
              className="h-10 px-4 bg-[#F3F3F3] hover:bg-zinc-200 border border-zinc-200 text-[#292929] font-semibold rounded-lg text-xs inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4 text-[#641A16]" />
              <span>Print A4</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isGenerating}
              className="h-10 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-60 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Download A4 PDF</span>
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="no-print p-3.5 bg-red-50 border border-red-200 text-[#81251E] text-xs rounded-xl flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Strict Published-Only Gate */}
      {publishedMonths.length === 0 ? (
        <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center space-y-3">
          <Lock className="w-8 h-8 text-[#B99A62] mx-auto" />
          <h2 className="text-base font-bold text-[#292929]">
            No Published Monthly Reports Available Yet
          </h2>
          <p className="text-sm text-zinc-500 max-w-lg mx-auto">
            Your administrator must approve and publish a reporting month in Approvals before
            official statements can be downloaded. You can still inspect your daily logs under
            Attendance and Overtime.
          </p>
        </div>
      ) : (
        activePublished && (
          <div className="print-only-container bg-white rounded-xl border border-zinc-200 overflow-hidden shadow-sm">
            {/* Branded Statement Header */}
            <div className="bg-[#641A16] text-white px-6 py-5 border-b-4 border-[#B99A62] flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="bg-white rounded-md px-3 py-2 shrink-0">
                <img
                  src={settings.logoUrl}
                  alt="Company Logo"
                  referrerPolicy="no-referrer"
                  className="h-11 w-auto max-w-[140px] object-contain"
                />
              </div>
              <div className="space-y-0.5">
                <div className="text-base font-bold uppercase">{settings.legalName}</div>
                <div className="text-xs text-white/85">{settings.address}</div>
                <div className="text-[11px] text-white/80">
                  Tel: {settings.phone} &nbsp;|&nbsp; Email: {settings.email} &nbsp;|&nbsp; Web:{' '}
                  {settings.website}
                </div>
                <div className="text-xs font-bold text-[#F5E4C3] pt-1 uppercase">
                  Published Individual Attendance & Overtime Statement — {activePublished.monthKey}
                </div>
              </div>
            </div>

            <div className="p-6 space-y-6">
              <div className="bg-[#F3F3F3] border border-zinc-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="space-y-1">
                  <div>
                    <span className="text-zinc-500">Employee:</span>{' '}
                    <strong className="text-[#292929]">{currentEmployee.name}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-500">ID:</span>{' '}
                    <strong className="font-mono text-[#292929]">{currentEmployee.id}</strong>
                  </div>
                </div>
                <div className="space-y-1">
                  <div>
                    <span className="text-zinc-500">Department:</span>{' '}
                    <strong className="text-[#292929]">{currentEmployee.department}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-500">Designation:</span>{' '}
                    <strong className="text-[#292929]">{currentEmployee.designation}</strong>
                  </div>
                </div>
                <div className="space-y-1 sm:text-right">
                  <div>
                    <span className="text-zinc-500">Month:</span>{' '}
                    <strong className="font-mono text-[#292929]">{activePublished.monthKey}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-500">Published By:</span>{' '}
                    <strong className="text-[#292929]">
                      {activePublished.publishedBy || 'Administration'}
                    </strong>
                  </div>
                </div>
              </div>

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
                        {monthSummary.present}d
                      </td>
                      <td className="border border-zinc-300 py-2 px-2 text-center">
                        {monthSummary.absent}d
                      </td>
                      <td className="border border-zinc-300 py-2 px-2 text-center">
                        {monthSummary.leave}d
                      </td>
                      <td className="border border-zinc-300 py-2 px-2 text-center">
                        {monthSummary.weeklyOff}d
                      </td>
                      <td className="border border-zinc-300 py-2 px-2 text-center">
                        {monthSummary.halfDay}d
                      </td>
                      <td className="border border-zinc-300 py-2 px-2 text-center">
                        {monthSummary.pending}d
                      </td>
                      <td className="border border-zinc-300 py-2 px-2 text-right font-mono">
                        {monthSummary.normalOt.toFixed(2)}h
                      </td>
                      <td className="border border-zinc-300 py-2 px-2 text-right font-mono">
                        {monthSummary.holidayOt.toFixed(2)}h
                      </td>
                      <td className="border border-zinc-300 py-2 px-2 text-right font-mono text-[#641A16]">
                        {monthSummary.totalOt.toFixed(2)}h
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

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
                    {monthRecords.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-zinc-500">
                          No entries logged for {activePublished.monthKey}.
                        </td>
                      </tr>
                    ) : (
                      monthRecords.map((r, i) => (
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
            </div>
          </div>
        )
      )}
    </div>
  );
};
