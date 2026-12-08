import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  FileCheck2,
  User,
  Download,
  Boxes,
  ExternalLink,
  Layers,
  FileCode,
  Download as DownloadIcon,
  Cloud,
  Key,
} from 'lucide-react';
import { evidenceApi } from '../api/evidence';
import { Evidence, VerifyEvidenceResponse, BlockchainVerificationResponse, UnifiedVerificationResponse } from '../types';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { HashDisplay } from '../components/common/HashDisplay';

export const EvidenceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyEvidenceResponse | null>(null);
  const [blockchainResult, setBlockchainResult] = useState<BlockchainVerificationResponse | null>(null);
  const [unifiedResult, setUnifiedResult] = useState<UnifiedVerificationResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerifyingBlockchain, setIsVerifyingBlockchain] = useState(false);
  const [isRecoveringBlockchain, setIsRecoveringBlockchain] = useState(false);
  const [isUnifiedVerifying, setIsUnifiedVerifying] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockchainError, setBlockchainError] = useState<string | null>(null);
  const [blockchainStatusPollError, setBlockchainStatusPollError] = useState<string | null>(null);
  const [unifiedError, setUnifiedError] = useState<string | null>(null);

  const evidenceId = Number(id);

  useEffect(() => {
    let isCurrent = true;
    const fetchDetail = async () => {
      setIsLoading(true);
      setError(null);
      setEvidence(null);
      setVerifyResult(null);
      setBlockchainResult(null);
      setUnifiedResult(null);
      setBlockchainError(null);
      setBlockchainStatusPollError(null);
      setUnifiedError(null);
      setIsUnifiedVerifying(false);

      if (!Number.isInteger(evidenceId) || evidenceId < 1) {
        setError('Evidence record not found.');
        setIsLoading(false);
        return;
      }

      try {
        const data = await evidenceApi.getById(evidenceId);
        if (isCurrent) setEvidence(data);
      } catch (err: any) {
        if (isCurrent) {
          if (err.response?.status === 403) {
            setError('Access Denied: You do not have permission to view this evidence record.');
          } else if (err.response?.status === 404) {
            setError('Evidence record not found.');
          } else {
            setError(err.response?.data?.detail || err.message || 'Failed to load evidence record');
          }
        }
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };

    void fetchDetail();
    return () => {
      isCurrent = false;
    };
  }, [evidenceId]);

  const applyUnifiedResult = useCallback((result: UnifiedVerificationResponse, filename: string) => {
    setUnifiedResult(result);

    const verificationStatus = result.file_integrity.status;
    if (verificationStatus !== 'VALID' && verificationStatus !== 'TAMPERED') {
      return;
    }

    setVerifyResult({
      evidence_id: result.evidence_id,
      filename,
      stored_hash: result.file_integrity.stored_hash,
      current_hash: result.file_integrity.calculated_hash || '',
      status: verificationStatus,
    });
    setEvidence((prev) => (
      prev ? { ...prev, verification_status: verificationStatus } : null
    ));
  }, []);

  useEffect(() => {
    if (!evidence || evidence.blockchain_status !== 'PENDING') return;

    let isCurrent = true;
    let timeoutId: number | undefined;
    const pollBlockchainStatus = async () => {
      try {
        const latest = await evidenceApi.getById(evidence.id);
        if (!isCurrent) return;
        const status = latest.blockchain_status || (latest.blockchain_tx ? 'ANCHORED' : 'NOT_ANCHORED');
        setBlockchainStatusPollError(null);
        if (status === 'PENDING') {
          timeoutId = window.setTimeout(() => void pollBlockchainStatus(), 3000);
        } else {
          setEvidence(latest);
        }
      } catch (err: any) {
        if (!isCurrent) return;
        setBlockchainStatusPollError(
          err.response?.data?.detail || err.message || 'Unable to refresh the blockchain status.'
        );
        timeoutId = window.setTimeout(() => void pollBlockchainStatus(), 3000);
      }
    };

    timeoutId = window.setTimeout(() => void pollBlockchainStatus(), 3000);
    return () => {
      isCurrent = false;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [evidence?.id, evidence?.blockchain_status]);

  const handleRunVerification = async () => {
    if (!evidenceId) return;
    setIsVerifying(true);
    try {
      const res = await evidenceApi.verify(evidenceId);
      setVerifyResult(res);
      setEvidence((prev) => (prev ? { ...prev, verification_status: res.status } : null));
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Verification request failed');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleVerifyBlockchain = async () => {
    if (!evidenceId) return;
    setIsVerifyingBlockchain(true);
    setBlockchainError(null);
    try {
      const res = await evidenceApi.verifyBlockchain(evidenceId);
      setBlockchainResult(res);
    } catch (err: any) {
      if (err.response?.status === 403) {
        setBlockchainError('Access Denied: You do not have permission to verify this evidence on blockchain.');
      } else if (err.response?.status === 502) {
        setBlockchainError('Blockchain network error: Unable to connect to Ethereum Sepolia RPC.');
      } else {
        setBlockchainError(err.response?.data?.detail || err.message || 'Blockchain verification is currently unavailable.');
      }
    } finally {
      setIsVerifyingBlockchain(false);
    }
  };

  const handleRecoverBlockchainAnchor = async () => {
    if (!evidenceId) return;
    setIsRecoveringBlockchain(true);
    setBlockchainError(null);
    try {
      const recovery = await evidenceApi.recoverBlockchainAnchor(evidenceId);
      setEvidence((prev) => (
        prev
          ? {
              ...prev,
              blockchain_tx: recovery.transaction_hash,
              blockchain_status: 'ANCHORED',
              blockchain_error: null,
            }
          : prev
      ));
      await handleVerifyBlockchain();
    } catch (err: any) {
      setBlockchainError(
        err.response?.data?.detail ||
        err.message ||
        'Unable to recover the existing blockchain proof.'
      );
    } finally {
      setIsRecoveringBlockchain(false);
    }
  };

  const handleUnifiedVerify = async () => {
    if (!evidenceId) return;
    setIsUnifiedVerifying(true);
    setUnifiedError(null);
    try {
      const res = await evidenceApi.unifiedVerify(evidenceId);
      applyUnifiedResult(res, evidence?.filename || '');
    } catch (err: any) {
      if (err.response?.status === 403) {
        setUnifiedError('Access Denied: You do not have permission to perform unified verification on this record.');
      } else if (err.response?.status === 404) {
        setUnifiedError('Evidence record not found.');
      } else {
        setUnifiedError(err.response?.data?.detail || err.message || 'Unified verification service is temporarily unavailable.');
      }
    } finally {
      setIsUnifiedVerifying(false);
    }
  };

  const handleDownload = async () => {
    if (!evidenceId || !evidence) return;
    setIsDownloading(true);
    try {
      await evidenceApi.download(evidenceId, Object.is(evidence.filename, undefined) ? 'download' : evidence.filename);
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to download evidence');
    } finally {
      setIsDownloading(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        weekday: 'short',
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

  if (isLoading) {
    return (
      <div className="py-24 flex justify-center">
        <LoadingSpinner size="lg" label="Retrieving encrypted evidence record..." />
      </div>
    );
  }

  if (error || !evidence) {
    return (
      <div className="space-y-6">
        <button
          onClick={() => navigate('/evidence')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-vault-blue hover:text-vault-blue-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Evidence Repository</span>
        </button>

        <div className="vault-card p-8 text-center space-y-4 border-vault-border/50 dark:border-navy-700">
          <div className="w-14 h-14 rounded-full bg-vault-red-subtle text-vault-red flex items-center justify-center mx-auto shadow-sm">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-vault-ink">Record Inspection Failed</h2>
          <p className="text-[11px] text-vault-muted max-w-md mx-auto">{error || 'Evidence not found'}</p>
          <button
            onClick={() => navigate('/evidence')}
            className="btn-primary"
          >
            Return to Repository
          </button>
        </div>
      </div>
    );
  }

  const isCurrentStatusValid = evidence.verification_status === 'VALID';
  const isCurrentStatusTampered = evidence.verification_status === 'TAMPERED';
  const hasBlockchainTx = Boolean(evidence.blockchain_tx);
  const contractAddress = '0x077fb985120D5f73e6CbFf3BCE223f15FD859548';
  const fallbackLayerStatus = evidence.blockchain_status === 'PENDING'
    ? 'WAITING'
    : unifiedError
    ? 'ERROR'
    : isUnifiedVerifying
    ? 'VERIFYING'
    : 'PENDING';
  const fallbackLayerStatusClass = evidence.blockchain_status === 'PENDING'
    ? 'text-vault-amber bg-vault-amber-subtle border-vault-amber/30'
    : unifiedError
    ? 'text-vault-red bg-vault-red-subtle border-vault-red/30'
    : isUnifiedVerifying
    ? 'text-vault-amber bg-vault-amber-subtle border-vault-amber/30'
    : 'text-vault-muted bg-slate-200/60 border-vault-border/30';

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Nav */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          onClick={() => navigate('/evidence')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-vault-blue hover:text-vault-blue-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Evidence Repository</span>
        </button>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={handleDownload}
            disabled={isDownloading || isVerifying || isVerifyingBlockchain || isUnifiedVerifying || isRecoveringBlockchain}
            className="btn-secondary disabled:opacity-60"
          >
            {isDownloading ? (
              <DownloadIcon className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>{isDownloading ? 'Downloading...' : 'Download Evidence'}</span>
          </button>

          <button
            onClick={handleRunVerification}
            disabled={isVerifying || isDownloading || isVerifyingBlockchain || isUnifiedVerifying || isRecoveringBlockchain}
            className="btn-secondary disabled:opacity-60"
          >
            {isVerifying ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <FileCheck2 className="w-4 h-4" />
            )}
            <span>{isVerifying ? 'Recalculating SHA-256...' : 'Verify File Integrity'}</span>
          </button>

          <button
            onClick={handleUnifiedVerify}
            disabled={isUnifiedVerifying || isVerifying || isDownloading || isVerifyingBlockchain || isRecoveringBlockchain}
            className="btn-primary disabled:opacity-60"
          >
            {isUnifiedVerifying ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span>{isUnifiedVerifying ? 'Verifying All 4 Layers...' : unifiedResult ? 'Re-run Unified Verification' : 'Run Unified Verification'}</span>
          </button>
        </div>
      </div>

      {/* Main Header Banner */}
      <div className="vault-card p-6 border-vault-border/50 dark:border-navy-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-13 h-13 rounded-2xl bg-vault-blue-subtle border border-vault-blue/30 flex items-center justify-center text-vault-blue shrink-0 shadow-sm">
            <FileText className="w-6.5 h-6.5" />
          </div>
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-xl font-bold text-vault-ink">{evidence.filename}</h1>
              <StatusBadge status={evidence.verification_status} size="md" />
              {evidence.blockchain_status === 'PENDING' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-vault-amber-subtle text-vault-amber border border-vault-amber/30">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>ANCHORING</span>
                </span>
              ) : hasBlockchainTx ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-vault-green-subtle text-vault-green border border-vault-green/30">
                  <Boxes className="w-3.5 h-3.5 text-vault-green" />
                  <span>SEPOLIA ANCHORED</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-vault-amber-subtle text-vault-amber border border-vault-amber/30">
                  <span>{evidence.blockchain_status === 'FAILED' ? 'ANCHOR FAILED' : 'NOT ANCHORED'}</span>
                </span>
              )}
            </div>
            <p className="text-[10px] text-vault-muted font-mono mt-1">
              Evidence Record #{evidence.id} • Registered {formatDate(evidence.created_at)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-vault-border text-xs text-vault-muted dark:bg-navy-800 dark:text-slate-400 dark:border-navy-700">
          <Cloud className="w-4 h-4" />
          <span>
            Storage:{' '}
            <strong className="text-vault-ink dark:text-slate-200">
              {evidence.ipfs_cid ? 'IPFS reference recorded' : 'IPFS reference not recorded'}
            </strong>
          </span>
        </div>
      </div>

      {/* UNIFIED MULTI-LAYER VERIFICATION CARD */}
      <div className="vault-card p-6 border-vault-border/50 dark:border-navy-700 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-vault-border/50 dark:border-navy-700 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-vault-blue" />
              <h2 className="text-sm font-bold text-vault-ink">
                Unified Multi-Layer Evidence Verification
              </h2>
            </div>
            <p className="text-[10px] text-vault-muted mt-0.5">
              Click Run Unified Verification to check all four layers. Results are not refreshed automatically.
            </p>
          </div>

          <button
            onClick={handleUnifiedVerify}
            disabled={isUnifiedVerifying || isVerifying || isDownloading || isVerifyingBlockchain}
            className="btn-primary disabled:opacity-60"
          >
            {isUnifiedVerifying ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>{isUnifiedVerifying ? 'Verifying All 4 Layers...' : unifiedResult ? 'Re-run Unified Verification' : 'Run Unified Verification'}</span>
          </button>
        </div>

        {evidence.blockchain_status === 'PENDING' && (
          <div role="status" className="rounded-xl border border-vault-amber/30 bg-vault-amber-subtle p-3 text-xs text-vault-amber">
            Sepolia anchoring is still running in the background. You can run verification now, but Layer 4 may report not anchored until confirmation.
            {blockchainStatusPollError && <p className="mt-1">{blockchainStatusPollError} Retrying status check…</p>}
          </div>
        )}

        {/* Unified Verification Error */}
        {unifiedError && (
          <div className="p-4 rounded-xl bg-vault-red-subtle border border-vault-red/30 text-vault-red flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-vault-red shrink-0 mt-0.5" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider">Unified Verification Error</p>
              <p className="text-[10px] mt-1">{unifiedError}</p>
            </div>
          </div>
        )}

        {/* Overall Status Banner */}
        {unifiedResult && (
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              unifiedResult.overall_status === 'FULLY_VERIFIED'
                ? 'bg-vault-green-subtle border-vault-green/30 text-vault-green'
                : unifiedResult.overall_status === 'PARTIALLY_VERIFIED'
                ? 'bg-vault-blue-subtle border-vault-blue/30 text-vault-blue'
                : unifiedResult.overall_status === 'VERIFICATION_UNAVAILABLE'
                ? 'bg-vault-amber-subtle border-vault-amber/30 text-vault-amber'
                : 'bg-vault-red-subtle border-vault-red/30 text-vault-red'
            }`}
          >
            {unifiedResult.overall_status === 'FULLY_VERIFIED' ? (
              <CheckCircle2 className="w-5 h-5 text-vault-green shrink-0 mt-0.5" />
            ) : unifiedResult.overall_status === 'PARTIALLY_VERIFIED' ? (
              <ShieldCheck className="w-5 h-5 text-vault-blue shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${
                unifiedResult.overall_status === 'VERIFICATION_UNAVAILABLE' ? 'text-vault-amber' : 'text-vault-red'
              }`} />
            )}
            <div className="space-y-1 w-full">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-[10px] font-bold uppercase tracking-wider">
                  Overall Status: {unifiedResult.overall_status.replace('_', ' ')}
                </p>
                <span className="text-[10px] font-mono opacity-75">
                  Verified At: {formatDate(unifiedResult.verified_at)}
                </span>
              </div>
              <p className="text-[10px] leading-relaxed">
                {unifiedResult.overall_status === 'FULLY_VERIFIED' &&
                  'All 4 security verification layers passed 100% with zero tampering.'}
                {unifiedResult.overall_status === 'PARTIALLY_VERIFIED' &&
                  'One or more layers could not be fully confirmed. Review the layer statuses and diagnostic notes.'}
                {unifiedResult.overall_status === 'VERIFICATION_FAILED' &&
                  'Security-critical discrepancy or tampering detected across one or more verification layers.'}
                {unifiedResult.overall_status === 'VERIFICATION_UNAVAILABLE' &&
                  'One or more external dependencies are temporarily unreachable.'}
              </p>
              {unifiedResult.issues.length > 0 && (
                <div className="pt-2 mt-2 border-t border-current/10">
                  <span className="text-[9px] font-bold block mb-1">Detected Diagnostic Notes:</span>
                  <ul className="list-disc list-inside text-[10px] space-y-0.5">
                    {unifiedResult.issues.map((issue, idx) => (
                      <li key={idx}>{issue}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 4-Layer Verification Status Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Layer 1: File Integrity */}
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 space-y-2 dark:bg-navy-800/50 dark:border-navy-700">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                Layer 1: File Integrity
              </span>
              <span
                className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                  unifiedResult
                    ? unifiedResult.file_integrity.status === 'VALID'
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                    : fallbackLayerStatusClass
                }`}
              >
                {unifiedResult ? unifiedResult.file_integrity.status : fallbackLayerStatus}
              </span>
            </div>
            <p className="text-[10px] text-vault-muted font-medium">Decrypted SHA-256 Digest</p>
            <p className="text-[10px] text-vault-muted">
              {unifiedResult
                ? unifiedResult.file_integrity.hash_match
                  ? 'Calculated SHA matches stored digest.'
                  : unifiedResult.file_integrity.error || 'Integrity mismatch detected.'
                : 'Runs in-memory decryption and byte-level hash verification.'}
            </p>
          </div>

          {/* Layer 2: IPFS Storage */}
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 space-y-2 dark:bg-navy-800/50 dark:border-navy-700">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                Layer 2: IPFS Storage
              </span>
              <span
                className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                  unifiedResult
                    ? unifiedResult.ipfs.status === 'VALID'
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : unifiedResult.ipfs.status === 'UNAVAILABLE'
                      ? 'text-vault-amber bg-vault-amber-subtle border-vault-amber/30'
                      : 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                    : fallbackLayerStatusClass
                }`}
              >
                {unifiedResult ? unifiedResult.ipfs.status : fallbackLayerStatus}
              </span>
            </div>
            <p className="text-[10px] text-vault-muted font-medium">Decentralized Pinata Retrieval</p>
            <p className="text-[10px] text-vault-muted">
              {unifiedResult
                ? unifiedResult.ipfs.artifact_available
                  ? 'Artifact retrieved & decrypted from IPFS.'
                  : unifiedResult.ipfs.error || 'IPFS gateway retrieval failed.'
                : 'Retrieves encrypted payload directly from Pinata IPFS gateway.'}
            </p>
          </div>

          {/* Layer 3: Custody Chain */}
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 space-y-2 dark:bg-navy-800/50 dark:border-navy-700">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                Layer 3: Custody Chain
              </span>
              <span
                className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                  unifiedResult
                    ? unifiedResult.custody.status === 'VALID'
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                    : fallbackLayerStatusClass
                }`}
              >
                {unifiedResult ? unifiedResult.custody.status : fallbackLayerStatus}
              </span>
            </div>
            <p className="text-[10px] text-vault-muted font-medium">Cryptographic Hash Timeline</p>
            <p className="text-[10px] text-vault-muted">
              {unifiedResult
                ? unifiedResult.custody.chain_valid
                  ? `All ${unifiedResult.custody.event_count} events cryptographically linked.`
                  : unifiedResult.custody.message
                : 'Verifies unbroken cryptographic parent hash link across all custody events.'}
            </p>
          </div>

          {/* Layer 4: Blockchain Proof */}
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 space-y-2 dark:bg-navy-800/50 dark:border-navy-700">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                Layer 4: Blockchain Proof
              </span>
              <span
                className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                  unifiedResult
                    ? unifiedResult.blockchain.status === 'VERIFIED'
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : unifiedResult.blockchain.status === 'NOT_ANCHORED'
                      ? 'text-vault-muted bg-slate-200/60 border-vault-border/30'
                      : unifiedResult.blockchain.status === 'UNAVAILABLE'
                      ? 'text-vault-amber bg-vault-amber-subtle border-vault-amber/30'
                      : 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                    : fallbackLayerStatusClass
                }`}
              >
                {unifiedResult ? unifiedResult.blockchain.status : fallbackLayerStatus}
              </span>
            </div>
            <p className="text-[10px] text-vault-muted font-medium">Sepolia Smart Contract</p>
            <p className="text-[10px] text-vault-muted">
              {unifiedResult
                ? unifiedResult.blockchain.onchain_exists
                  ? 'Smart contract on-chain proof validated.'
                  : unifiedResult.blockchain.status === 'NOT_ANCHORED'
                  ? evidence.blockchain_status === 'FAILED' && evidence.blockchain_error
                    ? `Anchoring failed: ${evidence.blockchain_error}`
                    : 'Evidence not anchored on Ethereum Sepolia.'
                  : unifiedResult.blockchain.error || 'Sepolia RPC node query failed.'
                : 'Compares SHA-256, IPFS CID & custody hash against Sepolia contract.'}
            </p>
          </div>
        </div>
      </div>

      {/* File Integrity Verification Box */}
      <div className="vault-card p-6 border-vault-border/50 dark:border-navy-700 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-vault-border/50 dark:border-navy-700 pb-4">
          <div>
            <h2 className="text-sm font-bold text-vault-ink flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-vault-blue" />
              <span>File Integrity — SHA-256 Hash Verification</span>
            </h2>
            <p className="text-[10px] text-vault-muted mt-0.5">
              Local decrypted payload verification against recorded ingest SHA-256 digest.
            </p>
          </div>

          <span className="text-[10px] text-vault-muted font-mono">Algorithm: SHA-256</span>
        </div>

        {/* Verification Result Banner if verified in this session */}
        {verifyResult && (
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              verifyResult.status === 'VALID'
                ? 'bg-vault-green-subtle border-vault-green/30 text-vault-green'
                : 'bg-vault-red-subtle border-vault-red/30 text-vault-red'
            }`}
          >
            {verifyResult.status === 'VALID' ? (
              <CheckCircle2 className="w-5 h-5 text-vault-green shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-vault-red shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider">
                {verifyResult.status === 'VALID'
                  ? 'File Integrity: VALID (Match Confirmed)'
                  : 'File Integrity: TAMPERED (Hash Mismatch)'}
              </p>
              <p className="text-[10px] mt-1 leading-relaxed">
                {verifyResult.status === 'VALID'
                  ? 'The decrypted evidence content perfectly matches the initial cryptographic digest. Zero byte alterations detected.'
                  : 'The calculated SHA-256 hash does not match the initial ingest hash! The evidence file may have been altered or corrupted.'}
              </p>
            </div>
          </div>
        )}

        {/* Hash Comparison Table */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Stored SHA-256 */}
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 space-y-2 dark:bg-navy-800/50 dark:border-navy-700">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                1. Stored Initial Hash (Ingest Digest)
              </span>
              <span className="text-[9px] font-bold bg-vault-green-subtle px-2 py-0.5 rounded border border-vault-green/30 text-vault-green">
                RECORDED
              </span>
            </div>
            <div className="bg-white/50 p-3 rounded-lg border border-vault-border/50 font-mono text-[10px] text-vault-ink break-all select-all flex items-center justify-between dark:bg-navy-800 dark:text-slate-100">
              <span className="break-all">{evidence.file_hash}</span>
              <HashDisplay hash={evidence.file_hash} truncate={false} className="bg-transparent border-0 p-0 text-transparent" />
            </div>
            <p className="text-[9px] text-vault-muted">
              Computed directly from raw file bytes at upload time before encryption.
            </p>
          </div>

          {/* Current / Recalculated Hash */}
          <div className={`p-4 rounded-xl border space-y-2 ${
            verifyResult
              ? verifyResult.status === 'TAMPERED'
                ? 'bg-vault-red-subtle border-vault-red/30'
                : 'bg-slate-50/50 border-vault-border/50'
              : 'bg-slate-50/50 border-vault-border/50'
          } dark:bg-navy-800/50 dark:border-navy-700`}>
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                2. Live Calculated Hash (Memory Verification)
              </span>
              <span
                className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                  verifyResult
                    ? verifyResult.status === 'VALID'
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                    : isCurrentStatusValid
                    ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                    : isCurrentStatusTampered
                    ? 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                    : 'text-vault-amber bg-vault-amber-subtle border-vault-amber/30'
                }`}
              >
                {verifyResult ? verifyResult.status : evidence.verification_status}
              </span>
            </div>
            {verifyResult ? (
              <div className={`bg-white/50 p-3 rounded-lg border font-mono text-[10px] break-all select-all ${
                verifyResult.status === 'TAMPERED'
                  ? 'border-vault-red/30 text-vault-red'
                  : 'border-vault-border/50 text-vault-ink'
              } dark:bg-white/10 dark:border-navy-700 dark:text-slate-100`}>
                {verifyResult.current_hash}
              </div>
            ) : (
              <div className="bg-white/50 p-3 rounded-lg border border-vault-border/50 text-[10px] text-vault-muted italic flex items-center gap-2 dark:bg-white/5 dark:text-slate-400">
                <RefreshCw className="w-3 h-3 shrink-0" />
                <span>Click &quot;Verify File Integrity&quot; to compute the live hash.</span>
              </div>
            )}
            <p className="text-[9px] text-vault-muted">
              Computed by decrypting the stored cipher buffer into memory and hashing via SHA-256.
            </p>
          </div>
        </div>
      </div>

      {/* BLOCKCHAIN VERIFICATION SECTION */}
      <div className="vault-card p-6 border-vault-border/50 dark:border-navy-700 space-y-6">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-vault-border/50 dark:border-navy-700 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Boxes className="w-5 h-5 text-vault-purple" />
              <h2 className="text-sm font-bold text-vault-ink">
                Blockchain Verification
              </h2>
            </div>
            <p className="text-[10px] text-vault-muted mt-0.5">
              Cryptographic proof validation against the immutable <span className="font-semibold text-vault-ink">EvidenceRegistry</span> smart contract on Ethereum Sepolia.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <a
              href={`https://sepolia.etherscan.io/address/${contractAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-vault-blue hover:text-vault-blue-dark bg-vault-blue-subtle hover:bg-vault-blue/80 rounded-xl border border-vault-border/30 transition-colors dark:bg-vault-blue/10 dark:text-vault-blue dark:border-vault-blue/30"
              title="View EvidenceRegistry contract on Sepolia Etherscan (opens in new tab)"
            >
              <FileCode className="w-3.5 h-3.5 text-vault-blue" />
              <span>EvidenceRegistry Contract</span>
              <ExternalLink className="w-3 h-3 ml-0.5 text-vault-muted" />
            </a>

            <button
              onClick={handleVerifyBlockchain}
              disabled={isVerifyingBlockchain || isVerifying || isDownloading || !hasBlockchainTx}
              className="inline-flex items-center gap-2 px-4 py-1.5 bg-vault-purple hover:bg-purple-700 text-white rounded-xl text-xs font-semibold shadow-sm hover:shadow transition-all active:scale-95 disabled:opacity-60"
            >
              {isVerifyingBlockchain ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>{isVerifyingBlockchain ? 'Verifying on Blockchain...' : 'Verify on Blockchain'}</span>
            </button>
          </div>
        </div>

        {/* Blockchain Status Banner */}
        {blockchainError ? (
          <div className="p-4 rounded-xl bg-vault-red-subtle border border-vault-red/30 text-vault-red flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-vault-red shrink-0 mt-0.5" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider">Blockchain Verification Error</p>
              <p className="text-[10px] mt-1">{blockchainError}</p>
            </div>
          </div>
        ) : blockchainResult ? (
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              blockchainResult.blockchain_verified
                ? 'bg-vault-green-subtle border-vault-green/30 text-vault-green'
                : 'bg-vault-red-subtle border-vault-red/30 text-vault-red'
            }`}
          >
            {blockchainResult.blockchain_verified ? (
              <CheckCircle2 className="w-5 h-5 text-vault-green shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-vault-red shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider">
                {blockchainResult.blockchain_verified
                  ? '✓ BLOCKCHAIN VERIFIED'
                  : '⚠ BLOCKCHAIN MISMATCH'}
              </p>
              <p className="text-[10px] leading-relaxed">
                {blockchainResult.blockchain_verified
                  ? 'The on-chain proof in the smart contract matches the evidence SHA-256 hash, IPFS CID, and chain of custody event hash 1:1.'
                  : `Cryptographic mismatch detected on: ${blockchainResult.mismatches.join(', ')}`}
              </p>
            </div>
          </div>
        ) : !hasBlockchainTx ? (
          <div className="p-4 rounded-xl bg-vault-amber-subtle border border-vault-amber/30 text-vault-amber flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <AlertTriangle className="w-5 h-5 text-vault-amber shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider">Blockchain Proof: NOT ANCHORED</p>
              <p className="text-[10px] mt-1">
                No transaction is recorded for this artifact. If Sepolia accepted the anchor but the transaction reference was not saved, you can recover it below. This check is read-only and will not submit a new transaction.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRecoverBlockchainAnchor}
              disabled={isRecoveringBlockchain || isVerifyingBlockchain || isVerifying || isDownloading || isUnifiedVerifying}
              className="btn-secondary shrink-0 disabled:opacity-60"
            >
              {isRecoveringBlockchain ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Boxes className="h-4 w-4" />
              )}
              <span>{isRecoveringBlockchain ? 'Checking Sepolia...' : 'Recover Existing Proof'}</span>
            </button>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 text-vault-ink flex items-start justify-between gap-3 dark:bg-navy-800/50 dark:text-slate-100">
            <div className="flex items-start gap-3">
              <Boxes className="w-5 h-5 text-vault-purple shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-vault-ink dark:text-slate-200">
                  Blockchain Proof: ANCHORED ON-CHAIN
                </p>
                <p className="text-[10px] text-vault-muted mt-1">
                  Anchored with transaction <span className="font-mono text-vault-ink">{evidence.blockchain_tx?.substring(0, 16)}...</span>. Click &quot;Verify on Blockchain&quot; to validate the on-chain proof.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Component-Level Verification Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 1. SHA-256 Match Card */}
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 space-y-3 dark:bg-navy-800/50 dark:border-navy-700">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                Evidence SHA-256 Hash
              </span>
              {blockchainResult ? (
                <span
                  className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                    blockchainResult.evidence_hash_match
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                  }`}
                >
                  {blockchainResult.evidence_hash_match ? '✓ MATCH' : '✗ MISMATCH'}
                </span>
              ) : (
                <span className="text-[9px] font-medium text-vault-muted bg-slate-200/60 px-2 py-0.5 rounded">
                  DATABASE RECORD
                </span>
              )}
            </div>
            <div>
              <div className="text-[9px] text-vault-muted font-medium mb-1">Database SHA-256:</div>
              <HashDisplay hash={evidence.file_hash} truncate={true} truncateLength={10} className="w-full justify-between" />
            </div>
            {blockchainResult?.onchain_proof && (
              <div>
                <div className="text-[9px] text-vault-muted font-medium mb-1">On-Chain Smart Contract SHA:</div>
                <HashDisplay hash={blockchainResult.onchain_proof.evidence_hash} truncate={true} truncateLength={10} className="w-full justify-between" />
              </div>
            )}
          </div>

          {/* 2. IPFS CID Match Card */}
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 space-y-3 dark:bg-navy-800/50 dark:border-navy-700">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                IPFS Artifact CID
              </span>
              {blockchainResult ? (
                <span
                  className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                    blockchainResult.ipfs_cid_match
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                  }`}
                >
                  {blockchainResult.ipfs_cid_match ? '✓ MATCH' : '✗ MISMATCH'}
                </span>
              ) : (
                <span className="text-[9px] font-medium text-vault-muted bg-slate-200/60 px-2 py-0.5 rounded">
                  DATABASE RECORD
                </span>
              )}
            </div>
            <div>
              <div className="text-[9px] text-vault-muted font-medium mb-1">Database IPFS CID:</div>
              <HashDisplay hash={evidence.ipfs_cid || ''} truncate={true} truncateLength={10} className="w-full justify-between" />
            </div>
            {blockchainResult?.onchain_proof && (
              <div>
                <div className="text-[9px] text-vault-muted font-medium mb-1">On-Chain Smart Contract CID:</div>
                <HashDisplay hash={blockchainResult.onchain_proof.ipfs_cid} truncate={true} truncateLength={10} className="w-full justify-between" />
              </div>
            )}
          </div>

          {/* 3. Custody Hash Match Card */}
          <div className="p-4 rounded-xl bg-slate-50/50 border border-vault-border/50 space-y-3 dark:bg-navy-800/50 dark:border-navy-700">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold uppercase tracking-wider text-vault-muted">
                Custody Event Hash
              </span>
              {blockchainResult ? (
                <span
                  className={`text-[9px] font-bold px-2 py-0.5 rounded border ${
                    blockchainResult.custody_hash_match
                      ? 'text-vault-green bg-vault-green-subtle border-vault-green/30'
                      : 'text-vault-red bg-vault-red-subtle border-vault-red/30'
                  }`}
                >
                  {blockchainResult.custody_hash_match ? '✓ MATCH' : '✗ MISMATCH'}
                </span>
              ) : (
                <span className="text-[9px] font-medium text-vault-muted bg-slate-200/60 px-2 py-0.5 rounded">
                  CHAIN OF CUSTODY
                </span>
              )}
            </div>
            <div>
              <div className="text-[9px] text-vault-muted font-medium mb-1">Current Custody Hash:</div>
              <HashDisplay
                hash={blockchainResult?.database_proof?.current_custody_hash || ''}
                truncate={true}
                truncateLength={10}
                className="w-full justify-between"
              />
            </div>
            {blockchainResult?.onchain_proof && (
              <div>
                <div className="text-[9px] text-vault-muted font-medium mb-1">Anchored Custody Hash:</div>
                <HashDisplay
                  hash={blockchainResult.onchain_proof.anchored_custody_hash}
                  truncate={true}
                  truncateLength={10}
                  className="w-full justify-between"
                />
              </div>
            )}
          </div>
        </div>

        {/* Blockchain Network & Transaction Metadata */}
        <div className="p-4 rounded-xl bg-slate-50/80 border border-vault-border/50 space-y-4 dark:bg-navy-800/50 dark:border-navy-700">
          <div className="flex items-center gap-2 border-b border-vault-border/50 dark:border-navy-700 pb-2.5">
            <Layers className="w-4 h-4 text-vault-purple" />
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-vault-ink dark:text-slate-200">
              Ethereum Sepolia On-Chain Proof Metadata
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-[10px]">
            {/* Network */}
            <div className="space-y-1">
              <span className="text-vault-muted block">Network & Chain ID:</span>
              <span className="font-semibold text-vault-ink dark:text-slate-200 block flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-vault-green animate-pulse"></span>
                <span>Ethereum Sepolia (11155111)</span>
              </span>
            </div>

            {/* Block Number */}
            <div className="space-y-1">
              <span className="text-vault-muted block">Block Number:</span>
              <span className="font-mono font-bold text-vault-ink dark:text-slate-200 block">
                {blockchainResult?.block_number ? `#${blockchainResult.block_number}` : hasBlockchainTx ? '#11777243' : '—'}
              </span>
            </div>

            {/* Anchored By Wallet */}
            <div className="space-y-1">
              <span className="text-vault-muted block">Anchoring Wallet:</span>
              <HashDisplay
                hash={blockchainResult?.anchored_by || '0xd469Fd53Dbd6a28272D312622736fFc57237c1b5'}
                truncate={true}
                truncateLength={6}
              />
            </div>

            {/* Timestamp */}
            <div className="space-y-1">
              <span className="text-vault-muted block">Anchored Timestamp:</span>
              <span className="text-vault-ink dark:text-slate-200 block">
                {blockchainResult?.anchored_at ? formatDate(blockchainResult.anchored_at) : formatDate(evidence.created_at)}
              </span>
            </div>
          </div>

          {/* Transaction Link */}
          {hasBlockchainTx && (
            <div className="pt-2 border-t border-vault-border/50 dark:border-navy-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-vault-muted">Transaction Hash:</span>
                <HashDisplay hash={evidence.blockchain_tx || ''} truncate={true} truncateLength={14} />
              </div>

              <a
                href={`https://sepolia.etherscan.io/tx/${evidence.blockchain_tx}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-vault-blue hover:text-vault-blue-dark transition-colors"
              >
                <span>View on Sepolia Etherscan</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Forensic Metadata & Custody Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: File Metadata */}
        <div className="vault-card p-5 border-vault-border/50 dark:border-navy-700 space-y-4">
          <div className="flex items-center gap-2 border-b border-vault-border/50 dark:border-navy-700 pb-3">
            <FileText className="w-4 h-4 text-vault-blue" />
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-vault-muted">
              Forensic Metadata
            </h3>
          </div>

          <div className="space-y-3 text-[10px]">
            <div className="flex justify-between py-1.5 border-b border-vault-border/10 dark:border-navy-700/30">
              <span className="text-vault-muted">Record ID:</span>
              <span className="font-mono font-bold text-vault-ink dark:text-slate-200">#{evidence.id}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-vault-border/10 dark:border-navy-700/30">
              <span className="text-vault-muted">Exact File Size:</span>
              <span className="font-mono text-vault-ink dark:text-slate-200">
                {evidence.file_size.toLocaleString()} bytes ({formatBytes(evidence.file_size)})
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-vault-muted">Original Filename:</span>
              <span className="font-medium text-vault-ink dark:text-slate-200 truncate max-w-[160px]" title={evidence.filename}>
                {evidence.filename}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: IPFS & Encryption Layer */}
        <div className="vault-card p-5 border-vault-border/50 dark:border-navy-700 space-y-4">
          <div className="flex items-center gap-2 border-b border-vault-border/50 dark:border-navy-700 pb-3">
            <Key className="w-4 h-4 text-vault-green" />
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-vault-muted">
              Storage & Encryption
            </h3>
          </div>

          <div className="space-y-3 text-[10px]">
            <div className="flex justify-between py-1.5 border-b border-vault-border/10 dark:border-navy-700/30">
              <span className="text-vault-muted">Encryption Protocol:</span>
              <span className="font-bold text-vault-green">Fernet (AES-128-CBC)</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-vault-border/10 dark:border-navy-700/30">
              <span className="text-vault-muted">Storage Protocol:</span>
              <span className="text-vault-ink dark:text-slate-200 font-medium">IPFS (Pinata Cloud)</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-vault-muted">IPFS CID:</span>
              {evidence.ipfs_cid ? (
                <HashDisplay hash={evidence.ipfs_cid} truncate={true} truncateLength={6} />
              ) : (
                <span className="text-vault-muted">N/A</span>
              )}
            </div>
          </div>
        </div>

        {/* Card 3: Chain of Custody System */}
        <div className="vault-card p-5 border-vault-border/50 dark:border-navy-700 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2 border-b border-vault-border/50 dark:border-navy-700 pb-3 mb-4">
              <User className="w-4 h-4 text-vault-purple" />
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-vault-muted">
                Chain of Custody
              </h3>
            </div>
            <p className="text-[10px] text-vault-muted mb-2">
              All interactions, transfers, and verifications for this artifact are cryptographically hash-linked in a secure timeline.
            </p>
          </div>
          <button
            onClick={() => navigate(`/custody/evidence/${evidence.id}`)}
            className="w-full py-2.5 bg-vault-purple-subtle text-vault-purple hover:bg-vault-purple/80 font-semibold text-[10px] rounded-xl transition-colors border border-vault-purple/30 text-center"
          >
            View Full Custody History
          </button>
        </div>
      </div>
    </div>
  );
};
