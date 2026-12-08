import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderLock,
  ShieldCheck,
  Clock,
  ShieldAlert,
  UploadCloud,
  FileText,
  Lock,
  FileCheck2,
  Eye,
  CheckSquare,
  ArrowRight,
  Shield,
  RefreshCw,
  Activity,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { evidenceApi } from '../api/evidence';
import { Evidence } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { HashDisplay } from '../components/common/HashDisplay';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [evidenceList, setEvidenceList] = useState<Evidence[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);

  const fetchDashboardData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await evidenceApi.list();
      setEvidenceList(data);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to load evidence data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleQuickVerify = async (id: number) => {
    setVerifyingId(id);
    try {
      const result = await evidenceApi.verify(id);
      setEvidenceList((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, verification_status: result.status } : item
        )
      );
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Verification failed');
    } finally {
      setVerifyingId(null);
    }
  };

  const totalEvidence = evidenceList.length;
  const myEvidence = evidenceList.filter((e) => e.uploaded_by === user?.id).length;
  const validCount = evidenceList.filter((e) => e.verification_status === 'VALID').length;
  const pendingCount = evidenceList.filter((e) => e.verification_status === 'PENDING').length;
  const tamperedCount = evidenceList.filter((e) => e.verification_status === 'TAMPERED').length;

  const recentEvidence = [...evidenceList].reverse().slice(0, 5);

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

  if (isLoading) {
    return (
      <div className="py-24 flex justify-center">
        <LoadingSpinner size="lg" label="Loading forensic metrics and evidence records..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-blue-400/20 bg-gradient-to-br from-[#1e3a8a] via-vault-blue to-[#4338ca] p-6 text-white shadow-elevated md:p-8">
        <div className="pointer-events-none absolute -right-8 -top-16 h-56 w-56 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-1 top-[-3.5rem] h-44 w-44 rounded-full border border-white/10" />
        <div className="absolute right-8 top-1/2 hidden -translate-y-1/2 opacity-10 md:block">
          <Shield className="h-36 w-36 text-white" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-100/80">SecureVault overview</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
                Welcome back, {user?.username}
              </h1>
              <span
                className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  user?.role === 'ADMIN'
                    ? 'bg-purple-400/20 text-purple-200 border border-purple-400/30'
                    : 'bg-vault-blue/20 text-blue-200 border border-vault-blue/30'
                }`}
              >
                {user?.role}
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-blue-100/90">
              Your workspace for preserving digital evidence, reviewing integrity, and following chain of custody.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchDashboardData}
              className="rounded-xl border border-white/20 bg-white/10 p-3 text-white backdrop-blur-sm transition-all hover:bg-white/20"
              title="Refresh Metrics"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 font-semibold text-vault-blue-dark shadow-sm transition-all hover:shadow-lg active:scale-95"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Upload New Evidence</span>
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-vault-red-subtle border border-vault-red/30 text-vault-red text-xs font-medium">
          {error}
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Total Accessible Evidence */}
        <div className="vault-card group flex items-center justify-between p-5 md:p-6">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-vault-muted">
              Accessible Evidence
            </p>
            <p className="text-3xl font-extrabold tracking-tight text-vault-ink">{totalEvidence}</p>
            <p className="text-[10px] text-vault-muted">
              {user?.role === 'ADMIN' ? 'All repository files' : `${myEvidence} uploaded by you`}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-vault-blue-subtle border border-vault-blue/30 flex items-center justify-center text-vault-blue group-hover:bg-vault-blue group-hover:text-white transition-colors">
            <FolderLock className="w-5.5 h-5.5" />
          </div>
        </div>

        {/* Validated Evidence */}
        <div className="vault-card group flex items-center justify-between p-5 md:p-6">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-vault-muted">
              Verified Valid
            </p>
            <p className="text-3xl font-extrabold tracking-tight text-vault-green">{validCount}</p>
            <p className="text-[10px] text-vault-muted">SHA-256 match confirmed</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-vault-green-subtle border border-vault-green/30 flex items-center justify-center text-vault-green group-hover:bg-vault-green group-hover:text-white transition-colors">
            <ShieldCheck className="w-5.5 h-5.5" />
          </div>
        </div>

        {/* Pending Verification */}
        <div className="vault-card group flex items-center justify-between p-5 md:p-6">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-vault-muted">
              Pending Verification
            </p>
            <p className="text-3xl font-extrabold tracking-tight text-vault-amber">{pendingCount}</p>
            <p className="text-[10px] text-vault-muted">Requires integrity run</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-vault-amber-subtle border border-vault-amber/30 flex items-center justify-center text-vault-amber group-hover:bg-vault-amber group-hover:text-white transition-colors">
            <Clock className="w-5.5 h-5.5" />
          </div>
        </div>

        {/* Tampered Alerts */}
        <div className="vault-card group flex items-center justify-between p-5 md:p-6">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-vault-muted">
              Integrity Violations
            </p>
            <p className="text-3xl font-extrabold tracking-tight text-vault-red">{tamperedCount}</p>
            <p className="text-[10px] text-vault-muted">Hash mismatch detected</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-vault-red-subtle border border-vault-red/30 flex items-center justify-center text-vault-red group-hover:bg-vault-red group-hover:text-white transition-colors">
            <ShieldAlert className="w-5.5 h-5.5" />
          </div>
        </div>
      </div>

      {/* Cryptographic Controls Banner */}
      <div className="vault-card p-6 border-vault-border/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 dark:border-navy-700">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <Shield className="w-4.5 h-4.5 text-vault-blue" />
            <h2 className="text-sm font-bold text-vault-ink tracking-wide uppercase">
              Active Cryptographic Integrity Pipeline
            </h2>
          </div>
          <p className="text-[11px] text-vault-muted leading-relaxed">
            All stored evidence artifacts are encrypted at rest using authenticated Fernet symmetric ciphers. Verification recalculates the SHA-256 checksum dynamically from decrypted memory buffers to ensure byte-level chain-of-custody integrity.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-vault-border flex items-center gap-2 text-xs dark:bg-navy-800/50 dark:border-navy-700">
            <Lock className="w-4 h-4 text-vault-emerald" />
            <div>
              <p className="text-[9px] text-vault-muted">Cipher Layer</p>
              <p className="font-semibold text-vault-ink">Fernet AES-128</p>
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-vault-border flex items-center gap-2 text-xs dark:bg-navy-800/50 dark:border-navy-700">
            <FileCheck2 className="w-4 h-4 text-vault-blue" />
            <div>
              <p className="text-[9px] text-vault-muted">Hash Algorithm</p>
              <p className="font-semibold text-vault-ink">SHA-256 Digest</p>
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-vault-border flex items-center gap-2 text-xs dark:bg-navy-800/50 dark:border-navy-700">
            <Activity className="w-4 h-4 text-vault-purple" />
            <div>
              <p className="text-[9px] text-vault-muted">Integrity Chain</p>
              <p className="font-semibold text-vault-ink">Hash-linked Custody</p>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Evidence Table */}
      <div className="vault-card border-vault-border/50 dark:border-navy-700 overflow-hidden">
        <div className="p-5 border-b border-vault-border/50 dark:border-navy-700 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-vault-ink">Recent Forensic Evidence</h2>
            <p className="text-[10px] text-vault-muted">Latest ingested evidence records in the vault</p>
          </div>
          <Link
            to="/evidence"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-vault-blue hover:text-vault-blue-dark hover:underline transition-colors"
          >
            <span>View all in repository</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentEvidence.length === 0 ? (
          <div className="py-14 text-center empty-state">
            <FileText className="w-10 h-10 mx-auto mb-3 text-vault-muted" />
            <h3 className="text-sm font-semibold text-vault-ink">No evidence records yet</h3>
            <p className="text-[11px] text-vault-muted">Ingest your first forensic artifact to begin building the chain of custody.</p>
            <Link
              to="/upload"
              className="btn-primary mt-4"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Upload Evidence</span>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 text-vault-muted font-semibold border-b border-vault-border/50 dark:bg-navy-800/50 dark:border-navy-700">
                <tr>
                  <th className="px-5 py-3">ID</th>
                  <th className="px-5 py-3">Filename</th>
                  <th className="px-5 py-3">Size</th>
                  <th className="px-5 py-3">SHA-256 Digest</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vault-border/50 dark:divide-navy-700/50">
                {recentEvidence.map((item) => (
                  <tr key={item.id} className="table-row">
                    <td className="px-5 py-3.5 font-mono text-vault-muted font-semibold">
                      #{item.id}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-vault-ink flex items-center gap-2">
                      <FileText className="w-4 h-4 text-vault-blue shrink-0" />
                      <span className="truncate max-w-[190px]" title={item.filename}>
                        {item.filename}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-vault-muted font-mono">
                      {formatBytes(item.file_size)}
                    </td>
                    <td className="px-5 py-3.5">
                      <HashDisplay hash={item.file_hash} truncateLength={8} className="bg-transparent border-0 p-0" />
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={item.verification_status} size="sm" />
                    </td>
                    <td className="px-5 py-3.5 text-vault-muted whitespace-nowrap">
                      {formatDate(item.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                      <button
                        onClick={() => handleQuickVerify(item.id)}
                        disabled={verifyingId === item.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-vault-ink font-medium text-xs transition-colors disabled:opacity-50 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-navy-700"
                        title="Verify Integrity Now"
                      >
                        {verifyingId === item.id ? (
                          <RefreshCw className="w-3 h-3 animate-spin text-vault-blue" />
                        ) : (
                          <CheckSquare className="w-3 h-3 text-vault-green" />
                        )}
                        <span>{verifyingId === item.id ? 'Checking...' : 'Verify'}</span>
                      </button>
                      <Link
                        to={`/evidence/${item.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-vault-blue-subtle hover:bg-vault-blue/80 text-vault-blue-dark font-medium text-xs transition-colors dark:bg-vault-blue/10 dark:text-vault-blue dark:hover:bg-vault-blue/20"
                        title="Inspect Full Details"
                      >
                        <Eye className="w-3 h-3" />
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
