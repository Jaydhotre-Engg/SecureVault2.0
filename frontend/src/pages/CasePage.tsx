import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderOpen,
  Plus,
  ShieldCheck,
  ArrowRight,
  FileText,
  Check,
  Clock3,
  X,
} from 'lucide-react';

import { casesApi } from '../api/cases';
import { getAuthErrorMessage } from '../api/auth';
import { Case, CaseAccessRequest, CaseAccessRequestStatus } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useAuth } from '../context/AuthContext';

export const CasesPage: React.FC = () => {
  const { user } = useAuth();

  const [cases, setCases] = useState<Case[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [accessRequests, setAccessRequests] = useState<CaseAccessRequest[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [reviewResponses, setReviewResponses] = useState<Record<number, string>>({});
  const [processingRequestId, setProcessingRequestId] = useState<number | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestNotice, setRequestNotice] = useState<string | null>(null);

  const [caseName, setCaseName] = useState('');
  const [description, setDescription] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCases = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const data = await casesApi.list();

      setCases(data);
    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
        'Unable to load cases.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCases();
  }, []);

  const loadAccessRequests = async () => {
    setIsLoadingRequests(true);
    setRequestError(null);
    try {
      setAccessRequests(await casesApi.listPendingAccessRequests());
    } catch (err: unknown) {
      setRequestError(getAuthErrorMessage(err, 'Unable to load case access requests.'));
    } finally {
      setIsLoadingRequests(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      loadAccessRequests();
    }
  }, [user?.role]);

  const handleAccessDecision = async (
    accessRequest: CaseAccessRequest,
    decision: CaseAccessRequestStatus
  ) => {
    if (decision === 'PENDING') return;
    const response = reviewResponses[accessRequest.id]?.trim();
    if (!response) {
      setRequestError('Enter a short response before approving or rejecting the request.');
      return;
    }

    setRequestError(null);
    setRequestNotice(null);
    setProcessingRequestId(accessRequest.id);
    try {
      await casesApi.decideAccessRequest(accessRequest.id, { decision, response });
      setAccessRequests((current) => current.filter((item) => item.id !== accessRequest.id));
      setReviewResponses((current) => {
        const next = { ...current };
        delete next[accessRequest.id];
        return next;
      });
      setRequestNotice(
        `Access ${decision === 'APPROVED' ? 'approved' : 'rejected'} for ${accessRequest.username}.`
      );
    } catch (err: unknown) {
      setRequestError(getAuthErrorMessage(err, 'Unable to respond to the access request.'));
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleCreateCase = async (
    e: React.FormEvent
  ) => {
    e.preventDefault();

    if (!caseName.trim()) {
      setError('Case name is required.');
      return;
    }

    try {
      setIsCreating(true);
      setError(null);

      await casesApi.create({
        case_name: caseName.trim(),
        description: description.trim() || undefined,
      });

      setCaseName('');
      setDescription('');
      setShowCreateForm(false);

      await loadCases();

    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
        'Unable to create case.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">

      {/* Header */}
      <div className="vault-card p-6 flex items-center justify-between border-vault-border/50 dark:border-navy-700">

        <div>
          <h1 className="text-xl font-bold text-vault-ink">
            Case Management
          </h1>

          <p className="text-[10px] text-vault-muted mt-1">
            Manage forensic cases and their associated evidence.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setShowCreateForm(!showCreateForm)
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-vault-blue hover:bg-vault-blue-dark text-white text-xs font-semibold rounded-xl shadow-sm hover:shadow-glow-blue transition-all active:scale-95"
        >
          <Plus className="w-4 h-4" />
          New Case
        </button>
      </div>

      {error && (
        <div className="bg-vault-red-subtle border border-vault-red/30 text-vault-red rounded-xl p-4 text-xs font-medium">
          {error}
        </div>
      )}

      {user?.role === 'ADMIN' && (
        <section className="vault-card space-y-4 p-5 sm:p-6" aria-labelledby="case-access-requests-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                <Clock3 className="h-4 w-4" />
              </div>
              <div>
                <h2 id="case-access-requests-title" className="text-sm font-bold text-vault-ink">Case access requests</h2>
                <p className="text-[11px] text-vault-muted">Review investigator requests and record your response.</p>
              </div>
            </div>
            <button type="button" onClick={loadAccessRequests} className="btn-secondary" disabled={isLoadingRequests}>
              {isLoadingRequests ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {requestError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              {requestError}
            </div>
          )}
          {requestNotice && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
              {requestNotice}
            </div>
          )}

          {isLoadingRequests ? (
            <div className="flex justify-center py-6"><LoadingSpinner size="sm" /></div>
          ) : accessRequests.length === 0 ? (
            <p className="rounded-xl border border-vault-border/60 bg-slate-50/50 p-4 text-xs text-vault-muted dark:border-navy-700 dark:bg-navy-900/40">
              There are no pending case access requests.
            </p>
          ) : (
            <div className="space-y-3">
              {accessRequests.map((accessRequest) => (
                <article key={accessRequest.id} className="rounded-2xl border border-vault-border/60 bg-white/55 p-4 dark:border-navy-700 dark:bg-navy-900/45">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[11px] font-bold text-vault-blue">
                        {accessRequest.case_number} · {accessRequest.case_name}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-vault-ink">
                        {accessRequest.username} <span className="font-normal text-vault-muted">({accessRequest.email})</span>
                      </p>
                    </div>
                    <time dateTime={accessRequest.requested_at} className="text-[10px] text-vault-muted">
                      {new Date(accessRequest.requested_at).toLocaleString()}
                    </time>
                  </div>
                  <p className="mt-3 rounded-xl bg-slate-50/70 p-3 text-xs leading-relaxed text-vault-ink dark:bg-navy-950/50">
                    <span className="font-semibold">Reason:</span> {accessRequest.reason}
                  </p>
                  <label htmlFor={`case-access-response-${accessRequest.id}`} className="mb-1.5 mt-3 block text-[11px] font-semibold text-vault-ink">
                    Response to investigator
                  </label>
                  <textarea
                    id={`case-access-response-${accessRequest.id}`}
                    required
                    maxLength={500}
                    rows={2}
                    value={reviewResponses[accessRequest.id] || ''}
                    onChange={(event) => setReviewResponses((current) => ({
                      ...current,
                      [accessRequest.id]: event.target.value,
                    }))}
                    placeholder="Explain the approval or rejection."
                    className="w-full rounded-xl border border-vault-border bg-white/70 p-3 text-xs text-vault-ink outline-none transition focus:border-vault-blue focus:ring-4 focus:ring-vault-blue/10 dark:border-navy-700 dark:bg-navy-950/50 dark:text-slate-100"
                  />
                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleAccessDecision(accessRequest, 'REJECTED')}
                      disabled={processingRequestId === accessRequest.id}
                      className="btn-secondary text-rose-700 dark:text-rose-300"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAccessDecision(accessRequest, 'APPROVED')}
                      disabled={processingRequestId === accessRequest.id}
                      className="btn-primary disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {processingRequestId === accessRequest.id ? 'Saving...' : 'Approve access'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Create Form */}
      {showCreateForm && (
        <form
          id="create-case-form"
          onSubmit={handleCreateCase}
          className="vault-card p-6 border-vault-border/50 dark:border-navy-700 space-y-4"
        >
          <h2 className="text-sm font-bold text-vault-ink">
            Create New Case
          </h2>

          <div className="space-y-3">
            <div>
              <label className="block text-[10px] font-bold text-vault-muted mb-1.5 uppercase tracking-wider">
                Case Name
              </label>
              <input
                value={caseName}
                required
                maxLength={200}
                onChange={(e) =>
                  setCaseName(e.target.value)
                }
                placeholder="e.g. CASE-2024-ID-443"
                className="w-full pl-3 py-2.5 text-xs bg-white border border-vault-border rounded-xl focus:outline-none focus:ring-2 focus:ring-vault-blue focus:bg-white transition-all dark:bg-navy-800 dark:border-navy-700 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vault-muted mb-1.5 uppercase tracking-wider">
                Case Description (Optional)
              </label>
              <textarea
                value={description}
                onChange={(e) =>
                  setDescription(e.target.value)
                }
                placeholder="Brief description of the forensic case..."
                rows={3}
                className="w-full pl-3 py-2.5 text-xs bg-white border border-vault-border rounded-xl focus:outline-none focus:ring-2 focus:ring-vault-blue focus:bg-white transition-all dark:bg-navy-800 dark:border-navy-700 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  setShowCreateForm(false)
                }
                className="btn-ghost"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isCreating}
                className="btn-primary disabled:opacity-60"
              >
                {isCreating
                  ? 'Creating...'
                  : 'Create Case'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Cases */}
      {isLoading ? (
        <div className="flex justify-center py-24">
          <LoadingSpinner />
        </div>
      ) : cases.length === 0 ? (
        <div className="vault-card p-12 text-center border-vault-border/50 dark:border-navy-700">
          <FolderOpen className="w-10 h-10 mx-auto mb-4 text-vault-muted" />

          <h3 className="text-sm font-semibold text-vault-ink">
            No cases found
          </h3>

          <p className="text-xs text-vault-muted mt-1">
            Create your first forensic case to organize evidence.
          </p>

          <button
            onClick={() => setShowCreateForm(true)}
            className="btn-primary mt-4"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Case</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">

          {cases.map((item) => (
            <Link
              key={item.id}
              to={`/cases/${item.id}`}
              className="vault-card p-5 flex flex-col group border-vault-border/50 hover:border-vault-blue/50 hover:shadow-card-hover hover:-translate-y-1 transition-all duration-200 dark:border-navy-700"
            >

              <div className="flex items-start justify-between mb-4">

                <div className="w-10 h-10 rounded-xl bg-vault-blue-subtle border border-vault-blue/30 flex items-center justify-center text-vault-blue group-hover:bg-vault-blue group-hover:text-white transition-colors">
                  <FolderOpen className="w-5 h-5" />
                </div>

                <span
                  className={`text-[9px] font-bold px-2 py-1 rounded border ${
                    item.status === 'OPEN'
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : 'text-vault-muted bg-slate-200/60 border-vault-border/30'
                  }`}
                >
                  {item.status}
                </span>

              </div>

              <div className="flex items-center gap-2 mb-2">
                <FileText className="w-3.5 h-3.5 text-vault-muted shrink-0" />
                <p className="font-mono text-xs font-bold text-vault-blue-dark">
                  {item.case_number}
                </p>
              </div>

              <h3 className="font-bold text-vault-ink text-sm leading-tight mb-2">
                {item.case_name}
              </h3>

              {item.description && (
                <p className="text-[10px] text-vault-muted mt-1 line-clamp-2 flex-1">
                  {item.description}
                </p>
              )}

              <div className="mt-auto pt-3 border-t border-vault-border/50 dark:border-navy-700 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[10px] text-vault-muted">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>SecureVault case</span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-vault-muted group-hover:text-vault-blue transition-colors" />
              </div>

            </Link>
          ))}

        </div>
      )}

    </div>
  );
};
