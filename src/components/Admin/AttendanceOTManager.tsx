import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AttendanceRecord, AttendanceStatus, OTType } from '../../types';
import { SearchableEmployeeSelect } from '../Shared/SearchableEmployeeSelect';
import { Pagination } from '../Shared/Pagination';
import {
  CalendarCheck,
  Plus,
  Search,
  Check,
  AlertCircle,
  CheckSquare,
  Square,
  Save,
  CheckCheck,
  Loader2,
  Lock,
  X,
} from 'lucide-react';

interface MatrixRowDraft {
  status: AttendanceStatus;
  otHours: number;
  otType: OTType;
  otException: boolean;
  remarks: string;
}

const ATTENDANCE_STATUS_OPTIONS: AttendanceStatus[] = [
  'Pending',
  'Present',
  'Absent',
  'Leave',
  'Weekly Off',
  'Half Day',
  'Annual Leave',
  'Sick Leave',
  'Public Holiday',
];

export const AttendanceOTManager: React.FC = () => {
  const {
    employees,
    attendanceRecords,
    addAttendanceRecord,
    bulkAddAttendance,
    ensureMonthLoaded,
    isMonthLocked,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'Admin';

  const [matrixDate, setMatrixDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [matrixDept, setMatrixDept] = useState<string>('All');
  const [matrixSearch, setMatrixSearch] = useState<string>('');
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [matrixDrafts, setMatrixDrafts] = useState<Record<string, MatrixRowDraft>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [batchStatus, setBatchStatus] = useState<AttendanceStatus>('Present');
  const [batchRemarks, setBatchRemarks] = useState<string>('');

  const [isSavingMatrix, setIsSavingMatrix] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [actionError, setActionError] = useState('');

  // Individual Attendance Modal
  const [isSingleModalOpen, setIsSingleModalOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSavingSingle, setIsSavingSingle] = useState(false);

  const [singleForm, setSingleForm] = useState({
    date: new Date().toISOString().split('T')[0],
    employeeId: '',
    attendanceStatus: 'Present' as AttendanceStatus,
    otHours: 0,
    otType: 'Normal OT' as OTType,
    otException: false,
    remarks: '',
  });

  const matrixMonthKey = matrixDate.slice(0, 7);
  const monthLocked = isMonthLocked(matrixMonthKey);

  useEffect(() => {
    ensureMonthLoaded(matrixMonthKey);
  }, [matrixMonthKey, ensureMonthLoaded]);

  const handleDateChange = (newDate: string) => {
    setMatrixDate(newDate);
    setMatrixDrafts({});
    setSelectedEmpIds([]);
    setSaveSuccessMsg('');
    setActionError('');
    setPage(1);
  };

  const activeEmployeesList = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (e.status !== 'Active') return false;
      const matchesDept = matrixDept === 'All' || e.department === matrixDept;
      const matchesSearch =
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q);
      return matchesDept && matchesSearch;
    });
  }, [employees, matrixDept, matrixSearch]);

  const paginatedEmployees = useMemo(() => {
    const start = (page - 1) * pageSize;
    return activeEmployeesList.slice(start, start + pageSize);
  }, [activeEmployeesList, page, pageSize]);

  // Business Rule (§10): Unmarked employees start as Pending, NEVER automatically Absent.
  const getEmployeeMatrixState = (empId: string): MatrixRowDraft => {
    if (matrixDrafts[empId]) {
      return matrixDrafts[empId];
    }
    const existing = attendanceRecords.find((r) => r.employeeId === empId && r.date === matrixDate);
    if (existing) {
      return {
        status: existing.attendanceStatus,
        otHours: Number(existing.otHours || 0),
        otType: existing.otType || 'Normal OT',
        otException: Boolean(existing.otException),
        remarks: existing.remarks || '',
      };
    }
    return {
      status: 'Pending',
      otHours: 0,
      otType: 'Normal OT',
      otException: false,
      remarks: '',
    };
  };

  const handleStatusChange = (empId: string, nextStatus: AttendanceStatus) => {
    const current = getEmployeeMatrixState(empId);
    const resetOt =
      (nextStatus === 'Absent' || nextStatus === 'Pending') && !current.otException;
    setMatrixDrafts((prev) => ({
      ...prev,
      [empId]: {
        ...current,
        status: nextStatus,
        otHours: resetOt ? 0 : current.otHours,
      },
    }));
  };

  const handleRemarksChange = (empId: string, remarks: string) => {
    const current = getEmployeeMatrixState(empId);
    setMatrixDrafts((prev) => ({
      ...prev,
      [empId]: { ...current, remarks },
    }));
  };

  const handleSelectAllVisible = () => {
    const visibleIds = activeEmployeesList.map((e) => e.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedEmpIds.includes(id));
    if (allSelected) {
      setSelectedEmpIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedEmpIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleToggleSelectEmp = (empId: string) => {
    setSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const applyStatusToSelected = (status: AttendanceStatus) => {
    if (selectedEmpIds.length === 0 || monthLocked) return;
    setMatrixDrafts((prev) => {
      const updated = { ...prev };
      selectedEmpIds.forEach((id) => {
        const current = updated[id] || getEmployeeMatrixState(id);
        const resetOt =
          (status === 'Absent' || status === 'Pending') && !current.otException;
        updated[id] = {
          ...current,
          status,
          otHours: resetOt ? 0 : current.otHours,
          remarks: batchRemarks.trim() ? batchRemarks.trim() : current.remarks,
        };
      });
      return updated;
    });
  };

  const handleSaveMatrixSheet = async () => {
    if (monthLocked) {
      setActionError(`Month ${matrixMonthKey} is Published and locked. Reopen in Approvals to edit.`);
      return;
    }

    const allInScope = employees.filter(
      (e) => e.status === 'Active' && (matrixDept === 'All' || e.department === matrixDept)
    );
    if (allInScope.length === 0) return;

    setIsSavingMatrix(true);
    setActionError('');
    setSaveSuccessMsg('');

    try {
      // Save only rows that already exist OR were explicitly marked/modified away from Pending
      const recordsToSave: Omit<AttendanceRecord, 'id' | 'lastUpdated'>[] = [];
      allInScope.forEach((emp) => {
        const existing = attendanceRecords.find(
          (r) => r.employeeId === emp.id && r.date === matrixDate
        );
        const state = getEmployeeMatrixState(emp.id);
        const hasDraft = Boolean(matrixDrafts[emp.id]);
        if (!existing && !hasDraft && state.status === 'Pending') {
          return; // Keep unmarked employees unrecorded (Pending) rather than writing dummy rows
        }
        const isAbsentOrPending = state.status === 'Absent' || state.status === 'Pending';
        const safeOt = !isAbsentOrPending || state.otException ? state.otHours : 0;

        recordsToSave.push({
          date: matrixDate,
          employeeId: emp.id,
          employeeEmail: emp.email.toLowerCase(),
          employeeName: emp.name,
          department: emp.department,
          designation: emp.designation,
          attendanceStatus: state.status,
          otHours: safeOt,
          otType: state.otType,
          otException: state.otException && safeOt > 0,
          remarks: state.remarks || (state.status === 'Pending' ? 'Pending verification' : ''),
          enteredBy: actorName,
          isDemo: false,
        });
      });

      if (recordsToSave.length === 0) {
        setActionError('Mark at least one employee status before saving.');
        return;
      }

      await bulkAddAttendance(recordsToSave, actorName);
      setSaveSuccessMsg(
        `Saved ${recordsToSave.length} daily attendance record(s) for ${matrixDate}.`
      );
      setMatrixDrafts({});
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save daily sheet.');
    } finally {
      setIsSavingMatrix(false);
    }
  };

  const dailyStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    let weeklyOff = 0;
    let halfDay = 0;
    let pending = 0;

    activeEmployeesList.forEach((emp) => {
      const s = getEmployeeMatrixState(emp.id);
      if (s.status === 'Present') present++;
      else if (s.status === 'Absent') absent++;
      else if (s.status === 'Weekly Off') weeklyOff++;
      else if (s.status === 'Half Day') halfDay++;
      else if (s.status === 'Pending') pending++;
      else leave++;
    });

    return { present, absent, leave, weeklyOff, halfDay, pending };
  }, [activeEmployeesList, matrixDrafts, attendanceRecords, matrixDate]);

  const handleOpenSingleAdd = () => {
    setSingleForm({
      date: matrixDate,
      employeeId: employees.find((e) => e.status === 'Active')?.id || '',
      attendanceStatus: 'Present',
      otHours: 0,
      otType: 'Normal OT',
      otException: false,
      remarks: '',
    });
    setErrorMessage('');
    setIsSingleModalOpen(true);
  };

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const emp = employees.find((item) => item.id === singleForm.employeeId);
    if (!emp) {
      setErrorMessage('Please select a valid employee.');
      return;
    }

    const isAbsentOrPending =
      singleForm.attendanceStatus === 'Absent' || singleForm.attendanceStatus === 'Pending';
    if (isAbsentOrPending && singleForm.otHours > 0 && !singleForm.otException) {
      setErrorMessage(
        'Absent or Pending employees cannot receive OT unless Authorized OT Exception is checked with a reason.'
      );
      return;
    }
    if (singleForm.otException && !singleForm.remarks.trim()) {
      setErrorMessage('Please enter an exception reason in Remarks.');
      return;
    }

    setIsSavingSingle(true);
    try {
      const ok = await addAttendanceRecord(
        {
          date: singleForm.date,
          employeeId: emp.id,
          employeeEmail: emp.email.toLowerCase(),
          employeeName: emp.name,
          department: emp.department,
          designation: emp.designation,
          attendanceStatus: singleForm.attendanceStatus,
          otHours:
            !isAbsentOrPending || singleForm.otException ? Number(singleForm.otHours || 0) : 0,
          otType: singleForm.otType,
          otException: singleForm.otException && singleForm.otHours > 0,
          remarks: singleForm.remarks.trim(),
          enteredBy: actorName,
          isDemo: false,
        },
        actorName
      );

      if (!ok) {
        setErrorMessage(
          `Attendance for ${emp.name} on ${singleForm.date} already exists. Use Daily Matrix or Daily Records to edit it.`
        );
        return;
      }
      setIsSingleModalOpen(false);
      setSaveSuccessMsg(`Saved individual attendance for ${emp.name} on ${singleForm.date}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save attendance.');
    } finally {
      setIsSavingSingle(false);
    }
  };

  const selectedFormEmp = employees.find((e) => e.id === singleForm.employeeId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-xl border border-zinc-200 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-[#641A16]" />
            <span>Daily Attendance Entry</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Mark individual or bulk attendance. Unmarked staff remain Pending and never become Absent automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenSingleAdd}
            disabled={monthLocked}
            className="h-10 px-4 bg-[#F3F3F3] hover:bg-zinc-200 disabled:opacity-50 text-[#292929] font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4 text-[#641A16]" />
            <span>Individual Entry</span>
          </button>
          <button
            type="button"
            onClick={handleSaveMatrixSheet}
            disabled={isSavingMatrix || monthLocked || activeEmployeesList.length === 0}
            className="h-10 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-50 text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2 transition-colors"
          >
            {isSavingMatrix ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isSavingMatrix ? 'Saving...' : 'Save Daily Attendance'}</span>
          </button>
        </div>
      </div>

      {monthLocked && (
        <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm rounded-xl flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Month <strong>{matrixMonthKey}</strong> is Published and locked. Reopen it in{' '}
            <strong>Approvals</strong> before making attendance changes.
          </span>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-[#81251E] text-xs sm:text-sm rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button type="button" onClick={() => setActionError('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {saveSuccessMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{saveSuccessMsg}</span>
          </div>
          <button type="button" onClick={() => setSaveSuccessMsg('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & Date Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-zinc-200 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1">Attendance Date</label>
          <input
            type="date"
            value={matrixDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-600 mb-1">Department</label>
          <select
            value={matrixDept}
            onChange={(e) => {
              setMatrixDept(e.target.value);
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
          <label className="block text-xs font-semibold text-zinc-600 mb-1">Search Employee</label>
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              value={matrixSearch}
              onChange={(e) => {
                setMatrixSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Name, ID, designation..."
              className="w-full h-10 pl-9 pr-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
            />
          </div>
        </div>
      </div>

      {/* Live Summary Strip */}
      <div className="bg-white px-5 py-3.5 rounded-xl border border-zinc-200 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-zinc-600 tabular-nums">
          <span>
            Active Staff: <strong className="text-[#292929]">{activeEmployeesList.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Present: <strong className="text-emerald-700">{dailyStats.present}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Absent: <strong className="text-[#81251E]">{dailyStats.absent}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Leave: <strong className="text-amber-700">{dailyStats.leave}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Weekly Off: <strong className="text-[#292929]">{dailyStats.weeklyOff}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Half Day: <strong className="text-amber-700">{dailyStats.halfDay}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Pending: <strong className="text-[#B99A62]">{dailyStats.pending}</strong>
          </span>
        </div>
        <div className="text-zinc-500">
          Need to assign overtime? Open <strong className="text-[#292929]">OT Management</strong>.
        </div>
      </div>

      {/* Bulk Selection Bar */}
      <div className="bg-white p-4 rounded-xl border border-zinc-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSelectAllVisible}
              className="h-9 px-3 bg-[#F3F3F3] hover:bg-zinc-200 text-[#292929] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <CheckCheck className="w-4 h-4 text-[#641A16]" />
              <span>
                {activeEmployeesList.length > 0 &&
                activeEmployeesList.every((e) => selectedEmpIds.includes(e.id))
                  ? 'Deselect All'
                  : `Select All (${activeEmployeesList.length})`}
              </span>
            </button>
            <span className="text-xs font-medium text-zinc-600 tabular-nums">
              {selectedEmpIds.length > 0
                ? `${selectedEmpIds.length} employee(s) selected`
                : 'Select employees below to mark status in bulk'}
            </span>
          </div>

          {selectedEmpIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedEmpIds([])}
              className="text-xs text-zinc-500 hover:text-[#292929] underline"
            >
              Clear selection
            </button>
          )}
        </div>

        {selectedEmpIds.length > 0 && !monthLocked && (
          <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => applyStatusToSelected('Present')}
              className="h-9 px-3.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold"
            >
              Mark Present
            </button>
            <button
              type="button"
              onClick={() => applyStatusToSelected('Absent')}
              className="h-9 px-3 bg-[#81251E] hover:bg-[#641A16] text-white rounded-lg text-xs font-semibold"
            >
              Mark Absent
            </button>
            <button
              type="button"
              onClick={() => applyStatusToSelected('Leave')}
              className="h-9 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold"
            >
              Mark Leave
            </button>
            <button
              type="button"
              onClick={() => applyStatusToSelected('Weekly Off')}
              className="h-9 px-3 bg-zinc-700 hover:bg-zinc-800 text-white rounded-lg text-xs font-semibold"
            >
              Weekly Off
            </button>
            <button
              type="button"
              onClick={() => applyStatusToSelected('Half Day')}
              className="h-9 px-3 bg-[#B99A62] hover:bg-[#9c7f4d] text-white rounded-lg text-xs font-semibold"
            >
              Half Day
            </button>
            <select
              value={batchStatus}
              onChange={(e) => {
                const st = e.target.value as AttendanceStatus;
                setBatchStatus(st);
                applyStatusToSelected(st);
              }}
              aria-label="Other Status"
              className="h-9 px-2.5 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-xs font-medium text-[#292929]"
            >
              {ATTENDANCE_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={batchRemarks}
              onChange={(e) => setBatchRemarks(e.target.value)}
              placeholder="Optional batch remarks..."
              className="h-9 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-xs text-[#292929] min-w-[180px]"
            />
          </div>
        )}
      </div>

      {/* Attendance Matrix Table */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F3F3F3] border-b border-zinc-200 text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4 w-10 text-center">
                  <button
                    type="button"
                    onClick={handleSelectAllVisible}
                    aria-label="Toggle select all"
                  >
                    {activeEmployeesList.length > 0 &&
                    activeEmployeesList.every((e) => selectedEmpIds.includes(e.id)) ? (
                      <CheckSquare className="w-4 h-4 text-[#641A16]" />
                    ) : (
                      <Square className="w-4 h-4 text-zinc-400" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Department / Designation</th>
                <th className="py-3 px-4 w-44">Attendance Status</th>
                <th className="py-3 px-4 w-28 text-right">Logged OT</th>
                <th className="py-3 px-4">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {paginatedEmployees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-zinc-500 text-sm">
                    No active employees found. Add employees in Employees first.
                  </td>
                </tr>
              ) : (
                paginatedEmployees.map((emp) => {
                  const state = getEmployeeMatrixState(emp.id);
                  const isSelected = selectedEmpIds.includes(emp.id);
                  return (
                    <tr
                      key={emp.id}
                      className={`hover:bg-[#F3F3F3]/60 ${isSelected ? 'bg-[#641A16]/5' : ''}`}
                    >
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleSelectEmp(emp.id)}
                          aria-label={`Select ${emp.name}`}
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#641A16]" />
                          ) : (
                            <Square className="w-4 h-4 text-zinc-400" />
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#292929]">{emp.name}</div>
                        <div className="text-xs font-mono text-zinc-500 tabular-nums">{emp.id}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[#292929] font-medium">{emp.department}</div>
                        <div className="text-xs text-zinc-500">{emp.designation}</div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={monthLocked}
                          value={state.status}
                          onChange={(e) =>
                            handleStatusChange(emp.id, e.target.value as AttendanceStatus)
                          }
                          className={`w-full h-9 px-2.5 rounded-lg text-xs font-semibold border focus:outline-none focus:ring-2 focus:ring-[#641A16] disabled:opacity-60 ${
                            state.status === 'Present'
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : state.status === 'Absent'
                              ? 'bg-red-50 border-red-300 text-[#81251E]'
                              : state.status === 'Pending'
                              ? 'bg-amber-50/70 border-[#B99A62] text-[#292929]'
                              : state.status === 'Weekly Off'
                              ? 'bg-[#F3F3F3] border-zinc-300 text-zinc-700'
                              : 'bg-amber-50 border-amber-300 text-amber-800'
                          }`}
                        >
                          {ATTENDANCE_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-zinc-700 tabular-nums">
                        {state.otHours > 0 ? `${state.otHours.toFixed(2)}h` : '0.00h'}
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          disabled={monthLocked}
                          value={state.remarks}
                          onChange={(e) => handleRemarksChange(emp.id, e.target.value)}
                          placeholder="Optional remarks..."
                          className="w-full h-9 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-xs text-[#292929] disabled:opacity-60"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          totalItems={activeEmployeesList.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPageSize(sz);
            setPage(1);
          }}
        />
      </div>

      {/* Individual Attendance Entry Modal */}
      {isSingleModalOpen && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full border border-zinc-200 overflow-hidden shadow-lg">
            <div className="bg-[#641A16] text-white px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-base">Individual Attendance Entry</h3>
              <button
                type="button"
                onClick={() => setIsSingleModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSingle} className="p-6 space-y-4">
              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-200 text-[#81251E] text-xs rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Date <span className="text-[#81251E]">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={singleForm.date}
                    onChange={(e) => setSingleForm({ ...singleForm, date: e.target.value })}
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Employee <span className="text-[#81251E]">*</span>
                  </label>
                  <SearchableEmployeeSelect
                    employees={employees.filter((e) => e.status === 'Active')}
                    value={singleForm.employeeId}
                    onChange={(empId) => setSingleForm({ ...singleForm, employeeId: empId })}
                  />
                </div>
              </div>

              {selectedFormEmp && (
                <div className="p-3 bg-[#F3F3F3] rounded-lg border border-zinc-200 text-xs text-zinc-600 flex flex-wrap gap-3">
                  <span>
                    Department: <strong className="text-[#292929]">{selectedFormEmp.department}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Designation: <strong className="text-[#292929]">{selectedFormEmp.designation}</strong>
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Attendance Status <span className="text-[#81251E]">*</span>
                  </label>
                  <select
                    value={singleForm.attendanceStatus}
                    onChange={(e) => {
                      const next = e.target.value as AttendanceStatus;
                      setSingleForm((prev) => ({
                        ...prev,
                        attendanceStatus: next,
                        otHours:
                          (next === 'Absent' || next === 'Pending') && !prev.otException
                            ? 0
                            : prev.otHours,
                      }));
                    }}
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  >
                    {ATTENDANCE_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    OT Hours
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max="24"
                    value={singleForm.otHours}
                    onChange={(e) =>
                      setSingleForm({ ...singleForm, otHours: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono text-[#292929]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">OT Type</label>
                  <select
                    value={singleForm.otType}
                    onChange={(e) => setSingleForm({ ...singleForm, otType: e.target.value as OTType })}
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  >
                    <option value="Normal OT">Normal OT</option>
                    <option value="Holiday OT">Holiday OT</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              {(singleForm.attendanceStatus === 'Absent' ||
                singleForm.attendanceStatus === 'Pending') && (
                <label className="flex items-center gap-2 text-xs text-zinc-700">
                  <input
                    type="checkbox"
                    checked={singleForm.otException}
                    onChange={(e) =>
                      setSingleForm({ ...singleForm, otException: e.target.checked })
                    }
                    className="accent-[#641A16]"
                  />
                  <span>Authorized OT Exception (requires reason in Remarks below)</span>
                </label>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#292929] mb-1">Remarks</label>
                <input
                  type="text"
                  maxLength={300}
                  value={singleForm.remarks}
                  onChange={(e) => setSingleForm({ ...singleForm, remarks: e.target.value })}
                  placeholder="Optional note or exception justification..."
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => setIsSingleModalOpen(false)}
                  className="h-10 px-4 border border-zinc-300 text-[#292929] rounded-lg text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSingle}
                  className="h-10 px-5 bg-[#641A16] hover:bg-[#81251E] text-white rounded-lg text-sm font-semibold inline-flex items-center gap-2"
                >
                  {isSavingSingle && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save Attendance</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
