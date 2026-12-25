import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { Pagination } from '../Shared/Pagination';
import { CalendarCheck, RotateCcw } from 'lucide-react';

export const EmployeeAttendance: React.FC = () => {
  const { currentEmployee } = useAuth();
  const { attendanceRecords } = useApp();

  const [filterMonth, setFilterMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const empRecords = useMemo(() => {
    if (!currentEmployee) return [];
    return attendanceRecords
      .filter((r) => {
        if (r.employeeId !== currentEmployee.id) return false;
        const matchesMonth = !filterMonth || r.date.startsWith(filterMonth);
        const matchesStatus = statusFilter === 'All' || r.attendanceStatus === statusFilter;
        return matchesMonth && matchesStatus;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceRecords, currentEmployee, filterMonth, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return empRecords.slice(start, start + pageSize);
  }, [empRecords, page, pageSize]);

  if (!currentEmployee) return null;

  const totalOt = empRecords.reduce((acc, r) => acc + Number(r.otHours || 0), 0);

  const formatDay = (dateStr: string) => {
    const d = new Date(`${dateStr}T00:00:00`);
    return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-US', { weekday: 'short' });
  };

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
      <div className="bg-white p-6 rounded-xl border border-zinc-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-[#641A16]" />
            <span>My Attendance History</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Date-wise attendance records and overtime entries for {currentEmployee.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={filterMonth}
            onChange={(e) => {
              setFilterMonth(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Month"
            className="h-10 bg-[#F3F3F3] border border-zinc-300 rounded-lg px-3 text-sm font-mono text-[#292929] focus:outline-none focus:ring-2 focus:ring-[#641A16]"
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Status"
            className="h-10 bg-[#F3F3F3] border border-zinc-300 rounded-lg px-3 text-sm text-[#292929] focus:outline-none focus:ring-2 focus:ring-[#641A16]"
          >
            <option value="All">All Statuses</option>
            <option value="Present">Present</option>
            <option value="Absent">Absent</option>
            <option value="Leave">Leave</option>
            <option value="Weekly Off">Weekly Off</option>
            <option value="Half Day">Half Day</option>
            <option value="Pending">Pending</option>
            <option value="Annual Leave">Annual Leave</option>
            <option value="Sick Leave">Sick Leave</option>
            <option value="Public Holiday">Public Holiday</option>
          </select>
          {(filterMonth || statusFilter !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setFilterMonth('');
                setStatusFilter('All');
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

      {/* Summary Strip */}
      <div className="bg-white px-5 py-3.5 rounded-xl border border-zinc-200 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm tabular-nums">
        <div className="text-zinc-600">
          Showing <span className="font-semibold text-[#292929]">{empRecords.length}</span>{' '}
          {empRecords.length === 1 ? 'record' : 'records'}
          {filterMonth ? ` in ${filterMonth}` : ' (All Months)'}
        </div>
        <div className="text-zinc-600">
          Total Overtime in View:{' '}
          <span className="font-mono font-bold text-[#641A16]">{totalOt.toFixed(2)} hrs</span>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F3F3F3] border-b border-zinc-200 text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Day</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">OT Hours</th>
                <th className="py-3 px-4">OT Type</th>
                <th className="py-3 px-4">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-zinc-500 text-sm">
                    No attendance records match the selected filters.
                  </td>
                </tr>
              ) : (
                paginated.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F3F3F3]/60">
                    <td className="py-3 px-4 font-mono text-[#292929]">{r.date}</td>
                    <td className="py-3 px-4 text-xs text-zinc-500">{formatDay(r.date)}</td>
                    <td className="py-3 px-4">
                      <span className={`text-xs font-semibold ${getStatusClass(r.attendanceStatus)}`}>
                        {r.attendanceStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#641A16] text-right">
                      {r.otHours > 0 ? `${Number(r.otHours).toFixed(2)} hrs` : '—'}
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

        <Pagination
          totalItems={empRecords.length}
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
