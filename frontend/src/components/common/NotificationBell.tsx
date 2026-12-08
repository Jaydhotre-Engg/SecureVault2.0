import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle, Bell, Check, CheckCheck, ExternalLink, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Notification, getNotifications, getUnreadCount, markNotificationRead, markAllNotificationsRead } from '../../api/notifications';

const getErrorMessage = (error: unknown, fallback: string) => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { detail?: unknown } } }).response;
    if (typeof response?.data?.detail === 'string') return response.data.detail;
  }
  return error instanceof Error ? error.message : fallback;
};

export const NotificationBell: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();

  const fetchNotificationData = async () => {
    try {
      const [notifs, unread] = await Promise.all([
        getNotifications(),
        getUnreadCount()
      ]);
      setNotifications(notifs);
      setUnreadCount(unread.unread_count);
      setLoadError(null);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Unable to load notifications.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchNotificationData();
    // Poll every 30 seconds for new notifications
    const interval = setInterval(fetchNotificationData, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        toggleButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen]);

  const handleMarkAsRead = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setActionError(null);
    try {
      await markNotificationRead(id);
      setNotifications(prev =>
        prev.map(n => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to mark this notification as read.'));
    }
  };

  const handleMarkAllRead = async () => {
    setActionError(null);
    try {
      await markAllNotificationsRead();
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to mark notifications as read.'));
    }
  };

  const handleNotificationClick = async (notif: Notification) => {
    if (!notif.is_read) {
      try {
        await markNotificationRead(notif.id);
        setNotifications(prev => prev.map(n => (n.id === notif.id ? { ...n, is_read: true } : n)));
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch (err) {
        setActionError(getErrorMessage(err, 'Unable to mark this notification as read.'));
        return;
      }
    }
    if (notif.notification_type === 'CASE_ACCESS_REQUEST') {
      setIsOpen(false);
      navigate('/cases');
    } else if (notif.related_evidence_id) {
      setIsOpen(false);
      navigate(`/evidence/${notif.related_evidence_id}`);
    } else if (notif.related_case_id) {
      setIsOpen(false);
      navigate(`/cases/${notif.related_case_id}`);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        ref={toggleButtonRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={isOpen}
        aria-controls="securevault-notification-panel"
        aria-haspopup="dialog"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-vault-border text-vault-muted transition-colors hover:bg-slate-100 hover:text-vault-ink dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          id="securevault-notification-panel"
          role="dialog"
          aria-labelledby="securevault-notification-title"
          className="absolute right-0 z-50 mt-2 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-white/70 bg-white/90 shadow-xl backdrop-blur-2xl animate-scale-in dark:border-slate-700 dark:bg-slate-900/95"
        >
          <div className="flex items-center justify-between gap-3 border-b border-vault-border/60 bg-slate-50/50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center gap-2">
              <span id="securevault-notification-title" className="text-xs font-bold uppercase tracking-wider text-vault-ink">Notifications</span>
              {unreadCount > 0 && (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-900/50 dark:text-blue-300">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 transition-colors hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {actionError && (
            <div role="alert" className="flex items-start gap-2 border-b border-rose-200 bg-rose-50/80 px-4 py-3 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          <div className="max-h-[min(28rem,65vh)] overflow-y-auto divide-y divide-vault-border/50 dark:divide-slate-800">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-vault-muted">
                <RefreshCw className="h-4 w-4 animate-spin" />
                Loading notifications
              </div>
            ) : loadError ? (
              <div className="space-y-3 px-5 py-10 text-center">
                <AlertCircle className="mx-auto h-7 w-7 text-rose-500" />
                <p role="alert" className="text-sm text-vault-muted">{loadError}</p>
                <button type="button" onClick={fetchNotificationData} className="btn-secondary">
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-12 text-center text-vault-muted">
                <Bell className="mx-auto mb-2 h-8 w-8 opacity-40" />
                <p className="text-xs font-medium">No notifications yet</p>
              </div>
            ) : (
              <ul>
                {notifications.map((notif) => (
                  <li key={notif.id} className={!notif.is_read ? 'bg-blue-50/30 dark:bg-blue-950/20' : ''}>
                    <button
                      type="button"
                      onClick={() => handleNotificationClick(notif)}
                      className="w-full px-4 pb-2 pt-4 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                    >
                      <span className="mb-1 flex items-start justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2">
                          {!notif.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                          <span className="truncate text-xs font-semibold leading-snug text-vault-ink">{notif.title}</span>
                        </span>
                        <time dateTime={notif.created_at} className="shrink-0 text-[10px] text-vault-muted">
                          {new Date(notif.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                        </time>
                      </span>
                      <span className="block pl-4 text-xs leading-relaxed text-vault-muted">{notif.message}</span>
                      <span className="ml-4 mt-2 inline-flex rounded-full border border-vault-border/70 bg-white/50 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-vault-muted">
                        {notif.notification_type}
                      </span>
                    </button>
                    <div className="flex items-center justify-between gap-2 px-4 pb-3 pl-8">
                      {notif.related_evidence_id ? (
                        <button
                          type="button"
                          onClick={() => void handleNotificationClick(notif)}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                        >
                          <span>View evidence #{notif.related_evidence_id}</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      ) : notif.related_case_id ? (
                        <button
                          type="button"
                          onClick={() => void handleNotificationClick(notif)}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                        >
                          <span>View case #{notif.related_case_id}</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      ) : <span />}
                      {!notif.is_read && (
                        <button
                          type="button"
                          onClick={(event) => handleMarkAsRead(notif.id, event)}
                          className="inline-flex items-center gap-1 rounded-lg border border-vault-border px-2 py-1 text-[10px] font-medium text-vault-muted transition hover:bg-white hover:text-vault-ink"
                        >
                          <Check className="h-3 w-3" />
                          Mark read
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
