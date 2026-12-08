import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  FileText,
  Eye,
  CheckSquare,
  RefreshCw,
  UploadCloud,
  FolderLock,
  ArrowUpDown,
  SortAsc,
  SortDesc,
} from 'lucide-react';
import { evidenceApi } from '../api/evidence';
import { Evidence } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { HashDisplay } from '../components/common/HashDisplay';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const EvidenceLibraryPage: React.FC = () => {
  const [evidenceList, setEvidenceList] = useState<Evidence[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | 'none'>('desc');

  const fetchEvidence = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await evidenceApi.list();
      setEvidenceList(data);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to load evidence repository');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchEvidence();
  }, []);

  const handleVerify = async (id: number) => {
    setVerifyingId(id);
    try {
      const res = await evidenceApi.verify(id);
      setEvidenceList((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, verification_status: res.status } : item
        )
      );
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Verification request failed');
    } finally {
      setVerifyingId(null);
    }
  };

  const filteredEvidence = useMemo(() => {
    let result = evidenceList.filter((item) => {
      const matchesSearch =
        item.filename.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.file_hash.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.id.toString().includes(searchTerm);

      const matchesStatus =
        statusFilter === 'ALL' || item.verification_status === statusFilter;

      return matchesSearch && matchesStatus;
    });

    if (sortOrder === 'asc') {
      result = [...result].sort((a, b) => a.id - b.id);
    } else if (sortOrder === 'desc') {
      result = [...result].sort((a, b) => b.id - a.id);
    }

    return result;
  }, [evidenceList, searchTerm, statusFilter, sortOrder]);

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const formatDate = (isoString: string) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Actions */}
      <div className="vault-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-vault-border/50 dark:border-navy-700">
        <div>
          <h1 className="text-xl font-bold text-vault-ink">Evidence Repository</h1>
          <p className="text-[10px] text-vault-muted mt-1">
            Search, inspect, and verify cryptographically secured forensic artifacts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchEvidence}
            className="w-10 h-10 rounded-xl border border-vault-border text-vault-muted hover:bg-slate-50 hover:text-vault-ink transition-all dark:bg-navy-800 dark:text-slate-200 dark:border-navy-700 dark:hover:bg-navy-700"
            title="Refresh repository"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <Link
            to="/upload"
            className="btn-primary"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Upload Evidence</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-vault-red-subtle border border-vault-red/30 text-vault-red text-xs font-medium">
          {error}
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="vault-card p-5 flex flex-col md:flex-row items-center justify-between gap-3 border-vault-border/50 dark:border-navy-700">
        {/* Search */}
        <div className="relative w-full md:w-96 shrink-0">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-vault-muted">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by filename, hash, or ID..."
            className="w-full pl-9 pr-3 py-2.5 text-xs bg-white border border-vault-border rounded-xl focus:outline-none focus:ring-2 focus:ring-vault-blue focus:bg-white transition-all dark:bg-navy-800 dark:border-navy-700 dark:text-slate-100 dark:focus:ring-vault-blue"
          />
        </div>

        {/* Filter & Sort Controls */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
          <div className="flex items-center rounded-xl p-1 bg-slate-50 border border-vault-border text-xs dark:bg-navy-800 dark:border-navy-700">
            {['ALL', 'VALID', 'PENDING', 'TAMPERED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-lg font-semibold transition-all duration-200 ${
                  statusFilter === st
                    ? 'bg-white text-vault-ink shadow-card border-vault-border'
                    : 'text-vault-muted hover:text-vault-ink hover:bg-slate-100'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 px-3 py-2 rounded-xl border border-vault-border bg-white text-xs font-medium dark:bg-navy-800 dark:border-navy-700 dark:text-slate-200">
            <button
              onClick={() => {
                const next = sortOrder === 'desc' ? 'asc' : sortOrder === 'asc' ? 'none' : 'desc';
                setSortOrder(next);
              }}
              className="p-1.5 rounded-md text-vault-muted hover:text-vault-ink transition-colors"
              title="Toggle sorting order"
            >
              {sortOrder === 'desc' ? (
                <SortDesc className="w-3.5 h-3.5" />
              ) : sortOrder === 'asc' ? (
                <SortAsc className="w-3.5 h-3.5" />
              ) : (
                <ArrowUpDown className="w-3.5 h-3.5" />
              )}
            </button>
            <span className="text-vault-muted">
              ID: {sortOrder === 'none' ? '—' : sortOrder.toUpperCase()}
            </span>
          </div>
        </div>
      </div>

      {/* Main Evidence Table */}
      <div className="vault-card border-vault-border/50 dark:border-navy-700 overflow-hidden">
        {isLoading ? (
          <div className="py-24 flex justify-center">
            <LoadingSpinner size="lg" label="Loading repository records..." />
          </div>
        ) : filteredEvidence.length === 0 ? (
          <div className="py-20 text-center empty-state">
            <FolderLock className="w-10 h-10 mx-auto mb-3 text-vault-muted" />
            <h3 className="text-sm font-semibold text-vault-ink">No evidence records matched your criteria</h3>
            <p className="text-[11px] text-vault-muted">Try adjusting your search query or status filter.</p>
            {(searchTerm || statusFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('ALL');
                  setSortOrder('desc');
                }}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-vault-blue hover:text-vault-blue-dark underline-offset-4 hover:underline"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Clear all filters</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 text-vault-muted font-semibold border-b border-vault-border/50 dark:bg-navy-800/50 dark:border-navy-700">
                <tr>
                  <th className="px-5 py-3 w-12">ID</th>
                  <th className="px-5 py-3">Artifact Filename</th>
                  <th className="px-5 py-3 w-24">File Size</th>
                  <th className="px-5 py-3">SHA-256 Fingerprint</th>
                  <th className="px-5 py-3 w-32">Verification Status</th>
                  <th className="px-5 py-3 w-20">Uploaded By</th>
                  <th className="px-5 py-3 w-32">Ingested Date</th>
                  <th className="px-5 py-3 text-right w-32">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vault-border/50 dark:divide-navy-700/50">
                {filteredEvidence.map((item) => (
                  <tr key={item.id} className="table-row group">
                    <td className="px-5 py-4 font-mono font-bold text-vault-muted">
                      #{item.id}
                    </td>
                    <td className="px-5 py-4 font-medium text-vault-ink">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-vault-blue shrink-0" />
                        <span className="truncate max-w-[240px]" title={item.filename}>
                          {item.filename}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-vault-muted font-mono">
                      {formatBytes(item.file_size)}
                    </td>
                    <td className="px-5 py-4">
                      <HashDisplay hash={item.file_hash} truncateLength={10} className="bg-transparent border-0 p-0" />
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={item.verification_status} size="sm" />
                    </td>
                    <td className="px-5 py-4 text-vault-muted">
                      {item.uploaded_by ? `User #${item.uploaded_by}` : 'Legacy (System)'}
                    </td>
                    <td className="px-5 py-4 text-vault-muted whitespace-nowrap">
                      {formatDate(item.created_at)}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap space-x-2">
                      <button
                        onClick={() => handleVerify(item.id)}
                        disabled={verifyingId === item.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-vault-ink font-medium text-xs transition-colors disabled:opacity-50 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-navy-700"
                        title="Recalculate SHA-256 and Verify Integrity"
                      >
                        {verifyingId === item.id ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-vault-blue" />
                        ) : (
                          <CheckSquare className="w-3.5 h-3.5 text-vault-green" />
                        )}
                        <span>{verifyingId === item.id ? 'Checking...' : 'Verify'}</span>
                      </button>

                      <Link
                        to={`/evidence/${item.id}`}
                        className="btn-secondary"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </Link>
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
