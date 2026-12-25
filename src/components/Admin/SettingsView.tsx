import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { OTType } from '../../types';
import { initialCompanySettings } from '../../mockData';
import { ConfirmModal } from '../Shared/ConfirmModal';
import {
  Settings,
  Building2,
  Database,
  Trash2,
  Check,
  Loader2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    verifiedDemoEmployees,
    verifiedDemoAttendanceCount,
    flaggedReviewEmployees,
    removeVerifiedDemoData,
  } = useApp();
  const { firebaseUser } = useAuth();
  const actorName = firebaseUser?.displayName || firebaseUser?.email || 'Admin';

  const [formData, setFormData] = useState({
    companyName: settings.companyName,
    legalName: settings.legalName,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    website: settings.website,
    logoUrl: settings.logoUrl,
    standardWorkingHours: settings.standardWorkingHours,
    financialYearLabel: settings.financialYearLabel || 'FY 2026',
    pdfFooterText: settings.pdfFooterText || '',
    excelHeaderNote: settings.excelHeaderNote || '',
    otDefaultType: (settings.otDefaultType || 'Normal OT') as OTType,
  });

  useEffect(() => {
    setFormData({
      companyName: settings.companyName,
      legalName: settings.legalName,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      website: settings.website,
      logoUrl: settings.logoUrl,
      standardWorkingHours: settings.standardWorkingHours,
      financialYearLabel: settings.financialYearLabel || 'FY 2026',
      pdfFooterText: settings.pdfFooterText || '',
      excelHeaderNote: settings.excelHeaderNote || '',
      otDefaultType: (settings.otDefaultType || 'Normal OT') as OTType,
    });
  }, [settings]);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [confirmCleanup, setConfirmCleanup] = useState(false);
  const [cleaningDemo, setCleaningDemo] = useState(false);
  const [cleanupMsg, setCleanupMsg] = useState('');

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await updateSettings(formData, actorName);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetCorporateDefaults = () => {
    setFormData({
      companyName: initialCompanySettings.companyName,
      legalName: initialCompanySettings.legalName,
      address: initialCompanySettings.address,
      phone: initialCompanySettings.phone,
      email: initialCompanySettings.email,
      website: initialCompanySettings.website,
      logoUrl: initialCompanySettings.logoUrl,
      standardWorkingHours: initialCompanySettings.standardWorkingHours,
      financialYearLabel: initialCompanySettings.financialYearLabel || 'FY 2026',
      pdfFooterText: initialCompanySettings.pdfFooterText || '',
      excelHeaderNote: initialCompanySettings.excelHeaderNote || '',
      otDefaultType: (initialCompanySettings.otDefaultType || 'Normal OT') as OTType,
    });
  };

  const handleConfirmCleanup = async () => {
    setCleaningDemo(true);
    setCleanupMsg('');
    try {
      const res = await removeVerifiedDemoData(actorName);
      setCleanupMsg(
        `Removed ${res.employeesRemoved} verified demo employee(s) and ${res.attendanceRemoved} demo attendance record(s).`
      );
      setConfirmCleanup(false);
    } finally {
      setCleaningDemo(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#292929] flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#641A16]" />
            <span>System Settings & Corporate Branding</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Configure MARDAS corporate details for PDF/Excel reports, shift standards, and database hygiene.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetCorporateDefaults}
          className="h-10 px-4 bg-[#F3F3F3] hover:bg-zinc-200 border border-zinc-200 text-[#292929] font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#641A16]" />
          <span>Load Official MARDAS Defaults</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Company & Report Branding Form */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-zinc-200 p-6 space-y-5">
          <h2 className="text-base font-bold text-[#292929] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#641A16]" />
            <span>Company Profile & Report Templates</span>
          </h2>

          {savedSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-700" />
              <span>Corporate settings saved to Cloud Firestore.</span>
            </div>
          )}

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Company Short Name <span className="text-[#81251E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.companyName}
                  onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Legal Entity Name <span className="text-[#81251E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.legalName}
                  onChange={(e) => setFormData({ ...formData, legalName: e.target.value })}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Corporate Address <span className="text-[#81251E]">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Phone <span className="text-[#81251E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Email <span className="text-[#81251E]">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Website <span className="text-[#81251E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.website}
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-zinc-100">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Standard Shift Hours
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={formData.standardWorkingHours}
                  onChange={(e) =>
                    setFormData({ ...formData, standardWorkingHours: Number(e.target.value) || 8 })
                  }
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929] font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Default OT Type
                </label>
                <select
                  value={formData.otDefaultType}
                  onChange={(e) =>
                    setFormData({ ...formData, otDefaultType: e.target.value as OTType })
                  }
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                >
                  <option value="Normal OT">Normal OT</option>
                  <option value="Holiday OT">Holiday OT</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Reporting Year Label
                </label>
                <input
                  type="text"
                  value={formData.financialYearLabel}
                  onChange={(e) => setFormData({ ...formData, financialYearLabel: e.target.value })}
                  className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                PDF Report Footer Text
              </label>
              <input
                type="text"
                maxLength={250}
                value={formData.pdfFooterText}
                onChange={(e) => setFormData({ ...formData, pdfFooterText: e.target.value })}
                className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Excel Workbook Header Note
              </label>
              <input
                type="text"
                maxLength={200}
                value={formData.excelHeaderNote}
                onChange={(e) => setFormData({ ...formData, excelHeaderNote: e.target.value })}
                className="w-full h-10 px-3 bg-[#F3F3F3] border border-zinc-300 rounded-lg text-sm text-[#292929]"
              />
            </div>

            <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={formData.logoUrl}
                  alt="Company Logo Preview"
                  referrerPolicy="no-referrer"
                  className="h-10 w-auto max-w-[140px] object-contain border border-zinc-200 rounded p-1 bg-white"
                />
                <span className="text-xs text-zinc-500">
                  Official logo applied to headers, PDF & Excel
                </span>
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="h-10 px-5 bg-[#641A16] hover:bg-[#81251E] text-white rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Settings</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Safe Demo Data Hygiene */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
            <h2 className="text-base font-bold text-[#292929] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#641A16]" />
              <span>Database Hygiene & Cleanup</span>
            </h2>

            <p className="text-xs text-zinc-600 leading-relaxed">
              Verified test/demo records are automatically excluded from all production dashboards,
              attendance sheets, and reports. Real company records are strictly preserved.
            </p>

            <div className="p-3.5 rounded-lg bg-[#F3F3F3] border border-zinc-200 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-zinc-600">Verified Demo Employees:</span>
                <strong className="font-mono text-[#292929]">{verifiedDemoEmployees.length}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Verified Demo Attendance Rows:</span>
                <strong className="font-mono text-[#292929]">
                  {verifiedDemoAttendanceCount}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Flagged for Manual Review:</span>
                <strong className="font-mono text-[#B99A62]">
                  {flaggedReviewEmployees.length}
                </strong>
              </div>
            </div>

            {cleanupMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg">
                {cleanupMsg}
              </div>
            )}

            <button
              type="button"
              disabled={
                cleaningDemo ||
                (verifiedDemoEmployees.length === 0 && verifiedDemoAttendanceCount === 0)
              }
              onClick={() => setConfirmCleanup(true)}
              className="w-full h-10 px-4 bg-[#81251E] hover:bg-[#641A16] disabled:opacity-45 text-white rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove Verified Demo Records Only</span>
            </button>

            {flaggedReviewEmployees.length > 0 && (
              <div className="pt-3 border-t border-zinc-200 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#292929]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#B99A62]" />
                  <span>Preserved Records Flagged for Review</span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  These records match legacy test IDs/emails without an explicit demo tag and were
                  preserved safely. Review or delete them manually in Employees if unintended.
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {flaggedReviewEmployees.map((emp) => (
                    <div
                      key={emp.id}
                      className="px-2.5 py-1.5 bg-[#F3F3F3] rounded border border-zinc-200 text-xs flex justify-between gap-2"
                    >
                      <span className="font-mono font-semibold text-[#292929]">{emp.id}</span>
                      <span className="text-zinc-600 truncate">{emp.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmCleanup}
        title="Remove Verified Demo Records"
        message={`Permanently delete ${verifiedDemoEmployees.length} verified demo employee(s) and ${verifiedDemoAttendanceCount} verified demo attendance record(s) from Firestore? Real company records will not be touched.`}
        confirmLabel="Remove Verified Demo Data"
        destructive
        busy={cleaningDemo}
        onConfirm={handleConfirmCleanup}
        onCancel={() => setConfirmCleanup(false)}
      />
    </div>
  );
};
