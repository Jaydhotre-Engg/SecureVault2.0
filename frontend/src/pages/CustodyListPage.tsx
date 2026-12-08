import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Clock3,
  Network,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { evidenceApi } from '../api/evidence';
import { Evidence } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const CustodyListPage: React.FC = () => {
  const navigate = useNavigate();
  const [evidenceList, setEvidenceList] = useState<Evidence[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvidence = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setEvidenceList(await evidenceApi.list());
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Unable to load evidence records.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadEvidence();
  }, []);

  const normalizedSearch = search.trim().toLowerCase();
  const filtered = evidenceList.filter(
    (e) =>
      (e.filename.toLowerCase().includes(normalizedSearch) ||
        e.file_hash.toLowerCase().includes(normalizedSearch) ||
        e.id.toString().includes(normalizedSearch)) &&
      (statusFilter === 'ALL' || e.verification_status === statusFilter)
  );

  const validCount = evidenceList.filter((item) => item.verification_status === 'VALID').length;
  const pendingCount = evidenceList.filter((item) => item.verification_status === 'PENDING').length;
  const alertCount = evidenceList.filter((item) => item.verification_status === 'TAMPERED').length;

  return (
    <div className="space-y-6">
      <div className="vault-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-700">
              <Network className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-vault-ink">Chain of Custody</h1>
          </div>
          <p className="mt-2 text-sm text-vault-muted">
            Review evidence records and open their custody timelines.
          </p>
        </div>
        <button type="button" onClick={loadEvidence} disabled={isLoading} className="btn-secondary self-start sm:self-auto">
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vault-card flex items-center justify-between p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-vault-muted">Evidence records</p>
            <p className="mt-1 text-2xl font-bold text-vault-ink">{evidenceList.length}</p>
          </div>
          <Network className="h-5 w-5 text-vault-blue" />
        </div>
        <div className="vault-card flex items-center justify-between p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-vault-muted">Integrity valid</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{validCount}</p>
          </div>
          <ShieldCheck className="h-5 w-5 text-emerald-600" />
        </div>
        <div className="vault-card flex items-center justify-between p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-vault-muted">Pending verification</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">{pendingCount}</p>
          </div>
          <Clock3 className="h-5 w-5 text-amber-600" />
        </div>
        <div className="vault-card flex items-center justify-between p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-vault-muted">Integrity alerts</p>
            <p className="mt-1 text-2xl font-bold text-rose-700">{alertCount}</p>
          </div>
          <ShieldAlert className="h-5 w-5 text-rose-600" />
        </div>
      </div>

      <div className="vault-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-vault-border/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vault-muted" />
            <input
              type="text"
              aria-label="Search custody records"
              placeholder="Search filename, hash, or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-vault-border bg-white py-2.5 pl-9 pr-3 text-sm text-vault-ink"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-vault-muted">
            Verification
            <select
              aria-label="Filter by verification status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-xl border border-vault-border bg-white px-3 py-2 text-xs text-vault-ink"
            >
              <option value="ALL">All statuses</option>
              <option value="VALID">Valid</option>
              <option value="PENDING">Pending</option>
              <option value="TAMPERED">Tampered</option>
            </select>
          </label>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20">
            <LoadingSpinner size="lg" label="Loading custody records..." />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-vault-muted">
            No evidence records match the selected search and status.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-vault-border/60 bg-slate-50/40 text-vault-muted">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Evidence</th>
                  <th className="px-5 py-3.5 font-semibold">Case ID</th>
                  <th className="px-5 py-3.5 font-semibold">Integrity</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vault-border/50">
                {filtered.map((item) => (
                  <tr key={item.id} className="table-row">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-vault-ink">#{item.id} · {item.filename}</p>
                      <p className="mt-1 max-w-sm truncate font-mono text-[11px] text-vault-muted" title={item.file_hash}>
                        {item.file_hash}
                      </p>
                    </td>
                    <td className="px-5 py-4 font-mono text-vault-muted">{item.case_id || '—'}</td>
                    <td className="px-5 py-4">
                      <StatusBadge status={item.verification_status} size="sm" />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/custody/evidence/${item.id}`)}
                        className="btn-secondary"
                      >
                        View chain
                      </button>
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
