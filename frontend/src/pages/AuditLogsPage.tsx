import React, { useState, useEffect, useMemo } from 'react';
import {
  ScrollText,
  Search,
  RefreshCw,
  AlertCircle,
  User,
} from 'lucide-react';
import { auditApi } from '../api/audit';
import { AuditLog } from '../types';
import { ActionBadge } from '../components/common/ActionBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');

  const fetchLogs = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await auditApi.getLogs(150);
      setLogs(data);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to retrieve audit log repository');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const uniqueActions = useMemo(() => {
    const set = new Set(logs.map((l) => l.action));
    return Array.from(set);
  }, [logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchesSearch =
        (log.username || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (log.detail || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (log.ip_address || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (log.resource_type || '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchesAction = actionFilter === 'ALL' || log.action === actionFilter;

      return matchesSearch && matchesAction;
    });
  }, [logs, searchTerm, actionFilter]);

  const formatDate = (isoString?: string) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="vault-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-700">
              <ScrollText className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-vault-ink sm:text-xl">Forensic Audit Trail</h1>
            <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase text-violet-700">
              Admin Only
            </span>
          </div>
          <p className="mt-2 text-sm text-vault-muted">
            Review recorded authentication, evidence, and administrative activity.
          </p>
        </div>

        <button
          onClick={fetchLogs}
          className="btn-secondary self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Logs</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-sm font-medium text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="vault-card flex flex-col items-stretch justify-between gap-3 p-4 md:flex-row md:items-center">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by user, IP, or details..."
            className="w-full rounded-xl border border-vault-border bg-white py-2.5 pl-9 pr-3 text-sm text-vault-ink"
          />
        </div>

        {/* Action Select */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <span className="whitespace-nowrap text-xs font-medium text-vault-muted">Event Type:</span>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-vault-border bg-white px-3 py-2.5 text-xs font-semibold text-vault-ink md:flex-none"
          >
            <option value="ALL">ALL EVENTS ({logs.length})</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>
                {act} ({logs.filter((l) => l.action === act).length})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="vault-card overflow-hidden">
        {isLoading ? (
          <div className="py-20 flex justify-center">
            <LoadingSpinner size="lg" label="Retrieving security audit logs..." />
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="space-y-2 py-16 text-center text-xs text-vault-muted">
            <ScrollText className="w-10 h-10 mx-auto text-slate-300" />
            <p className="text-sm font-semibold text-vault-ink">No audit logs matched your query</p>
            <p className="text-vault-muted">Recorded security events appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="border-b border-vault-border/60 bg-slate-50/40 font-semibold text-vault-muted">
                <tr>
                  <th className="px-5 py-3.5 w-16">ID</th>
                  <th className="px-5 py-3.5">Timestamp</th>
                  <th className="px-5 py-3.5">Actor</th>
                  <th className="px-5 py-3.5">Security Action</th>
                  <th className="px-5 py-3.5">Resource Target</th>
                  <th className="px-5 py-3.5">Client IP</th>
                  <th className="px-5 py-3.5">Sanitized Event Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vault-border/50 font-mono">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="table-row font-sans">
                    <td className="px-5 py-3.5 font-mono text-slate-400 font-semibold text-xs">
                      #{log.id}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap text-xs">
                      {formatDate(log.timestamp)}
                    </td>
                    <td className="px-5 py-3.5">
                      {log.username ? (
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>{log.username}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Anonymous</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <ActionBadge action={log.action} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {log.resource_type ? (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono">
                          {log.resource_type} {log.resource_id ? `#${log.resource_id}` : ''}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 font-mono text-xs">
                      {log.ip_address || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700 text-xs font-sans max-w-md break-words">
                      {log.detail || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
