import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginModal } from './components/LoginModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';

import { AdminDashboard } from './components/Admin/AdminDashboard';
import { EmployeeMaster } from './components/Admin/EmployeeMaster';
import { AttendanceOTManager } from './components/Admin/AttendanceOTManager';
import { OTManagementView } from './components/Admin/OTManagementView';
import { DailyRecordsView } from './components/Admin/DailyRecordsView';
import { MonthlyReports } from './components/Admin/MonthlyReports';
import { PdfReportsCenter } from './components/Admin/PdfReportsCenter';
import { ApprovalsView } from './components/Admin/ApprovalsView';
import { EmployeePortalAccessView } from './components/Admin/EmployeePortalAccessView';
import { UserManagementView } from './components/Admin/UserManagementView';
import { AuditLogsView } from './components/Admin/AuditLogsView';
import { SettingsView } from './components/Admin/SettingsView';

import { EmployeeDashboard } from './components/Employee/EmployeeDashboard';
import { EmployeeAttendance } from './components/Employee/EmployeeAttendance';
import { EmployeeOT } from './components/Employee/EmployeeOT';
import { EmployeeReports } from './components/Employee/EmployeeReports';
import { EmployeeProfile } from './components/Employee/EmployeeProfile';

const ADMIN_TABS = new Set([
  'dashboard',
  'employees',
  'attendance',
  'ot_management',
  'daily_records',
  'monthly_summary',
  'reports',
  'approvals',
  'employee_portal',
  'user_management',
  'audit_logs',
  'settings',
]);

const EMPLOYEE_TABS = new Set([
  'emp_dashboard',
  'emp_attendance',
  'emp_ot',
  'emp_reports',
  'emp_profile',
]);

const MainContent: React.FC = () => {
  const { authReady, isAdmin, currentEmployee, portalMode } = useAuth();
  const { settings } = useApp();

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    if (portalMode === 'admin' && !ADMIN_TABS.has(activeTab)) {
      setActiveTab('dashboard');
    } else if (portalMode === 'employee' && !EMPLOYEE_TABS.has(activeTab)) {
      setActiveTab('emp_dashboard');
    }
  }, [portalMode, activeTab]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3F3F3] flex flex-col items-center justify-center p-6">
        <div className="w-10 h-10 border-4 border-zinc-200 border-t-[#641A16] rounded-full animate-spin" />
        <p className="mt-4 text-sm font-medium text-zinc-600">Verifying session...</p>
      </div>
    );
  }

  if (!portalMode || (!isAdmin && !currentEmployee)) {
    return <LoginModal />;
  }

  const renderContent = () => {
    if (portalMode === 'admin' && isAdmin) {
      switch (activeTab) {
        case 'dashboard':
          return <AdminDashboard setActiveTab={setActiveTab} />;
        case 'employees':
          return <EmployeeMaster />;
        case 'attendance':
          return <AttendanceOTManager />;
        case 'ot_management':
          return <OTManagementView />;
        case 'daily_records':
          return <DailyRecordsView />;
        case 'monthly_summary':
          return <MonthlyReports />;
        case 'reports':
          return <PdfReportsCenter />;
        case 'approvals':
          return <ApprovalsView />;
        case 'employee_portal':
          return <EmployeePortalAccessView setActiveTab={setActiveTab} />;
        case 'user_management':
          return <UserManagementView setActiveTab={setActiveTab} />;
        case 'audit_logs':
          return <AuditLogsView />;
        case 'settings':
          return <SettingsView />;
        default:
          return <AdminDashboard setActiveTab={setActiveTab} />;
      }
    }

    if (portalMode === 'employee' && currentEmployee) {
      switch (activeTab) {
        case 'emp_dashboard':
          return <EmployeeDashboard setActiveTab={setActiveTab} />;
        case 'emp_attendance':
          return <EmployeeAttendance />;
        case 'emp_ot':
          return <EmployeeOT />;
        case 'emp_reports':
          return <EmployeeReports />;
        case 'emp_profile':
          return <EmployeeProfile />;
        default:
          return <EmployeeDashboard setActiveTab={setActiveTab} />;
      }
    }

    return <LoginModal />;
  };

  return (
    <div className="min-h-screen bg-[#F3F3F3] flex font-sans text-[#292929]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar activeTab={activeTab} onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {renderContent()}
        </main>

        <footer className="no-print border-t border-zinc-200 bg-white py-3.5 px-4 sm:px-6 lg:px-8 text-xs text-zinc-500">
          <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row justify-between items-center gap-2">
            <span>
              © {new Date().getFullYear()} {settings.legalName}
            </span>
            <span>
              {settings.address} · {settings.phone} · {settings.website}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppProvider>
          <MainContent />
        </AppProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
