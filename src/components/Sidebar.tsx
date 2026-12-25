import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  Clock,
  Table2,
  BarChart3,
  FileText,
  CheckCircle2,
  UserCheck,
  ShieldCheck,
  History,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ArrowLeftRight,
  User,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  breadcrumb: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', breadcrumb: 'Overview', icon: LayoutDashboard },
  { id: 'employees', label: 'Employees', breadcrumb: 'Workforce Directory', icon: Users },
  { id: 'attendance', label: 'Attendance', breadcrumb: 'Daily Attendance Entry', icon: CalendarCheck },
  { id: 'ot_management', label: 'OT Management', breadcrumb: 'Overtime Allocation', icon: Clock },
  { id: 'daily_records', label: 'Daily Records', breadcrumb: 'Attendance & OT Ledger', icon: Table2 },
  { id: 'monthly_summary', label: 'Monthly Summary', breadcrumb: 'Monthly Analytics', icon: BarChart3 },
  { id: 'reports', label: 'Reports', breadcrumb: 'PDF, Excel & Print', icon: FileText },
  { id: 'approvals', label: 'Approvals', breadcrumb: 'Month Close & Publish', icon: CheckCircle2 },
  { id: 'employee_portal', label: 'Employee Portal', breadcrumb: 'Self-Service View', icon: UserCheck },
  { id: 'user_management', label: 'User Management', breadcrumb: 'Roles & Access', icon: ShieldCheck },
  { id: 'audit_logs', label: 'Audit Logs', breadcrumb: 'Activity History', icon: History },
  { id: 'settings', label: 'Settings', breadcrumb: 'System & Branding', icon: Settings },
];

export const EMPLOYEE_NAV_ITEMS: NavItem[] = [
  { id: 'emp_dashboard', label: 'Dashboard', breadcrumb: 'My Summary', icon: LayoutDashboard },
  { id: 'emp_attendance', label: 'Attendance', breadcrumb: 'My Attendance History', icon: CalendarCheck },
  { id: 'emp_ot', label: 'Overtime', breadcrumb: 'My Overtime Log', icon: Clock },
  { id: 'emp_reports', label: 'Published Reports', breadcrumb: 'A4 PDF Statements', icon: FileText },
  { id: 'emp_profile', label: 'Profile', breadcrumb: 'Employee Details', icon: User },
];

interface SidebarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { isAdmin, hasEmployeeProfile, portalMode, switchPortalMode } = useAuth();
  const { settings } = useApp();

  const isAdminView = portalMode === 'admin';
  const items = isAdminView ? ADMIN_NAV_ITEMS : EMPLOYEE_NAV_ITEMS;

  const handleNavClick = (id: string) => {
    if (id === 'employee_portal' && hasEmployeeProfile) {
      switchPortalMode('employee');
      onSelectTab('emp_dashboard');
    } else {
      onSelectTab(id);
    }
    onCloseMobile();
  };

  const renderSidebarInner = (isMobileDrawer: boolean) => {
    const isCompact = collapsed && !isMobileDrawer;

    return (
      <div className="flex flex-col h-full bg-white border-r border-zinc-200 select-none">
        {/* Brand Header: Logo ONLY (undistorted, no company name text) */}
        <div
          className={`h-16 border-b border-zinc-200 flex items-center shrink-0 ${
            isCompact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center justify-center overflow-hidden">
            <img
              src={settings.logoUrl}
              alt="Company Logo"
              referrerPolicy="no-referrer"
              className={`${
                isCompact ? 'h-8 max-w-[44px]' : 'h-10 max-w-[156px]'
              } w-auto object-contain`}
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 transition-colors"
            >
              {isCompact ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={isCompact ? item.label : undefined}
                className={`w-full flex items-center gap-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isCompact ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-[#641A16] text-white'
                    : 'text-[#292929]/80 hover:text-[#292929] hover:bg-[#F3F3F3]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-zinc-500'
                  }`}
                />
                {!isCompact && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom Switcher when Admin is viewing Employee Portal */}
        {!isAdminView && isAdmin && (
          <div className="p-3 border-t border-zinc-200">
            <button
              type="button"
              onClick={() => {
                switchPortalMode('admin');
                onSelectTab('dashboard');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-2 rounded-lg text-xs font-semibold text-[#641A16] bg-[#641A16]/10 hover:bg-[#641A16]/15 transition-colors whitespace-nowrap ${
                isCompact ? 'justify-center p-2.5' : 'px-3 py-2.5'
              }`}
              title="Back to Admin Panel"
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              {!isCompact && <span>Back to Admin Panel</span>}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div
          className={`fixed top-0 left-0 bottom-0 z-30 transition-[width] duration-200 ${
            collapsed ? 'w-[72px]' : 'w-64'
          }`}
        >
          {renderSidebarInner(false)}
        </div>
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[85vw] h-full z-10">
            {renderSidebarInner(true)}
          </div>
        </div>
      )}
    </>
  );
};
