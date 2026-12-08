import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  FolderOpen,
  FileLock,
  Hash,
  Send,
  ShieldAlert,
  FileText,
} from 'lucide-react';
import { casesApi } from '../api/cases';
import { getAuthErrorMessage } from '../api/auth';
import { Case, CaseAccessStatus, Evidence } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { StatusBadge } from '../components/common/StatusBadge';
import { useAuth } from '../context/AuthContext';

export const CaseDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const caseId = Number(id);
  const [caseRecord, setCaseRecord] = useState<Case | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [accessStatus, setAccessStatus] = useState<CaseAccessStatus | null>(null);
  const [requestReason, setRequestReason] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRequesting, setIsRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!Number.isInteger(caseId) || caseId < 1) {
      setError('Case not found.');
      setIsLoading(false);
      return;
    }

    const loadCase = async () => {
      try {
        const [caseData, accessData] = await Promise.all([
          casesApi.getById(caseId),
          casesApi.getAccessStatus(caseId),
        ]);
        setCaseRecord(caseData);
        setAccessStatus(accessData);
        setEvidence(accessData.has_access ? await casesApi.getEvidence(caseId) : []);
      } catch (err: unknown) {
        setError(getAuthErrorMessage(err, 'Unable to load case.'));
      } finally {
        setIsLoading(false);
      }
    };

    loadCase();
  }, [caseId]);

  const handleAccessRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsRequesting(true);
    try {
      const request = await casesApi.requestAccess(caseId, requestReason.trim());
      setAccessStatus({ has_access: false, request });
      setRequestReason('');
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err, 'Unable to submit the case access request.'));
    } finally {
      setIsRequesting(false);
    }
  };

  const refreshAccessStatus = async () => {
    setError(null);
    try {
      const status = await casesApi.getAccessStatus(caseId);
      setAccessStatus(status);
      setEvidence(status.has_access ? await casesApi.getEvidence(caseId) : []);
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err, 'Unable to refresh case access.'));
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 flex justify-center">
        <LoadingSpinner size="lg" label="Loading case details..." />
      </div>
    );
  }

  if (error || !caseRecord) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => navigate('/cases')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-vault-blue hover:text-vault-blue-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Case Management</span>
        </button>

        <div className="vault-card p-8 text-center border-vault-border/50 dark:border-navy-700">
          <div className="w-14 h-14 rounded-full bg-vault-red-subtle text-vault-red flex items-center justify-center mx-auto shadow-sm">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-vault-ink">Case Inspection Failed</h2>
          <p className="text-[11px] text-vault-muted max-w-md mx-auto">{error || 'Case not found.'}</p>
          <button
            type="button"
            onClick={() => navigate('/cases')}
            className="btn-primary mt-4"
          >
            Return to Case Management
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <Link to="/cases" className="inline-flex items-center gap-2 text-xs font-semibold text-vault-blue hover:text-vault-blue-dark">
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Case Management</span>
      </Link>

      {/* Case Header */}
      <div className="vault-card p-6 border-vault-border/50 dark:border-navy-700">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-vault-blue-subtle border border-vault-blue/30 flex items-center justify-center text-vault-blue shadow-sm">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <p className="font-mono text-xs font-bold text-vault-blue-dark">{caseRecord.case_number}</p>
              <h1 className="text-xl font-bold text-vault-ink mt-1">{caseRecord.case_name}</h1>
              {caseRecord.description && <p className="text-[10px] text-vault-muted mt-2">{caseRecord.description}</p>}
            </div>
          </div>
          <StatusBadge status={caseRecord.status} />
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-vault-border/50 dark:border-navy-700 pt-4">
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 text-center dark:bg-navy-800/50 dark:border-navy-700">
            <p className="text-[10px] font-bold text-vault-muted uppercase tracking-wider">
              Evidence Linked
            </p>
            <p className="text-2xl font-extrabold text-vault-ink dark:text-slate-100">{evidence.length}</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 text-center dark:bg-navy-800/50 dark:border-navy-700">
            <p className="text-[10px] font-bold text-vault-muted uppercase tracking-wider">
              Case Status
            </p>
            <p className="text-[10px] font-mono text-vault-ink dark:text-slate-100">{caseRecord.status}</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 text-center dark:bg-navy-800/50 dark:border-navy-700">
            <p className="text-[10px] font-bold text-vault-muted uppercase tracking-wider">
              Created By
            </p>
            <p className="text-[10px] font-mono text-vault-ink dark:text-slate-100">User #{caseRecord.created_by}</p>
          </div>
        </div>
      </div>

      {user?.role === 'INVESTIGATOR' && accessStatus && (
        <section className="vault-card p-5 sm:p-6" aria-labelledby="case-access-title">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                {accessStatus.has_access ? <CheckCircle2 className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />}
              </div>
              <div>
                <h2 id="case-access-title" className="text-sm font-bold text-vault-ink">Case access</h2>
                {accessStatus.has_access ? (
                  <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                    You have access to this case and its evidence.
                  </p>
                ) : accessStatus.request?.status === 'PENDING' ? (
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    Your request is awaiting admin review.
                  </p>
                ) : accessStatus.request?.status === 'REJECTED' ? (
                  <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                    Your previous request was declined. You may submit a new request.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-vault-muted">
                    Explain why you need access. An admin must approve the request before case evidence is available.
                  </p>
                )}
                {accessStatus.request?.admin_response && (
                  <p className="mt-2 text-xs text-vault-muted">
                    <span className="font-semibold text-vault-ink">Admin response:</span> {accessStatus.request.admin_response}
                  </p>
                )}
              </div>
            </div>
            {!accessStatus.has_access && (
              <button type="button" onClick={refreshAccessStatus} className="btn-secondary self-start">
                Refresh status
              </button>
            )}
          </div>

          {!accessStatus.has_access && accessStatus.request?.status !== 'PENDING' && (
            <form onSubmit={handleAccessRequest} className="mt-4 space-y-3">
              <label htmlFor="case-access-reason" className="block text-xs font-semibold text-vault-ink">
                Reason for access
              </label>
              <textarea
                id="case-access-reason"
                required
                minLength={1}
                maxLength={500}
                rows={2}
                value={requestReason}
                onChange={(event) => setRequestReason(event.target.value)}
                placeholder="Briefly describe why you need to investigate this case."
                className="w-full rounded-xl border border-vault-border bg-white/70 p-3 text-sm text-vault-ink outline-none transition focus:border-vault-blue focus:ring-4 focus:ring-vault-blue/10 dark:border-navy-700 dark:bg-navy-900/60 dark:text-slate-100"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-vault-muted">{requestReason.length}/500</span>
                <button type="submit" disabled={isRequesting || !requestReason.trim()} className="btn-primary disabled:cursor-not-allowed disabled:opacity-60">
                  <Send className="h-4 w-4" />
                  {isRequesting ? 'Sending request...' : 'Request access'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Case Evidence */}
      <div className="vault-card border-vault-border/50 dark:border-navy-700 overflow-hidden">
        <div className="p-5 border-b border-vault-border/50 dark:border-navy-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileLock className="w-4 h-4 text-vault-blue" />
            <h2 className="text-sm font-bold text-vault-ink">Case Evidence</h2>
          </div>
          {accessStatus?.has_access && (
            <Link
              to="/upload"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-vault-blue hover:text-vault-blue-dark hover:underline transition-colors"
            >
              <span>Upload New Evidence</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {evidence.length === 0 ? (
          <div className="py-16 text-center empty-state">
            <FileText className="w-10 h-10 mx-auto mb-3 text-vault-muted" />
            <h3 className="text-sm font-semibold text-vault-ink">No evidence linked yet</h3>
            <p className="text-[11px] text-vault-muted">
              Upload forensic artifacts to this case to begin building the chain of custody.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-vault-border/50 dark:divide-navy-700/50">
            {evidence.map((item) => (
              <Link
                key={item.id}
                to={`/evidence/${item.id}`}
                className="table-row group"
              >
                <div className="flex items-center justify-between gap-4 py-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-4 h-4 text-vault-muted shrink-0" />
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-vault-ink truncate block">
                        #{item.id} {item.filename}
                      </span>
                      <Hash className="w-3 h-3 text-vault-muted shrink-0 mr-1" />
                      <span className="text-[10px] text-vault-muted font-mono truncate max-w-xs inline-block" title={item.file_hash}>
                        {item.file_hash.substring(0, 12)}...
                      </span>
                    </div>
                  </div>
                  <StatusBadge status={item.verification_status} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
