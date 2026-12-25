import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { AttendanceRecord, OTType } from '../../types';
import { SearchableEmployeeSelect } from '../Shared/SearchableEmployeeSelect';
import { Pagination } from '../Shared/Pagination';
import { ConfirmModal } from '../Shared/ConfirmModal';
import {
  Clock,
  CheckSquare,
  Square,
  CheckCheck,
  Plus,
  Search,
  Save,
  Loader2,
  Lock,
  AlertCircle,
  Check,
  Trash2,
  X,
} from 'lucide-react';

export const OTManagementView: React.FC = () => {
  const {
    employees,
    attendanceRecords,
    bulkAddAttendance,
    addAttendanceRecord,
    updateAttendanceRecord,
    ensureMonthLoaded,
    isMonthLocked,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'Admin';

  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Batch OT Controls
  const [batchOtHours, setBatchOtHours] = useState<string>('2.0');
  const [batchOtType, setBatchOtType] = useState<OTType>('Normal OT');
  const [batchRemarks, setBatchRemarks] = useState<string>('');
  const [allowAbsentException, setAllowAbsentException] = useState<boolean>(false);

  const [savingBulk, setSavingBulk] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Individual OT Modal
  const [indModalOpen, setIndModalOpen] = useState(false);
  const [indEmpId, setIndEmpId] = useState('');
  const [indDate, setIndDate] = useState(selectedDate);
  const [indOtHours, setIndOtHours] = useState('1.5');
  const [indOtType, setIndOtType] = useState<OTType>('Normal OT');
  const [indException, setIndException] = useState(false);
  const [indRemarks, setIndRemarks] = useState('');
  const [savingInd, setSavingInd] = useState(false);
  const [indError, setIndError] = useState('');

  // Clear OT Confirmation
  const [clearTarget, setClearTarget] = useState<AttendanceRecord | null>(null);
  const [clearing, setClearing] = useState(false);

  const monthKey = selectedDate.slice(0, 7);
  const monthLocked = isMonthLocked(monthKey);

  useEffect(() => {
    ensureMonthLoaded(monthKey);
  }, [monthKey, ensureMonthLoaded]);

  const activeEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return employees.filter((e) => {
      if (e.status !== 'Active') return false;
      const matchesDept = deptFilter === 'All' || e.department === deptFilter;
      const matchesSearch =
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q);
      return matchesDept && matchesSearch;
    });
  }, [employees, deptFilter, searchTerm]);

  const paginatedStaff = useMemo(() => {
    const start = (page - 1) * pageSize;
    return activeEmployees.slice(start, start + pageSize);
  }, [activeEmployees, page, pageSize]);

  const dateRecordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendanceRecords
      .filter((r) => r.date === selectedDate)
      .forEach((r) => map.set(r.employeeId, r));
    return map;
  }, [attendanceRecords, selectedDate]);

  // Real OT KPIs for selectedDate and selectedMonth
  const otStats = useMemo(() => {
    let dayTotal = 0;
    let dayStaffCount = 0;
    dateRecordMap.forEach((r) => {
      const h = Number(r.otHours || 0);
      if (h > 0) {
        dayTotal += h;
        dayStaffCount++;
      }
    });

    let monthTotal = 0;
    let normalMonth = 0;
    let holidayMonth = 0;
    attendanceRecords
      .filter((r) => r.date.startsWith(monthKey))
      .forEach((r) => {
        const h = Number(r.otHours || 0);
        monthTotal += h;
        if (r.otType === 'Normal OT') normalMonth += h;
        else if (r.otType === 'Holiday OT') holidayMonth += h;
      });

    return { dayTotal, dayStaffCount, monthTotal, normalMonth, holidayMonth };
  }, [dateRecordMap, attendanceRecords, monthKey]);

  const toggleSelect = (id: string) => {
    setSelectedEmpIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    const visibleIds = activeEmployees.map((e) => e.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedEmpIds.includes(id));
    if (allSelected) {
      setSelectedEmpIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedEmpIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  // Business Rule (§10):
  // Only selected employees receive OT. Unselected keep 0 OT.
  // Absent / Pending receive 0 OT unless Authorized OT Exception + reason is given.
  const handleApplyBulkOt = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    if (monthLocked) {
      setErrorMsg(`Month ${monthKey} is Published and locked. Reopen in Approvals to modify OT.`);
      return;
    }
    if (selectedEmpIds.length === 0) {
      setErrorMsg('Select at least one employee to allocate overtime.');
      return;
    }

    const parsedOt = parseFloat(batchOtHours);
    if (isNaN(parsedOt) || parsedOt < 0 || parsedOt > 24) {
      setErrorMsg('Enter valid OT hours between 0 and 24 (decimals supported, e.g. 1.5, 2.25).');
      return;
    }

    if (allowAbsentException && !batchRemarks.trim()) {
      setErrorMsg('Please enter an authorization reason in Remarks for Absent/Pending OT exceptions.');
      return;
    }

    setSavingBulk(true);
    try {
      const updates: Omit<AttendanceRecord, 'id' | 'lastUpdated'>[] = [];
      let skippedAbsentCount = 0;

      selectedEmpIds.forEach((empId) => {
        const emp = employees.find((e) => e.id === empId);
        if (!emp) return;
        const existing = dateRecordMap.get(empId);
        const status = existing ? existing.attendanceStatus : 'Pending';
        const isAbsentOrPending = status === 'Absent' || status === 'Pending';

        if (isAbsentOrPending && parsedOt > 0 && !allowAbsentException) {
          skippedAbsentCount++;
          return;
        }

        updates.push({
          date: selectedDate,
          employeeId: emp.id,
          employeeEmail: emp.email.toLowerCase(),
          employeeName: emp.name,
          department: emp.department,
          designation: emp.designation,
          attendanceStatus: status,
          otHours: parsedOt,
          otType: batchOtType,
          otException: isAbsentOrPending && parsedOt > 0 && allowAbsentException,
          remarks:
            batchRemarks.trim() ||
            existing?.remarks ||
            (parsedOt > 0 ? 'Overtime approved' : 'OT cleared'),
          enteredBy: actorName,
          isDemo: false,
        });
      });

      if (updates.length === 0) {
        setErrorMsg(
          'Selected employees are Absent or Pending (unmarked). Mark attendance in Attendance first, or enable Authorized OT Exception with a reason.'
        );
        return;
      }

      await bulkAddAttendance(updates, actorName);
      setSuccessMsg(
        `Applied ${parsedOt.toFixed(2)}h (${batchOtType}) to ${updates.length} selected employee(s) on ${selectedDate}.${
          skippedAbsentCount > 0
            ? ` Skipped ${skippedAbsentCount} Absent/Pending employee(s) without exception.`
            : ''
        }`
      );
      setSelectedEmpIds([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save OT entries.');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleSaveIndividualOt = async (e: React.FormEvent) => {
    e.preventDefault();
    setIndError('');

    const emp = employees.find((x) => x.id === indEmpId);
    if (!emp) {
      setIndError('Select an employee.');
      return;
    }

    const parsedOt = parseFloat(indOtHours);
    if (isNaN(parsedOt) || parsedOt < 0 || parsedOt > 24) {
      setIndError('Enter OT hours between 0 and 24.');
      return;
    }

    const existing = attendanceRecords.find(
      (r) => r.employeeId === emp.id && r.date === indDate
    );

    // Prevent duplicate OT entry on the same employee/date
    if (existing && Number(existing.otHours || 0) > 0) {
      setIndError(
        `OT for ${emp.name} on ${indDate} is already logged (${Number(existing.otHours).toFixed(2)}h). Use the roster table or Daily Records to edit or clear it.`
      );
      return;
    }

    const status = existing ? existing.attendanceStatus : 'Pending';
    const isAbsentOrPending = status === 'Absent' || status === 'Pending';

    if (isAbsentOrPending && parsedOt > 0 && !indException) {
      setIndError(
        `Employee is marked ${status} on ${indDate}. Mark attendance first or check Authorized OT Exception with a reason.`
      );
      return;
    }
    if (indException && !indRemarks.trim()) {
      setIndError('Exception reason is required in Remarks.');
      return;
    }

    setSavingInd(true);
    try {
      if (existing) {
        await updateAttendanceRecord(
          existing.id,
          {
            otHours: parsedOt,
            otType: indOtType,
            otException: isAbsentOrPending && parsedOt > 0 && indException,
            remarks: indRemarks.trim() || existing.remarks,
            enteredBy: actorName,
          },
          actorName
        );
      } else {
        await addAttendanceRecord(
          {
            date: indDate,
            employeeId: emp.id,
            employeeEmail: emp.email.toLowerCase(),
            employeeName: emp.name,
            department: emp.department,
            designation: emp.designation,
            attendanceStatus: 'Pending',
            otHours: parsedOt,
            otType: indOtType,
            otException: parsedOt > 0 && indException,
            remarks: indRemarks.trim() || 'Individual OT recorded',
            enteredBy: actorName,
            isDemo: false,
          },
          actorName
        );
      }
      setIndModalOpen(false);
      setSuccessMsg(`Saved ${parsedOt.toFixed(2)}h OT for ${emp.name} on ${indDate}.`);
    } catch (err) {
      setIndError(err instanceof Error ? err.message : 'Unable to save OT.');
    } finally {
      setSavingInd(false);
    }
  };

  const handleConfirmClearOt = async () => {
    if (!clearTarget) return;
    setClearing(true);
    try {
      await updateAttendanceRecord(
        clearTarget.id,
        {
          otHours: 0,
          otException: false,
          remarks: clearTarget.remarks || 'OT reset to 0',
          enteredBy: actorName,
        },
        actorName
      );
      setSuccessMsg(`Cleared OT hours for ${clearTarget.employeeName} on ${clearTarget.date}.`);
      setClearTarget(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to clear OT.');
      setClearTarget(null);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-xl border border-zinc-200 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#641A16]" />
            <span>OT Management</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Assign overtime strictly to selected employees. Unselected and Absent staff remain at 0.00 OT hours.
          </p>
        </div>

        <button
          type="button"
          disabled={monthLocked}
          onClick={() => {
            setIndEmpId(employees.find((e) => e.status === 'Active')?.id || '');
            setIndDate(selectedDate);
            setIndOtHours('1.5');
            setIndException(false);
            setIndRemarks('');
            setIndError('');
            setIndModalOpen(true);
          }}
          className="h-10 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-50 text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Individual OT Entry</span>
        </button>
      </div>

      {monthLocked && (
        <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm rounded-xl flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Month <strong>{monthKey}</strong> is Published and locked. Reopen in Approvals to modify OT.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-[#81251E] text-xs sm:text-sm rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* OT Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">OT Employees ({selectedDate})</div>
          <div className="text-2xl font-bold text-[#292929] tabular-nums mt-2">
            {otStats.dayStaffCount}
          </div>
          <div className="text-xs text-zinc-500 mt-1">Staff with OT &gt; 0</div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Daily OT Total</div>
          <div className="text-2xl font-bold text-[#641A16] font-mono tabular-nums mt-2">
            {otStats.dayTotal.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">{selectedDate}</div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Monthly Normal / Holiday OT</div>
          <div className="text-lg font-bold text-[#292929] font-mono tabular-nums mt-2">
            {otStats.normalMonth.toFixed(2)}h / {otStats.holidayMonth.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">{monthKey}</div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-zinc-200">
          <div className="text-xs font-semibold text-zinc-500">Monthly Total OT</div>
          <div className="text-2xl font-bold text-[#641A16] font-mono tabular-nums mt-2">
            {otStats.monthTotal.toFixed(2)}h
          </div>
          <div className="text-xs text-zinc-500 mt-1">Synced with daily records</div>
        </div>
      </div>

      {/* Filter & Bulk Allocation Panel */}
      <div className="bg-white p-5 rounded-xl border border-zinc-200 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-600 mb-1">OT Date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setSelectedEmpIds([]);
                setPage(1);
              }}
              className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
            />
          </div>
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
            <label className="block text-xs font-semibold text-zinc-600 mb-1">Search Employee</label>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Name, ID, designation..."
                className="w-full h-10 pl-9 pr-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
              />
            </div>
          </div>
        </div>

        {/* Bulk OT Controls */}
        <div className="pt-4 border-t border-zinc-200 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="h-10 px-3 bg-[#F3F3F3] hover:bg-zinc-200 text-[#292929] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-4 h-4 text-[#641A16]" />
              <span>
                {activeEmployees.length > 0 &&
                activeEmployees.every((e) => selectedEmpIds.includes(e.id))
                  ? 'Deselect All'
                  : `Select All (${activeEmployees.length})`}
              </span>
            </button>
            <span className="text-xs text-zinc-600 tabular-nums">
              {selectedEmpIds.length} selected
            </span>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-zinc-600 mb-1">
              OT Hours (Decimal)
            </label>
            <input
              type="number"
              step="0.25"
              min="0"
              max="24"
              value={batchOtHours}
              onChange={(e) => setBatchOtHours(e.target.value)}
              className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono font-bold text-[#641A16]"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-zinc-600 mb-1">OT Type</label>
            <select
              value={batchOtType}
              onChange={(e) => setBatchOtType(e.target.value as OTType)}
              className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
            >
              <option value="Normal OT">Normal OT</option>
              <option value="Holiday OT">Holiday OT</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-zinc-600 mb-1">Remarks</label>
            <input
              type="text"
              value={batchRemarks}
              onChange={(e) => setBatchRemarks(e.target.value)}
              placeholder="Reason / shift note..."
              className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              disabled={savingBulk || monthLocked || selectedEmpIds.length === 0}
              onClick={handleApplyBulkOt}
              className="w-full h-10 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-50 text-white font-semibold rounded-lg text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {savingBulk ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Apply OT</span>
            </button>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-zinc-600">
          <input
            type="checkbox"
            checked={allowAbsentException}
            onChange={(e) => setAllowAbsentException(e.target.checked)}
            className="accent-[#641A16]"
          />
          <span>
            Allow Authorized OT Exception for Absent/Pending staff (requires Remarks above)
          </span>
        </label>
      </div>

      {/* OT Roster Table */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F3F3F3] border-b border-zinc-200 text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4 w-10 text-center">
                  <button type="button" onClick={toggleSelectAll} aria-label="Toggle select all">
                    {activeEmployees.length > 0 &&
                    activeEmployees.every((e) => selectedEmpIds.includes(e.id)) ? (
                      <CheckSquare className="w-4 h-4 text-[#641A16]" />
                    ) : (
                      <Square className="w-4 h-4 text-zinc-400" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Attendance ({selectedDate})</th>
                <th className="py-3 px-4 text-right">OT Hours</th>
                <th className="py-3 px-4">OT Type</th>
                <th className="py-3 px-4">Remarks</th>
                <th className="py-3 px-4 text-right">Clear</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {paginatedStaff.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-zinc-500 text-sm">
                    No active employees found.
                  </td>
                </tr>
              ) : (
                paginatedStaff.map((emp) => {
                  const rec = dateRecordMap.get(emp.id);
                  const isSelected = selectedEmpIds.includes(emp.id);
                  const status = rec ? rec.attendanceStatus : 'Pending';
                  const ot = rec ? Number(rec.otHours || 0) : 0;

                  return (
                    <tr
                      key={emp.id}
                      className={`hover:bg-[#F3F3F3]/60 ${isSelected ? 'bg-[#641A16]/5' : ''}`}
                    >
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelect(emp.id)}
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
                              : 'text-zinc-600'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#641A16]">
                        {ot.toFixed(2)}h
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-700">
                        {ot > 0 ? rec?.otType : '—'}
                        {rec?.otException && (
                          <span className="ml-1.5 text-[11px] font-semibold text-[#B99A62]">
                            (Exception)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-500 truncate max-w-[200px]">
                        {rec?.remarks || '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {rec && ot > 0 && !monthLocked && (
                          <button
                            type="button"
                            onClick={() => setClearTarget(rec)}
                            title="Reset OT to 0"
                            className="p-1.5 bg-[#F3F3F3] hover:bg-[#81251E] hover:text-white text-zinc-600 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
          totalItems={activeEmployees.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPageSize(sz);
            setPage(1);
          }}
        />
      </div>

      {/* Individual OT Modal */}
      {indModalOpen && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full border border-zinc-200 overflow-hidden shadow-lg">
            <div className="bg-[#641A16] text-white px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-base">Individual OT Entry</h3>
              <button
                type="button"
                onClick={() => setIndModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveIndividualOt} className="p-6 space-y-4">
              {indError && (
                <div className="p-3 bg-red-50 border border-red-200 text-[#81251E] text-xs rounded-lg">
                  {indError}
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
                    value={indDate}
                    onChange={(e) => setIndDate(e.target.value)}
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Employee <span className="text-[#81251E]">*</span>
                  </label>
                  <SearchableEmployeeSelect
                    employees={employees.filter((e) => e.status === 'Active')}
                    value={indEmpId}
                    onChange={setIndEmpId}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    OT Hours (Decimal) <span className="text-[#81251E]">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max="24"
                    required
                    value={indOtHours}
                    onChange={(e) => setIndOtHours(e.target.value)}
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm font-mono font-bold text-[#641A16]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">OT Type</label>
                  <select
                    value={indOtType}
                    onChange={(e) => setIndOtType(e.target.value as OTType)}
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  >
                    <option value="Normal OT">Normal OT</option>
                    <option value="Holiday OT">Holiday OT</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={indException}
                  onChange={(e) => setIndException(e.target.checked)}
                  className="accent-[#641A16]"
                />
                <span>Authorized OT Exception (if Absent/Pending)</span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-[#292929] mb-1">Remarks</label>
                <input
                  type="text"
                  maxLength={300}
                  value={indRemarks}
                  onChange={(e) => setIndRemarks(e.target.value)}
                  placeholder="Overtime description..."
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => setIndModalOpen(false)}
                  className="h-10 px-4 border border-zinc-300 text-[#292929] rounded-lg text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingInd}
                  className="h-10 px-5 bg-[#641A16] hover:bg-[#81251E] text-white rounded-lg text-sm font-semibold inline-flex items-center gap-2"
                >
                  {savingInd && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save OT Entry</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(clearTarget)}
        title="Reset Overtime Hours to 0"
        message={`Reset OT hours for ${clearTarget?.employeeName} on ${clearTarget?.date} from ${clearTarget?.otHours}h to 0.00h?`}
        confirmLabel="Clear OT"
        destructive
        busy={clearing}
        onConfirm={handleConfirmClearOt}
        onCancel={() => setClearTarget(null)}
      />
    </div>
  );
};
