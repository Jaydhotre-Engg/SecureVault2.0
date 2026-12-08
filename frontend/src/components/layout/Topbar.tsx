import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import {
  PlusCircle,
  Moon,
  Sun,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { NotificationBell } from '../common/NotificationBell';

interface TopbarProps {
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenMobileSidebar: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  isSidebarCollapsed,
  onToggleSidebar,
  onOpenMobileSidebar,
}) => {
  const location = useLocation();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const getPageInfo = () => {
    const path = location.pathname;
    if (path === '/dashboard') return { title: 'Forensic Overview', category: 'Analytics' };
    if (path === '/evidence') return { title: 'Evidence Repository', category: 'Evidence' };
    if (path.startsWith('/evidence/')) return { title: 'Evidence Verification', category: 'Evidence Record' };
    if (path === '/upload') return { title: 'Secure Evidence Ingestion', category: 'Ingestion' };
    if (path === '/cases') return { title: 'Case Management', category: 'Cases' };
    if (path.startsWith('/cases/')) return { title: 'Case Details', category: 'Cases' };
    if (path === '/users') return { title: 'User Access & Directory', category: 'Administration' };
    if (path === '/audit-logs') return { title: 'Forensic Audit Trail', category: 'Administration' };
    if (path === '/custody' || path.startsWith('/custody/')) return { title: 'Chain of Custody', category: 'Custody' };
    return { title: 'SecureVault 2.0', category: 'System' };
  };

  const { title, category } = getPageInfo();

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-vault-border/80 bg-white/90 px-3 shadow-sm backdrop-blur-xl sm:px-5 lg:px-8 dark:border-navy-800 dark:bg-navy-950/90">
      <div className="relative z-10 flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-vault-border text-vault-muted transition hover:bg-slate-50 hover:text-vault-ink md:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!isSidebarCollapsed}
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-vault-border text-vault-muted transition hover:bg-slate-50 hover:text-vault-ink md:inline-flex"
        >
          {isSidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10px] font-medium text-vault-muted sm:text-xs">
            <span className="truncate">{category}</span>
            <span aria-hidden="true">/</span>
            <span className="truncate font-semibold text-vault-ink">{title}</span>
          </div>
          <h1 className="hidden text-base font-bold tracking-tight text-vault-ink sm:block">{title}</h1>
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-2 sm:gap-3">
        {/* Notification Bell */}
        <NotificationBell />

        {/* Theme toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-vault-border text-vault-muted transition-all hover:bg-slate-50 hover:text-vault-ink dark:border-navy-700 dark:text-slate-400 dark:hover:bg-navy-800 dark:hover:text-slate-200"
        >
          {theme === 'light' ? <Moon className="w-4.5 h-4.5" /> : <Sun className="w-4.5 h-4.5" />}
        </button>

        {/* Upload Action CTA */}
        {location.pathname !== '/upload' && (
          <Link
            to="/upload"
            className="inline-flex items-center gap-2 rounded-xl bg-vault-blue px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-vault-blue-dark hover:shadow-glow-blue active:scale-95 sm:px-4"
          >
            <PlusCircle className="w-4 h-4" />
            <span className="hidden sm:inline">Upload Evidence</span>
          </Link>
        )}

        {/* User Pill */}
        <div className="flex items-center gap-2.5 pl-4 border-l border-vault-border/50">
          <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-bold uppercase shadow-sm">
            {user?.username?.[0] || 'U'}
          </div>
          <div className="hidden lg:block text-left">
            <p className="text-xs font-semibold text-vault-ink leading-tight">{user?.username}</p>
            <p className="text-[9px] text-vault-muted font-medium">{user?.role}</p>
          </div>
        </div>
      </div>
    </header>
  );
};
