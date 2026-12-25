import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { ADMIN_NAV_ITEMS, EMPLOYEE_NAV_ITEMS } from './Sidebar';
import { Menu, LogOut, ShieldCheck, User, ChevronRight } from 'lucide-react';

interface TopBarProps {
  activeTab: string;
  onOpenMobileMenu: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ activeTab, onOpenMobileMenu }) => {
  const { portalMode, firebaseUser, currentEmployee, logout } = useAuth();
  const { settings } = useApp();

  const isAdminView = portalMode === 'admin';
  const navList = isAdminView ? ADMIN_NAV_ITEMS : EMPLOYEE_NAV_ITEMS;
  const activeItem = navList.find((item) => item.id === activeTab) || navList[0];

  return (
    <header className="no-print h-16 bg-white border-b border-zinc-200 sticky top-0 z-20 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      {/* Left: Mobile drawer trigger + Logo (mobile) + Breadcrumb & Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          className="lg:hidden p-2 rounded-lg text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Mobile logo only (desktop shows logo in sidebar header) */}
        <img
          src={settings.logoUrl}
          alt="Company Logo"
          referrerPolicy="no-referrer"
          className="lg:hidden h-8 w-auto max-w-[110px] object-contain shrink-0"
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
        />

        <div className="hidden sm:flex items-center gap-2 min-w-0 text-sm">
          <span className="text-zinc-500 whitespace-nowrap">
            {isAdminView ? 'Administration' : 'Employee Portal'}
          </span>
          <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
          <span className="font-semibold text-[#292929] truncate">
            {activeItem.label}
          </span>
          <span className="hidden xl:inline text-zinc-300" aria-hidden="true">
            ·
          </span>
          <span className="hidden xl:inline text-xs text-zinc-500 truncate">
            {activeItem.breadcrumb}
          </span>
        </div>
      </div>

      {/* Right: Account Identity & Sign Out */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden sm:block text-right leading-tight">
          <div className="text-xs font-semibold text-[#292929] flex items-center justify-end gap-1.5 whitespace-nowrap">
            {isAdminView ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-[#641A16]" />
                <span>{firebaseUser?.displayName || firebaseUser?.email || 'Administrator'}</span>
              </>
            ) : (
              <>
                <User className="w-3.5 h-3.5 text-[#641A16]" />
                <span>{currentEmployee?.name}</span>
              </>
            )}
          </div>
          <div className="text-[11px] text-zinc-500 whitespace-nowrap">
            {isAdminView
              ? firebaseUser?.email
              : `${currentEmployee?.id} · ${currentEmployee?.department}`}
          </div>
        </div>

        <button
          type="button"
          onClick={() => logout()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#292929] bg-[#F3F3F3] hover:bg-zinc-200 border border-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 text-[#641A16]" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
};
