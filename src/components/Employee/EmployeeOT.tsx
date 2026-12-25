import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { Pagination } from '../Shared/Pagination';
import { Clock, RotateCcw } from 'lucide-react';

export const EmployeeOT: React.FC = () => {
  const { currentEmployee } = useAuth();
  const { attendanceRecords } = useApp();
  const [filterMonth, setFilterMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const otRecords = useMemo(() => {
    if (!currentEmployee) return [];
    return attendanceRecords
      .filter((r) => {
        if (r.employeeId !== currentEmployee.id || Number(r.otHours || 0) <= 0) return false;
        return !filterMonth || r.date.startsWith(filterMonth);
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceRecords, currentEmployee, filterMonth]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return otRecords.slice(start, start + pageSize);
  }, [otRecords, page, pageSize]);

  if (!currentEmployee) return null;

  let normalOt = 0;
  let holidayOt = 0;
  let otherOt = 0;

  otRecords.forEach((r) => {
    const hrs = Number(r.otHours || 0);
    if (r.otType === 'Normal OT') normalOt += hrs;
    else if (r.otType === 'Holiday OT') holidayOt += hrs;
    else otherOt += hrs;
  });

  const totalOt = normalOt + holidayOt + otherOt;

  const formatDay = (dateStr: string) => {
    const d = new Date(`${dateStr}T00:00:00`);
    return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-US', { weekday: 'short' });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-zinc-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#641A16]" />
            <span>My Overtime Details</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Breakdown of Normal, Holiday, and Other overtime hours logged for {currentEmployee.name}.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            type="month"
            value={filterMonth}
            onChange={(e) => {
              setFilterMonth(e.target.value);
              setPage(1);
            }}
            aria-label="Filter OT by Month"
            className="h-10 bg-[#F3F3F3] border border-zinc-300 rounded-lg px-3 text-sm font-mono text-[#292929] focus:outline-none focus:ring-2 focus:ring-[#641A16]"
          />
          {filterMonth && (
            <button
              type="button"
              onClick={() => {
                setFilterMonth('');
                setPage(1);
              }}
              className="h-10 px-3 text-xs font-semibold text-[#292929] bg-[#F3F3F3] hover:bg-zinc-200 border border-zinc-200 rounded-lg inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>All Time</span>
            </button>
          )}
        </div>
      </div>

      {/* OT Breakdown Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Normal OT</div>
          <div className="text-2xl font-bold text-[#292929] font-mono mt-2">
            {normalOt.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">Weekday overtime</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Holiday OT</div>
          <div className="text-2xl font-bold text-amber-700 font-mono mt-2">
            {holidayOt.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">Weekly off / holiday</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Other OT</div>
          <div className="text-2xl font-bold text-zinc-700 font-mono mt-2">
            {otherOt.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">Special shift hours</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Total OT</div>
          <div className="text-2xl font-bold text-[#641A16] font-mono mt-2">
            {totalOt.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            {filterMonth || 'All recorded months'}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F3F3F3] border-b border-zinc-200 text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Day</th>
                <th className="py-3 px-4">Attendance Status</th>
                <th className="py-3 px-4 text-right">OT Hours</th>
                <th className="py-3 px-4">OT Type</th>
                <th className="py-3 px-4">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-zinc-500 text-sm">
                    No overtime records found for {filterMonth || 'this period'}.
                  </td>
                </tr>
              ) : (
                paginated.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F3F3F3]/60">
                    <td className="py-3 px-4 font-mono text-[#292929]">{r.date}</td>
                    <td className="py-3 px-4 text-xs text-zinc-500">{formatDay(r.date)}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-zinc-700">
                      {r.attendanceStatus}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[#641A16] text-right">
                      {Number(r.otHours).toFixed(2)} hrs
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#292929]">{r.otType}</td>
                    <td className="py-3 px-4 text-xs text-zinc-500">{r.remarks || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          totalItems={otRecords.length}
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
  );
};
