import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { Employee, Department } from '../../types';
import { downloadEmployeeImportTemplate } from '../../utils/excelExport';
import { Pagination } from '../Shared/Pagination';
import { ConfirmModal } from '../Shared/ConfirmModal';
import {
  Users,
  UserPlus,
  Search,
  Edit2,
  ToggleLeft,
  ToggleRight,
  Trash2,
  X,
  Phone,
  Mail,
  Loader2,
  Upload,
  Download,
  ArrowUpDown,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

const VALID_DEPARTMENTS: Department[] = [
  'Production',
  'Quality Control',
  'Maintenance',
  'Logistics',
  'Administration',
  'Engineering',
];

type SortKey = 'id' | 'name' | 'department' | 'joiningDate' | 'status';

export const EmployeeMaster: React.FC = () => {
  const {
    employees,
    flaggedReviewEmployees,
    attendanceRecords,
    addEmployee,
    updateEmployee,
    toggleEmployeeStatus,
    deleteEmployee,
    importEmployeesBulk,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'Admin';

  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortKey, setSortKey] = useState<SortKey>('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Confirmation modal state for destructive / deactivate actions
  const [confirmAction, setConfirmAction] = useState<{
    type: 'toggle' | 'delete';
    emp: Employee;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Excel Import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<
    Array<Omit<Employee, 'id' | 'createdAt' | 'updatedAt'> & { valid: boolean; reason?: string }>
  >([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: '',
    designation: '',
    department: 'Production' as Department,
    joiningDate: new Date().toISOString().split('T')[0],
    contactNumber: '',
    email: '',
    username: '',
  });

  const flaggedIds = useMemo(
    () => new Set(flaggedReviewEmployees.map((e) => e.id)),
    [flaggedReviewEmployees]
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleOpenAdd = () => {
    setFormData({
      name: '',
      designation: '',
      department: 'Production',
      joiningDate: new Date().toISOString().split('T')[0],
      contactNumber: '',
      email: '',
      username: '',
    });
    setEditingEmployee(null);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormData({
      name: emp.name,
      designation: emp.designation,
      department: emp.department,
      joiningDate: emp.joiningDate,
      contactNumber: emp.contactNumber,
      email: emp.email,
      username: emp.username,
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const emailClean = formData.email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    const duplicateEmail = employees.find(
      (emp) => emp.email.toLowerCase() === emailClean && emp.id !== editingEmployee?.id
    );
    if (duplicateEmail) {
      setFormError(
        `Email ${emailClean} is already assigned to ${duplicateEmail.name} (${duplicateEmail.id}).`
      );
      return;
    }

    setSaving(true);
    try {
      if (editingEmployee) {
        await updateEmployee(
          editingEmployee.id,
          {
            ...formData,
            email: emailClean,
          },
          actorName
        );
        setFeedbackMsg(`Updated employee ${formData.name} (${editingEmployee.id}).`);
      } else {
        const newId = await addEmployee(
          {
            ...formData,
            email: emailClean,
            username: formData.username.trim() || emailClean.split('@')[0] || 'employee',
            status: 'Active',
            isDemo: false,
          },
          actorName
        );
        setFeedbackMsg(`Added new employee ${formData.name} (${newId}).`);
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save employee.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      if (confirmAction.type === 'toggle') {
        await toggleEmployeeStatus(confirmAction.emp.id, actorName);
        setFeedbackMsg(
          `${confirmAction.emp.name} marked ${
            confirmAction.emp.status === 'Active' ? 'Inactive' : 'Active'
          }.`
        );
      } else {
        await deleteEmployee(confirmAction.emp.id, actorName);
        setFeedbackMsg(`Deleted employee ${confirmAction.emp.name} (${confirmAction.emp.id}).`);
      }
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImportError('');
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

      if (rawJson.length === 0) {
        setImportError('The uploaded spreadsheet contains no rows.');
        setImportRows([]);
        return;
      }

      const existingEmails = new Set(employees.map((emp) => emp.email.trim().toLowerCase()));
      const seenInFile = new Set<string>();

      const parsed = rawJson.map((row) => {
        const name = String(row['Full Name'] || row['Name'] || row['name'] || '').trim();
        const deptRaw = String(row['Department'] || row['department'] || 'Production').trim();
        const department = VALID_DEPARTMENTS.includes(deptRaw as Department)
          ? (deptRaw as Department)
          : 'Production';
        const designation = String(row['Designation'] || row['designation'] || 'Operator').trim();
        const email = String(row['Email'] || row['email'] || '').trim().toLowerCase();
        const contactNumber = String(
          row['Contact Number'] || row['Phone'] || row['contactNumber'] || '+971 50 000 0000'
        ).trim();
        const rawDate = String(
          row['Joining Date (YYYY-MM-DD)'] ||
            row['Joining Date'] ||
            row['joiningDate'] ||
            new Date().toISOString().split('T')[0]
        ).trim();
        const joiningDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
          ? rawDate
          : new Date().toISOString().split('T')[0];
        const username = String(
          row['Username'] || row['username'] || email.split('@')[0] || name.toLowerCase().replace(/\s+/g, '')
        ).trim();
        const statusRaw = String(row['Status (Active/Inactive)'] || row['Status'] || 'Active').trim();
        const status: 'Active' | 'Inactive' = statusRaw === 'Inactive' ? 'Inactive' : 'Active';

        let valid = true;
        let reason = '';
        if (name.length < 2) {
          valid = false;
          reason = 'Name missing';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          valid = false;
          reason = 'Invalid email';
        } else if (existingEmails.has(email) || seenInFile.has(email)) {
          valid = false;
          reason = 'Duplicate email';
        }
        if (email) seenInFile.add(email);

        return {
          name,
          department,
          designation,
          email,
          contactNumber,
          joiningDate,
          username,
          status,
          isDemo: false,
          valid,
          reason,
        };
      });

      setImportRows(parsed);
    } catch {
      setImportError('Failed to parse file. Please upload a valid .xlsx or .csv file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    const validRows = importRows.filter((r) => r.valid);
    if (validRows.length === 0) return;
    setImporting(true);
    try {
      const count = await importEmployeesBulk(validRows, actorName);
      setImportOpen(false);
      setImportRows([]);
      setFeedbackMsg(`Successfully imported ${count} employee(s) from Excel.`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = employees.filter((emp) => {
      const matchesSearch =
        !q ||
        emp.name.toLowerCase().includes(q) ||
        emp.id.toLowerCase().includes(q) ||
        emp.designation.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q);
      const matchesDept = departmentFilter === 'All' || emp.department === departmentFilter;
      const matchesStatus = statusFilter === 'All' || emp.status === statusFilter;
      return matchesSearch && matchesDept && matchesStatus;
    });

    list.sort((a, b) => {
      const cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [employees, searchTerm, departmentFilter, statusFilter, sortKey, sortDir]);

  const paginatedEmployees = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, page, pageSize]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-xl border border-zinc-200 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#641A16]" />
            <span>Employees Directory</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Manage employee profiles, departments, designations, and Google Sign-In emails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => downloadEmployeeImportTemplate()}
            className="h-10 px-3.5 bg-[#F3F3F3] hover:bg-zinc-200 text-[#292929] font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-4 h-4 text-[#641A16]" />
            <span>Import Template</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setImportRows([]);
              setImportError('');
              setImportOpen(true);
            }}
            className="h-10 px-3.5 bg-[#292929] hover:bg-zinc-800 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Import Excel</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="h-10 px-4 bg-[#641A16] hover:bg-[#81251E] text-white font-semibold rounded-lg text-sm inline-flex items-center gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Employee</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg('')}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-zinc-200 flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            placeholder="Search by ID, name, email, designation..."
            className="w-full h-10 pl-9 pr-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929] focus:outline-none focus:ring-2 focus:ring-[#641A16]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Department"
            className="h-10 bg-[#F3F3F3] border border-zinc-300 rounded-lg px-3 text-sm text-[#292929]"
          >
            <option value="All">All Departments</option>
            {VALID_DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Status"
            className="h-10 bg-[#F3F3F3] border border-zinc-300 rounded-lg px-3 text-sm text-[#292929]"
          >
            <option value="All">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F3F3F3] border-b border-zinc-200 text-xs text-zinc-600 font-semibold">
                <th className="py-3 px-4 w-32">
                  <button
                    type="button"
                    onClick={() => handleSort('id')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Employee ID</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Name & Contact</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('department')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Department / Designation</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 w-32">
                  <button
                    type="button"
                    onClick={() => handleSort('joiningDate')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Joining Date</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 w-28">
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-[#292929]"
                  >
                    <span>Status</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right w-36">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {paginatedEmployees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-zinc-500 text-sm">
                    {employees.length === 0
                      ? 'No employee records found. Add employees to get started.'
                      : 'No employees match the selected search or filters.'}
                  </td>
                </tr>
              ) : (
                paginatedEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#F3F3F3]/60">
                    <td className="py-3 px-4 font-mono font-semibold text-[#292929] tabular-nums">
                      <div>{emp.id}</div>
                      {flaggedIds.has(emp.id) && (
                        <div className="text-[11px] font-sans font-semibold text-[#B99A62]">
                          Review Suggested
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#292929]">{emp.name}</div>
                      <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-3 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {emp.contactNumber}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          {emp.email}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#292929]">{emp.department}</div>
                      <div className="text-xs text-zinc-500">{emp.designation}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-zinc-600 tabular-nums">
                      {emp.joiningDate}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          emp.status === 'Active' ? 'text-emerald-700' : 'text-[#81251E]'
                        }`}
                      >
                        {emp.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(emp)}
                        title="Edit Employee"
                        className="p-2 bg-[#F3F3F3] hover:bg-[#641A16] hover:text-white text-zinc-700 rounded-lg transition-colors inline-block"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'toggle', emp })}
                        title={emp.status === 'Active' ? 'Deactivate Employee' : 'Activate Employee'}
                        className={`p-2 rounded-lg transition-colors inline-block ${
                          emp.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-amber-50 hover:text-amber-700'
                            : 'bg-red-50 text-[#81251E] hover:bg-emerald-50 hover:text-emerald-700'
                        }`}
                      >
                        {emp.status === 'Active' ? (
                          <ToggleRight className="w-3.5 h-3.5" />
                        ) : (
                          <ToggleLeft className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'delete', emp })}
                        title="Delete Employee"
                        className="p-2 bg-[#F3F3F3] hover:bg-[#81251E] hover:text-white text-zinc-600 rounded-lg transition-colors inline-block"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          totalItems={filteredAndSorted.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPageSize(sz);
            setPage(1);
          }}
        />
      </div>

      {/* Add / Edit Employee Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full border border-zinc-200 overflow-hidden shadow-lg">
            <div className="bg-[#641A16] text-white px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-base">
                {editingEmployee ? `Edit Employee (${editingEmployee.id})` : 'Add New Employee'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-[#81251E] text-xs rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#292929] mb-1">
                  Full Name <span className="text-[#81251E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter employee full name"
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Department <span className="text-[#81251E]">*</span>
                  </label>
                  <select
                    value={formData.department}
                    onChange={(e) =>
                      setFormData({ ...formData, department: e.target.value as Department })
                    }
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  >
                    {VALID_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Designation <span className="text-[#81251E]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    placeholder="Job title / role"
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Contact Number <span className="text-[#81251E]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    value={formData.contactNumber}
                    onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
                    placeholder="+971 50 000 0000"
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Google Email (Portal Access) <span className="text-[#81251E]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={150}
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="employee@gmail.com"
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Username <span className="text-[#81251E]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={64}
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    placeholder="Short portal handle"
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#292929] mb-1">
                    Joining Date <span className="text-[#81251E]">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.joiningDate}
                    onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                    className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-10 px-4 border border-zinc-300 text-[#292929] rounded-lg text-sm font-medium hover:bg-[#F3F3F3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 bg-[#641A16] hover:bg-[#81251E] text-white rounded-lg text-sm font-semibold inline-flex items-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingEmployee ? 'Update Employee' : 'Save Employee'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-2xl w-full border border-zinc-200 overflow-hidden shadow-lg">
            <div className="bg-[#292929] text-white px-6 py-4 flex justify-between items-center">
              <h3 className="font-bold text-base">Import Employees from Excel (.xlsx / .csv)</h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#F3F3F3] rounded-lg border border-zinc-200">
                <div className="text-xs text-zinc-600">
                  Upload an Excel file matching the template columns (Full Name, Department, Designation, Email, Contact Number, Joining Date).
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadEmployeeImportTemplate()}
                    className="h-9 px-3 bg-white border border-zinc-300 rounded-lg text-xs font-semibold text-[#292929] hover:bg-zinc-50"
                  >
                    Download Template
                  </button>
                  <label className="h-9 px-3.5 bg-[#641A16] hover:bg-[#81251E] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose File</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleExcelFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {importError && (
                <div className="p-3 bg-red-50 border border-red-200 text-[#81251E] text-xs rounded-lg">
                  {importError}
                </div>
              )}

              {importRows.length > 0 && (
                <div className="border border-zinc-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#F3F3F3] border-b border-zinc-200 text-xs font-semibold text-[#292929] flex justify-between">
                    <span>Preview ({importRows.length} rows)</span>
                    <span className="tabular-nums">
                      Valid: {importRows.filter((r) => r.valid).length} · Skipped:{' '}
                      {importRows.filter((r) => !r.valid).length}
                    </span>
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-white text-zinc-500">
                          <th className="py-2 px-3">Name</th>
                          <th className="py-2 px-3">Department</th>
                          <th className="py-2 px-3">Email</th>
                          <th className="py-2 px-3">Validation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {importRows.map((row, i) => (
                          <tr key={i} className={row.valid ? '' : 'bg-red-50/50'}>
                            <td className="py-2 px-3 font-medium text-[#292929]">{row.name || '—'}</td>
                            <td className="py-2 px-3 text-zinc-600">{row.department}</td>
                            <td className="py-2 px-3 font-mono text-zinc-600">{row.email || '—'}</td>
                            <td className="py-2 px-3">
                              {row.valid ? (
                                <span className="text-emerald-700 font-semibold">Ready</span>
                              ) : (
                                <span className="text-[#81251E] font-semibold">{row.reason}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="h-9 px-4 border border-zinc-300 text-[#292929] rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importing || importRows.filter((r) => r.valid).length === 0}
                  onClick={handleConfirmImport}
                  className="h-9 px-4 bg-[#641A16] hover:bg-[#81251E] disabled:opacity-50 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    Import {importRows.filter((r) => r.valid).length} Valid Employee(s)
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'delete'
            ? `Delete Employee (${confirmAction.emp.id})`
            : confirmAction?.emp.status === 'Active'
            ? `Deactivate Employee (${confirmAction.emp.id})`
            : `Activate Employee (${confirmAction?.emp.id})`
        }
        message={
          confirmAction?.type === 'delete'
            ? (() => {
                const count = attendanceRecords.filter(
                  (r) => r.employeeId === confirmAction.emp.id
                ).length;
                return count > 0
                  ? `${confirmAction.emp.name} has ${count} recorded attendance entries. Deleting the profile will remove them from Employee Master and revoke portal sign-in. Consider Deactivating instead to preserve full directory linkage.`
                  : `Permanently delete ${confirmAction.emp.name} (${confirmAction.emp.id}) from Employee Master and revoke portal access?`;
              })()
            : `Change employment status for ${confirmAction?.emp.name} to ${
                confirmAction?.emp.status === 'Active' ? 'Inactive (revokes portal access)' : 'Active'
              }?`
        }
        confirmLabel={
          confirmAction?.type === 'delete'
            ? 'Delete Employee'
            : confirmAction?.emp.status === 'Active'
            ? 'Deactivate'
            : 'Activate'
        }
        destructive={confirmAction?.type === 'delete' || confirmAction?.emp.status === 'Active'}
        busy={confirmBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};
