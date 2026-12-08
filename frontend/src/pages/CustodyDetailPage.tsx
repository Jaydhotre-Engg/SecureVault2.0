import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  Network,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { custodyApi, CustodyEvent, CustodyChainVerificationResponse } from '../api/custody';
import { evidenceApi } from '../api/evidence';
import { Evidence } from '../types';
import { usersApi } from '../api/users';
import { User } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const CustodyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const evidenceId = Number(id);

  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [events, setEvents] = useState<CustodyEvent[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [verifyResult, setVerifyResult] = useState<CustodyChainVerificationResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Transfer State
  const [selectedUser, setSelectedUser] = useState<number | ''>('');
  const [transferDesc, setTransferDesc] = useState('');

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [ev, evs, usrList] = await Promise.all([
        evidenceApi.getById(evidenceId),
        custodyApi.getEvents(evidenceId),
        usersApi.list(),
      ]);
      setEvidence(ev);
      setEvents(evs);
      setUsers(usrList);
    } catch (e: any) {
      setError(e.response?.data?.detail || e.message || 'Failed to load custody data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!Number.isInteger(evidenceId) || evidenceId < 1) {
      setError('Evidence record not found.');
      setIsLoading(false);
      return;
    }
    loadData();
  }, [evidenceId]);

  const handleVerify = async () => {
    setIsVerifying(true);
    try {
      const result = await custodyApi.verifyChain(evidenceId);
      setVerifyResult(result);
    } catch (e: any) {
      setError(e.response?.data?.detail || e.message || 'Custody verification failed.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleTransfer = async () => {
    if (!selectedUser) return;
    setIsTransferring(true);
    setError(null);
    try {
      await custodyApi.transferCustody(evidenceId, Number(selectedUser), transferDesc);
      setIsTransferModalOpen(false);
      setSelectedUser('');
      setTransferDesc('');
      await loadData();
    } catch (e: any) {
      setError(e.response?.data?.detail || e.message || 'Custody transfer failed.');
    } finally {
      setIsTransferring(false);
    }
  };

  const getUserName = (uid?: number) => {
    if (!uid) return 'System';
    const u = users.find(x => x.id === uid);
    return u ? u.username : `User #${uid}`;
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <LoadingSpinner size="lg" label="Loading custody timeline..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          onClick={() => navigate('/custody')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-vault-muted transition hover:text-vault-ink"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Custody List</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsTransferModalOpen(true)}
            className="btn-secondary"
          >
            <UserPlus className="w-4 h-4" />
            Transfer Custody
          </button>
          <button
            onClick={handleVerify}
            disabled={isVerifying}
            className="btn-primary"
          >
            {isVerifying ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Network className="w-4 h-4" />}
            Verify Chain
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="vault-card flex items-center gap-4 p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-700">
            <Network className="h-5 w-5" />
          </div>
          <div>
            <h1 className="break-all text-lg font-bold tracking-tight text-vault-ink sm:text-xl">
              {evidence?.filename || `Evidence #${evidenceId}`}
            </h1>
            <p className="mt-1 text-xs text-vault-muted">
              Evidence #{evidence?.id} <span aria-hidden="true">·</span> {events.length} custody events
            </p>
          </div>
        </div>
      </div>

      {verifyResult && (
        <div className={`flex items-start gap-3 rounded-xl border p-4 ${
          verifyResult.status === 'VALID'
            ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800'
            : 'border-rose-200 bg-rose-50/80 text-rose-800'
        }`}>
          {verifyResult.status === 'VALID' ? <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider">{verifyResult.status === 'VALID' ? 'Custody chain valid' : 'Custody chain invalid'}</p>
            <p className="mt-1 text-sm">{verifyResult.message}</p>
          </div>
        </div>
      )}

      <div className="vault-card p-5 sm:p-6">
        <h2 className="mb-6 text-sm font-bold uppercase tracking-wider text-vault-ink">Cryptographic timeline</h2>
        {events.length === 0 ? (
          <p className="py-10 text-center text-sm text-vault-muted">No custody events are recorded for this evidence.</p>
        ) : (
        <div className="relative space-y-6 before:absolute before:inset-0 before:ml-5 before:-translate-x-px before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-300 before:to-transparent md:before:mx-auto md:before:translate-x-0">
          {events.map((event) => (
            <div key={event.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
              <div className="z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-4 border-white bg-violet-100 text-violet-700 shadow-sm md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2">
                <FileText className="w-4 h-4" />
              </div>
              <div className="vault-panel flex w-[calc(100%-3.5rem)] flex-col gap-2 rounded-xl p-4 md:w-[calc(50%-2.5rem)]">
                <div className="flex items-center justify-between">
                  <span className="inline-block rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase text-violet-700">{event.event_type}</span>
                  <span className="text-[10px] text-vault-muted">{new Date(event.timestamp).toLocaleString()}</span>
                </div>
                {event.description && <p className="text-sm text-vault-ink">{event.description}</p>}

                <div className="mt-1 flex flex-wrap items-center gap-1 rounded-lg border border-vault-border/50 bg-white/50 p-2 text-xs font-medium text-vault-muted">
                  <span>Action by:</span> <span className="font-bold text-vault-ink">{getUserName(event.user_id)}</span>
                  {event.event_type === 'TRANSFERRED' && event.to_user_id && (
                    <>
                      <ArrowRight className="mx-1 h-3 w-3 text-vault-muted" />
                      <span className="font-bold text-vault-ink">{getUserName(event.to_user_id)}</span>
                    </>
                  )}
                </div>

                <div className="mt-1 flex flex-col gap-1 overflow-hidden rounded-lg bg-slate-100/60 p-2 font-mono text-[10px] text-vault-muted">
                  <div className="flex rounded border border-vault-border/60 bg-white/60 px-1">
                    <span className="mr-2 shrink-0 font-bold">Prev:</span>
                    <span className="truncate">{event.previous_event_hash || 'NULL'}</span>
                  </div>
                  <div className="flex rounded border border-vault-border/60 bg-white/60 px-1 text-vault-ink">
                    <span className="mr-2 shrink-0 font-bold">This:</span>
                    <span className="truncate">{event.event_hash}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>

      {isTransferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="transfer-custody-title" className="w-full max-w-md overflow-hidden rounded-2xl">
            <div className="border-b border-vault-border/60 bg-white/50 p-5">
              <h2 id="transfer-custody-title" className="text-base font-bold text-vault-ink">Transfer evidence custody</h2>
              <p className="mt-1 text-xs text-vault-muted">Select the investigator responsible for the next custody event.</p>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label htmlFor="custody-recipient" className="mb-1.5 block text-xs font-semibold text-vault-ink">Transfer to</label>
                <select id="custody-recipient" value={selectedUser} onChange={(e) => setSelectedUser(e.target.value ? Number(e.target.value) : '')} className="w-full rounded-xl border border-vault-border bg-white p-2.5 text-sm text-vault-ink">
                  <option value="">Select Investigator...</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>{u.username} ({u.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="custody-transfer-reason" className="mb-1.5 block text-xs font-semibold text-vault-ink">Authorization details</label>
                <textarea id="custody-transfer-reason" value={transferDesc} onChange={(e) => setTransferDesc(e.target.value)} className="h-24 w-full rounded-xl border border-vault-border bg-white p-2.5 text-sm text-vault-ink" placeholder="Reason for transfer..." />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-vault-border/60 bg-white/40 p-5">
              <button type="button" onClick={() => setIsTransferModalOpen(false)} className="btn-ghost" disabled={isTransferring}>Cancel</button>
              <button type="button" onClick={handleTransfer} disabled={!selectedUser || isTransferring} className="btn-primary">
                {isTransferring && <RefreshCw className="h-4 w-4 animate-spin" />}
                {isTransferring ? 'Transferring...' : 'Transfer custody'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
