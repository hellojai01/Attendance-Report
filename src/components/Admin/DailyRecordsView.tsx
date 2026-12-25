import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AttendanceRecord, AttendanceStatus, OTType } from '../../types';
import { downloadAttendanceImportTemplate } from '../../utils/excelExport';
import { SearchableEmployeeSelect } from '../Shared/SearchableEmployeeSelect';
import { Pagination } from '../Shared/Pagination';
import { ConfirmModal } from '../Shared/ConfirmModal';
import {
  Table2,
  Search,
  Edit2,
  Trash2,
  Upload,
  Download,
  Lock,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowUpDown,
  X,
} from 'lucide-react';

const STATUS_OPTIONS: AttendanceStatus[] = [
  'Present',
  'Absent',
  'Leave',
  'Weekly Off',
  'Half Day',
  'Pending',
  'Annual Leave',
  'Sick Leave',
  'Public Holiday',
];

const VALID_STATUS_SET = new Set<string>(STATUS_OPTIONS);
const VALID_OT_TYPES = new Set<string>(['Normal OT', 'Holiday OT', 'Other']);

type SortField = 'date' | 'employeeId' | 'employeeName' | 'department' | 'attendanceStatus' | 'otHours';

export const DailyRecordsView: React.FC = () => {
  const {
    employees,
    attendanceRecords,
    loadingHistorical,
    ensureMonthLoaded,
    ensureRangeLoaded,
    updateAttendanceRecord,
    deleteAttendanceRecord,
    importAttendanceBulk,
    isMonthLocked,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'Admin';

  const [periodMode, setPeriodMode] = useState<'month' | 'range'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [startDate, setStartDate] = useState<string>(`${new Date().toISOString().slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState<string>(new Date().toISOString().split('T')[0]);

  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [employeeFilter, setEmployeeFilter] = useState('All');
  const [otOnly, setOtOnly] = useState(false);

  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Edit Modal
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editForm, setEditForm] = useState({
    attendanceStatus: 'Present' as AttendanceStatus,
    otHours: 0,
    otType: 'Normal OT' as OTType,
    otException: false,
    remarks: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<AttendanceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Import Attendance Excel Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<
    Array<{
      rowNum: number;
      date: string;
      employeeId: string;
      attendanceStatus: AttendanceStatus;
      otHours: number;
      otType: OTType;
      remarks: string;
      valid: boolean;
      reason?: string;
    }>
  >([]);
  const [importing, setImporting] = useState(false);
  const [importErr, setImportErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (periodMode === 'month') {
      ensureMonthLoaded(selectedMonth);
    } else if (startDate && endDate && startDate <= endDate) {
      ensureRangeLoaded(startDate, endDate);
    }
  }, [periodMode, selectedMonth, startDate, endDate, ensureMonthLoaded, ensureRangeLoaded]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = attendanceRecords.filter((r) => {
      if (periodMode === 'month') {
        if (!r.date.startsWith(selectedMonth)) return false;
      } else {
        if (startDate && r.date < startDate) return false;
        if (endDate && r.date > endDate) return false;
      }
      if (deptFilter !== 'All' && r.department !== deptFilter) return false;
      if (statusFilter !== 'All' && r.attendanceStatus !== statusFilter) return false;
      if (employeeFilter !== 'All' && r.employeeId !== employeeFilter) return false;
      if (otOnly && Number(r.otHours || 0) <= 0) return false;
      if (q) {
        const match =
          r.employeeId.toLowerCase().includes(q) ||
          r.employeeName.toLowerCase().includes(q) ||
          r.department.toLowerCase().includes(q) ||
          r.remarks.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'otHours') {
        cmp = Number(a.otHours || 0) - Number(b.otHours || 0);
      } else {
        cmp = String(a[sortField] || '').localeCompare(String(b[sortField] || ''));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [
    attendanceRecords,
    periodMode,
    selectedMonth,
    startDate,
    endDate,
    deptFilter,
    statusFilter,
    employeeFilter,
    otOnly,
    searchTerm,
    sortField,
    sortDir,
  ]);

  const paginatedRecords = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, page, pageSize]);

  const totalOtInView = useMemo(
    () => filteredRecords.reduce((acc, r) => acc + Number(r.otHours || 0), 0),
    [filteredRecords]
  );

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'date' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const openEditModal = (rec: AttendanceRecord) => {
    setEditingRecord(rec);
    setEditForm({
      attendanceStatus: rec.attendanceStatus,
      otHours: Number(rec.otHours || 0),
      otType: rec.otType || 'Normal OT',
      otException: Boolean(rec.otException),
      remarks: rec.remarks || '',
    });
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    setEditError('');
    setFeedback('');

    const isAbsentOrPending =
      editForm.attendanceStatus === 'Absent' || editForm.attendanceStatus === 'Pending';
    if (isAbsentOrPending && editForm.otHours > 0 && !editForm.otException) {
      setEditError(
        `Employees marked ${editForm.attendanceStatus} receive 0 OT unless Authorized OT Exception is checked.`
      );
      return;
    }

    setSavingEdit(true);
    try {
      await updateAttendanceRecord(
        editingRecord.id,
        {
          attendanceStatus: editForm.attendanceStatus,
          otHours: isAbsentOrPending && !editForm.otException ? 0 : editForm.otHours,
          otType: editForm.otType,
          otException: isAbsentOrPending && editForm.otHours > 0 ? editForm.otException : false,
          remarks: editForm.remarks.trim(),
        },
        actorName
      );
      setFeedback(`Updated record for ${editingRecord.employeeName} (${editingRecord.date}).`);
      setEditingRecord(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update record.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg('');
    setFeedback('');
    try {
      await deleteAttendanceRecord(deleteTarget.id, actorName);
      setFeedback(`Deleted record for ${deleteTarget.employeeName} on ${deleteTarget.date}.`);
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete record.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImportErr('');
    setImportPreview([]);
    if (!file) return;

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

      const empMap = new Map(employees.map((emp) => [emp.id.toUpperCase(), emp]));

      const parsed = rawRows.slice(0, 1000).map((row, idx) => {
        const norm: Record<string, string> = {};
        Object.entries(row).forEach(([k, v]) => {
          norm[k.toLowerCase().replace(/[^a-z0-9]/g, '')] = String(v ?? '').trim();
        });

        const dateRaw = norm['dateyyyymmdd'] || norm['date'] || '';
        const empIdRaw = (norm['employeeid'] || norm['empid'] || norm['id'] || '').toUpperCase();
        const statusRaw = norm['attendancestatus'] || norm['status'] || 'Present';
        const otRaw = Number(norm['othours'] || norm['ot'] || 0);
        const otTypeRaw = norm['ottype'] || 'Normal OT';
        const remarksRaw = norm['remarks'] || norm['note'] || '';

        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw);
        const emp = empMap.get(empIdRaw);
        const validStatus = VALID_STATUS_SET.has(statusRaw);
        const validOt = !isNaN(otRaw) && otRaw >= 0 && otRaw <= 24;

        let reason = '';
        if (!validDate) reason = 'Invalid date (use YYYY-MM-DD)';
        else if (!emp) reason = `Unknown employee ID (${empIdRaw || 'empty'})`;
        else if (!validStatus) reason = `Invalid status "${statusRaw}"`;
        else if (!validOt) reason = 'Invalid OT hours (0–24)';
        else if (isMonthLocked(dateRaw.slice(0, 7))) reason = `Month ${dateRaw.slice(0, 7)} is locked`;

        return {
          rowNum: idx + 2,
          date: dateRaw,
          employeeId: empIdRaw,
          attendanceStatus: (validStatus ? statusRaw : 'Present') as AttendanceStatus,
          otHours: validOt ? Math.round(otRaw * 100) / 100 : 0,
          otType: (VALID_OT_TYPES.has(otTypeRaw) ? otTypeRaw : 'Normal OT') as OTType,
          remarks: remarksRaw,
          valid: Boolean(validDate && emp && validStatus && validOt && !isMonthLocked(dateRaw.slice(0, 7))),
          reason,
        };
      });

      if (parsed.length === 0) {
        setImportErr('No rows found in the selected Excel/CSV file.');
      } else {
        setImportPreview(parsed);
      }
    } catch {
      setImportErr('Could not read file. Upload a valid .xlsx or .csv workbook.');
    }
  };

  const handleCommitImport = async () => {
    const validRows = importPreview.filter((r) => r.valid);
    if (validRows.length === 0) return;

    setImporting(true);
    setImportErr('');
    try {
      const empMap = new Map(employees.map((e) => [e.id.toUpperCase(), e]));
      const payload = validRows
        .map((r) => {
          const emp = empMap.get(r.employeeId);
          if (!emp) return null;
          const isAbsentOrPending =
            r.attendanceStatus === 'Absent' || r.attendanceStatus === 'Pending';
          return {
            date: r.date,
            employeeId: emp.id,
            employeeEmail: emp.email,
            employeeName: emp.name,
            department: emp.department,
            designation: emp.designation,
            attendanceStatus: r.attendanceStatus,
            otHours: isAbsentOrPending ? 0 : r.otHours,
            otType: r.otType,
            otException: false,
            remarks: r.remarks,
            enteredBy: actorName,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const res = await importAttendanceBulk(payload, actorName);
      setFeedback(
        `Imported ${res.saved} daily record(s).${
          res.skippedLocked > 0 ? ` Skipped ${res.skippedLocked} locked-month row(s).` : ''
        }`
      );
      setImportOpen(false);
      setImportPreview([]);
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const statusTextColor = (status: AttendanceStatus) => {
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
      {/* Header */}
      <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <Table2 className="w-5 h-5 text-[#641A16]" />
            <span>Daily Attendance & Overtime Ledger</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Inspect, filter, correct, and audit recorded attendance and OT logs across dates and employees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => downloadAttendanceImportTemplate()}
            className="h-10 px-4 bg-[#F3F3F3] hover:bg-zinc-200 text-[#292929] border border-zinc-200 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Template</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setImportPreview([]);
              setImportErr('');
              setImportOpen(true);
            }}
            className="h-10 px-4 bg-[#641A16] hover:bg-[#81251E] text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Attendance Excel</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-zinc-600 mb-1">Period Mode</label>
            <select
              value={periodMode}
              onChange={(e) => {
                setPeriodMode(e.target.value as 'month' | 'range');
                setPage(1);
              }}
              className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
            >
              <option value="month">Selected Month</option>
              <option value="range">Custom Date Range</option>
            </select>
          </div>

          {periodMode === 'month' ? (
            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">Month</label>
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
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono text-[#292929]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono text-[#292929]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-600 mb-1">Department</label>
            <select
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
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

          <div>
            <label className="block text-xs font-semibold text-zinc-600 mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
            >
              <option value="All">All Statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-1">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search by employee ID, name, department, or remarks..."
              className="w-full h-10 pl-9 pr-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929] focus:outline-none focus:ring-2 focus:ring-[#641A16]"
            />
          </div>

          <div className="md:col-span-4">
            <SearchableEmployeeSelect
              employees={employees}
              value={employeeFilter}
              onChange={(val) => {
                setEmployeeFilter(val);
                setPage(1);
              }}
              includeAllOption
              allLabel="All Employees"
            />
          </div>

          <div className="md:col-span-3 flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#292929] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={otOnly}
                onChange={(e) => {
                  setOtOnly(e.target.checked);
                  setPage(1);
                }}
                className="w-4 h-4 accent-[#641A16]"
              />
              <span>OT &gt; 0 hrs only</span>
            </label>

            <div className="text-xs text-zinc-600 tabular-nums text-right">
              <span className="font-semibold text-[#292929]">{filteredRecords.length}</span> rows ·{' '}
              <span className="font-mono font-bold text-[#641A16]">
                {totalOtInView.toFixed(2)}h
              </span>
            </div>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-[#81251E] text-xs sm:text-sm rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Records Table */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 bg-[#F3F3F3] flex items-center justify-between text-xs text-zinc-600">
          <span className="font-bold text-sm text-[#292929]">Recorded Attendance & OT Entries</span>
          {loadingHistorical && (
            <span className="inline-flex items-center gap-1.5 text-[#641A16] font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading historical records...
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-[#F3F3F3] text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Date</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('employeeName')}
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
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('attendanceStatus')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Status</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('otHours')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>OT Hours</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">OT Type</th>
                <th className="py-3 px-4">Remarks</th>
                <th className="py-3 px-4">Entered By</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-zinc-500 text-sm">
                    No attendance records found matching the selected filters.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((rec) => {
                  const locked = isMonthLocked(rec.date.slice(0, 7));
                  return (
                    <tr key={rec.id} className="hover:bg-[#F3F3F3]/60">
                      <td className="py-3 px-4 font-mono text-xs text-[#292929] whitespace-nowrap">
                        {rec.date}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#292929]">{rec.employeeName}</div>
                        <div className="text-xs font-mono text-zinc-500">{rec.employeeId}</div>
                      </td>
                      <td className="py-3 px-4 text-zinc-700">{rec.department}</td>
                      <td className="py-3 px-4">
                        <span className={`text-xs font-semibold ${statusTextColor(rec.attendanceStatus)}`}>
                          {rec.attendanceStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#641A16]">
                        {rec.otHours > 0 ? `${Number(rec.otHours).toFixed(2)}h` : '0.00h'}
                        {rec.otException && rec.otHours > 0 && (
                          <span className="block text-[10px] text-[#B99A62] font-sans">
                            Exception
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-600">
                        {rec.otHours > 0 ? rec.otType : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-500 max-w-[200px] truncate">
                        {rec.remarks || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-500 max-w-[130px] truncate">
                        {rec.enteredBy || '—'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {locked ? (
                          <span
                            title="Published month is locked"
                            className="inline-flex items-center gap-1 text-xs text-zinc-400"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Locked</span>
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="p-1.5 rounded-md text-zinc-600 hover:text-[#641A16] hover:bg-zinc-100"
                              title="Edit / Correct Record"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              className="p-1.5 rounded-md text-zinc-500 hover:text-[#81251E] hover:bg-red-50"
                              title="Delete Record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          totalItems={filteredRecords.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </div>

      {/* Edit / Attendance Correction Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-zinc-200 max-w-md w-full shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#292929]">Correct Attendance / OT Entry</h2>
                <p className="text-xs text-zinc-500">
                  {editingRecord.employeeId} · {editingRecord.employeeName} · {editingRecord.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
              {editError && (
                <div className="p-3 bg-red-50 border border-red-200 text-[#81251E] text-xs rounded-lg">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Attendance Status <span className="text-[#81251E]">*</span>
                </label>
                <select
                  value={editForm.attendanceStatus}
                  onChange={(e) => {
                    const nextStatus = e.target.value as AttendanceStatus;
                    const restrict = nextStatus === 'Absent' || nextStatus === 'Pending';
                    setEditForm((prev) => ({
                      ...prev,
                      attendanceStatus: nextStatus,
                      otHours: restrict && !prev.otException ? 0 : prev.otHours,
                    }));
                  }}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {(editForm.attendanceStatus === 'Absent' || editForm.attendanceStatus === 'Pending') && (
                <label className="flex items-start gap-2 p-3 rounded-lg bg-[#F3F3F3] border border-zinc-200 text-xs text-[#292929] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.otException}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        otException: e.target.checked,
                        otHours: e.target.checked ? prev.otHours : 0,
                      }))
                    }
                    className="mt-0.5 accent-[#641A16]"
                  />
                  <span>
                    <strong>Authorized OT Exception:</strong> Allow OT hours while status is{' '}
                    {editForm.attendanceStatus}.
                  </span>
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    OT Hours (Decimal)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    step={0.25}
                    disabled={
                      (editForm.attendanceStatus === 'Absent' ||
                        editForm.attendanceStatus === 'Pending') &&
                      !editForm.otException
                    }
                    value={editForm.otHours}
                    onChange={(e) =>
                      setEditForm({ ...editForm, otHours: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono text-[#292929] disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">OT Type</label>
                  <select
                    value={editForm.otType}
                    onChange={(e) => setEditForm({ ...editForm, otType: e.target.value as OTType })}
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  >
                    <option value="Normal OT">Normal OT</option>
                    <option value="Holiday OT">Holiday OT</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Remarks</label>
                <input
                  type="text"
                  maxLength={300}
                  value={editForm.remarks}
                  onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
                  placeholder="Optional correction reason..."
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="h-10 px-4 bg-white border border-zinc-300 text-[#292929] rounded-lg text-xs font-semibold hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="h-10 px-5 bg-[#641A16] hover:bg-[#81251E] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Attendance Excel Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-zinc-200 max-w-3xl w-full shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#292929]">Import Attendance & OT Excel</h2>
                <p className="text-xs text-zinc-500">
                  Columns: Date (YYYY-MM-DD), Employee ID, Attendance Status, OT Hours, OT Type, Remarks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="text-xs text-zinc-700 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#641A16] file:text-white hover:file:bg-[#81251E]"
                />
                <button
                  type="button"
                  onClick={() => downloadAttendanceImportTemplate()}
                  className="h-9 px-3 bg-[#F3F3F3] hover:bg-zinc-200 text-[#292929] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template</span>
                </button>
              </div>

              {importErr && (
                <div className="p-3 bg-red-50 border border-red-200 text-[#81251E] text-xs rounded-lg">
                  {importErr}
                </div>
              )}

              {importPreview.length > 0 && (
                <div className="border border-zinc-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-[#F3F3F3] border-b border-zinc-200 text-xs font-semibold text-[#292929] flex justify-between">
                    <span>Preview ({importPreview.length} rows)</span>
                    <span className="text-emerald-700">
                      Valid: {importPreview.filter((r) => r.valid).length}
                    </span>
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500">
                        <tr>
                          <th className="py-2 px-3">Row</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Emp ID</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3 text-right">OT</th>
                          <th className="py-2 px-3">Validation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {importPreview.slice(0, 100).map((row) => (
                          <tr key={row.rowNum}>
                            <td className="py-1.5 px-3 font-mono">{row.rowNum}</td>
                            <td className="py-1.5 px-3 font-mono">{row.date}</td>
                            <td className="py-1.5 px-3 font-mono">{row.employeeId}</td>
                            <td className="py-1.5 px-3">{row.attendanceStatus}</td>
                            <td className="py-1.5 px-3 text-right font-mono">{row.otHours}</td>
                            <td className="py-1.5 px-3">
                              {row.valid ? (
                                <span className="text-emerald-700 font-semibold">Ready</span>
                              ) : (
                                <span className="text-[#81251E]">{row.reason}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#F3F3F3] border-t border-zinc-200 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="h-9 px-4 bg-white border border-zinc-300 text-[#292929] rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || importPreview.filter((r) => r.valid).length === 0}
                onClick={handleCommitImport}
                className="h-9 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-50 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Import Valid Rows ({importPreview.filter((r) => r.valid).length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Attendance Record"
        message={
          deleteTarget
            ? `Permanently delete the attendance & OT entry for ${deleteTarget.employeeName} (${deleteTarget.employeeId}) on ${deleteTarget.date}?`
            : ''
        }
        confirmLabel="Delete Record"
        destructive
        busy={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
