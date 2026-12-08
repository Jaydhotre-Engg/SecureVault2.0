import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Shield,
  LayoutDashboard,
  FolderLock,
  UploadCloud,
  Users,
  ScrollText,
  LogOut,
  User as UserIcon,
  Network,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const navItems = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'INVESTIGATOR'] as const, hint: 'Forensic overview & metrics' },
  { label: 'Evidence Library', to: '/evidence', icon: FolderLock, roles: ['ADMIN', 'INVESTIGATOR'] as const, hint: 'Search and review evidence records' },
  { label: 'Cases', to: '/cases', icon: FolderLock, roles: ['ADMIN', 'INVESTIGATOR'] as const, hint: 'Case management' },
  { label: 'Chain of Custody', to: '/custody', icon: Network, roles: ['ADMIN', 'INVESTIGATOR'] as const, hint: 'Hash-linked custody timeline' },
  { label: 'Upload Evidence', to: '/upload', icon: UploadCloud, roles: ['ADMIN', 'INVESTIGATOR'] as const, hint: 'Secure evidence ingestion' },
];

const adminNavItems = [
  { label: 'User Management', to: '/users', icon: Users, roles: ['ADMIN'] as const, hint: 'ADMIN & INVESTIGATOR accounts' },
  { label: 'Audit Logs', to: '/audit-logs', icon: ScrollText, roles: ['ADMIN'] as const, hint: 'System activity trail' },
];

interface SidebarProps {
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed,
  isMobileOpen,
  onCloseMobile,
}) => {
  const { user, isAdmin, logout } = useAuth();

  return (
    <aside
      className={`sv-sidebar fixed inset-y-0 left-0 z-40 flex h-screen select-none flex-col transition-transform duration-300 md:translate-x-0 ${
        isMobileOpen ? 'translate-x-0' : '-translate-x-full'
      } ${isCollapsed ? 'md:w-20' : 'md:w-64'} w-72`}
      aria-label="Primary navigation"
    >
      {/* Brand Header */}
      <div className={`sv-sidebar-brand flex h-16 shrink-0 items-center gap-3 border-b px-4 ${
        isCollapsed ? 'md:justify-center md:px-2' : 'md:px-5'
      }`}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-600/10 text-blue-600 shadow-sm">
          <Shield className="h-5 w-5" />
        </div>
        <div className={`min-w-0 ${isCollapsed ? 'md:hidden' : ''}`}>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-base tracking-tight">SecureVault</span>
            <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">2.0</span>
          </div>
          <p className="text-[10px] font-medium leading-tight text-slate-500">Digital Evidence System</p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation List */}
      <div className="flex-1 space-y-2 overflow-y-auto px-2 py-5 md:px-3">
        <div className={isCollapsed ? 'md:px-0' : 'md:px-2'}>
          <p className={`mb-3 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 ${
            isCollapsed ? 'md:hidden' : ''
          }`}>
            Forensic Operations
          </p>
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/dashboard'}
                  title={item.hint}
                  aria-label={item.label}
                  onClick={onCloseMobile}
                  className={({ isActive }) => `sv-sidebar-link ${
                    isActive ? 'is-active' : ''
                  } ${isCollapsed ? 'md:justify-center md:px-2' : ''}`}
                >
                  {({ isActive }) => (
                    <div className={`flex w-full items-center justify-start gap-3 ${
                      isCollapsed ? 'md:justify-center' : ''
                    }`}>
                      <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                      <span className={`flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>{item.label}</span>
                    </div>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {isAdmin && (
          <div className={`mt-5 ${isCollapsed ? 'md:px-0' : 'md:px-2'}`}>
            <p className={`mb-3 flex items-center gap-1 px-3 text-[10px] font-bold uppercase tracking-wider text-violet-600 ${
              isCollapsed ? 'md:justify-center md:px-0' : ''
            }`}>
              <span className={isCollapsed ? 'md:hidden' : ''}>Administration</span>
            </p>
            <nav className="space-y-0.5">
              {adminNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={item.hint}
                    aria-label={item.label}
                    onClick={onCloseMobile}
                    className={({ isActive }) => `sv-sidebar-link ${
                      isActive ? 'is-active is-admin-active' : ''
                    } ${isCollapsed ? 'md:justify-center md:px-2' : ''}`}
                  >
                    {({ isActive }) => (
                      <div className={`flex w-full items-center justify-start gap-3 ${
                        isCollapsed ? 'md:justify-center' : ''
                      }`}>
                        <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-violet-600' : 'text-slate-400'}`} />
                        <span className={`flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>{item.label}</span>
                      </div>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      {/* User Footer Profile */}
      <div className="sv-sidebar-footer border-t p-2 md:p-3">
        <div className={`flex items-center gap-2 rounded-xl border p-2.5 ${
          isCollapsed ? 'md:flex-col md:gap-1' : 'md:justify-between'
        }`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-blue-500/20 bg-blue-600/10 text-blue-600">
              <UserIcon className="h-4 w-4" />
            </div>
            <div className={`min-w-0 flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>
              <p className="truncate text-xs font-semibold leading-tight">{user?.username}</p>
              <div className="flex items-center gap-1">
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    isAdmin
                      ? 'border border-violet-200 bg-violet-50 text-violet-700'
                      : 'border border-blue-200 bg-blue-50 text-blue-700'
                  }`}
                >
                  {user?.role}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 ${
              isCollapsed ? 'md:ml-0' : ''
            }`}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
