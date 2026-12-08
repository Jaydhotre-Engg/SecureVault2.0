import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  CloudUpload,
} from 'lucide-react';
import { evidenceApi } from '../api/evidence';
import { UploadEvidenceResponse } from '../types';
import { Case } from '../types';
import { casesApi } from '../api/cases';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const UploadEvidencePage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cases, setCases] = useState<Case[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const [isLoadingCases, setIsLoadingCases] = useState(true);
  const [caseLoadError, setCaseLoadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<UploadEvidenceResponse | null>(null);
  const [blockchainStatus, setBlockchainStatus] = useState<
    'PENDING' | 'ANCHORED' | 'FAILED' | 'NOT_ANCHORED' | null
  >(null);
  const [blockchainTx, setBlockchainTx] = useState<string | null>(null);
  const [blockchainError, setBlockchainError] = useState<string | null>(null);
  const [blockchainStatusLoadError, setBlockchainStatusLoadError] = useState<string | null>(null);
  const openCases = cases.filter((caseRecord) => caseRecord.status === 'OPEN');

  useEffect(() => {
    const loadCases = async () => {
      try {
        setCases(await casesApi.list());
        setCaseLoadError(null);
      } catch (err: any) {
        setCaseLoadError(err.response?.data?.detail || err.message || 'Unable to load cases.');
      } finally {
        setIsLoadingCases(false);
      }
    };

    loadCases();
  }, []);

  useEffect(() => {
    const evidenceId = uploadResult?.evidence.id;
    if (!evidenceId || blockchainStatus !== 'PENDING') return;

    let isCurrent = true;
    let timeoutId: number | undefined;
    const pollBlockchainStatus = async () => {
      try {
        const latest = await evidenceApi.getById(evidenceId);
        if (!isCurrent) return;
        const status = latest.blockchain_status || (latest.blockchain_tx ? 'ANCHORED' : 'NOT_ANCHORED');
        setBlockchainStatus(status);
        setBlockchainTx(latest.blockchain_tx || null);
        setBlockchainError(latest.blockchain_error || null);
        setBlockchainStatusLoadError(null);
        if (status === 'PENDING') {
          timeoutId = window.setTimeout(() => void pollBlockchainStatus(), 3000);
        }
      } catch (err: any) {
        if (!isCurrent) return;
        setBlockchainStatusLoadError(
          err.response?.data?.detail || err.message || 'Unable to refresh the blockchain status.'
        );
        timeoutId = window.setTimeout(() => void pollBlockchainStatus(), 3000);
      }
    };

    void pollBlockchainStatus();
    return () => {
      isCurrent = false;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [uploadResult?.evidence.id, blockchainStatus]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setSelectedFile(e.dataTransfer.files[0]);
      setUploadError(null);
      setUploadResult(null);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0]);
      setUploadError(null);
      setUploadResult(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Please choose or drag a file to upload.');
      return;
    }
    if (!selectedCaseId) {
      setUploadError('Select an open case before uploading evidence.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadResult(null);
    setBlockchainStatus(null);
    setBlockchainTx(null);
    setBlockchainError(null);
    setBlockchainStatusLoadError(null);

    try {
      const result = await evidenceApi.upload(selectedCaseId, selectedFile);
      setUploadResult(result);
      setBlockchainStatus(result.evidence.blockchain_status || 'PENDING');
      setBlockchainTx(result.evidence.blockchain_tx || null);
      setBlockchainError(result.evidence.blockchain_error || null);
    } catch (err: any) {
      setUploadError(
        err.response?.data?.detail || err.message || 'Evidence upload and encryption failed.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const resetForm = () => {
    setSelectedFile(null);
    setSelectedCaseId(null);
    setUploadResult(null);
    setUploadError(null);
    setBlockchainStatus(null);
    setBlockchainTx(null);
    setBlockchainError(null);
    setBlockchainStatusLoadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-vault-blue to-vault-blue-dark rounded-2xl p-6 text-white shadow-lg shadow-glow-blue border border-vault-blue/20">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <CloudUpload className="w-24 h-24 text-white" />
        </div>
        <div className="relative z-10">
          <h1 className="text-xl font-bold text-white">Secure Evidence Ingestion</h1>
          <p className="text-xs text-blue-100/80 mt-1">
            Ingest new forensic evidence artifacts into the encrypted vault with automated SHA-256 fingerprinting.
          </p>
        </div>
      </div>

      {uploadResult ? (
        /* Success Card with real returned payload */
        <div className="bg-white rounded-2xl border border-vault-border shadow-xs flex flex-col gap-6 dark:bg-navy-900 dark:border-navy-700">
          <div className="p-6 bg-vault-green-subtle border border-vault-green/30 rounded-xl text-vault-green shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-13 h-13 rounded-full bg-vault-green flex items-center justify-center text-white shadow-sm shadow-glow-emerald">
                <CheckCircle2 className="w-6.5 h-6.5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-vault-ink">
                  Evidence Ingested & Encrypted Successfully
                </h2>
                <p className="text-[10px] text-vault-muted">
                  The artifact has been encrypted with Fernet symmetric cipher and linked to your investigator identity.
                </p>
              </div>
            </div>
          </div>

          {/* Details Table */}
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[10px]">
              <div className="space-y-1">
                <span className="text-vault-muted font-medium uppercase tracking-wider">
                  Assigned Evidence ID
                </span>
                <p className="font-mono font-bold text-vault-ink text-sm">
                  #{uploadResult.evidence.id}
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-vault-muted font-medium uppercase tracking-wider">
                  Artifact Filename
                </span>
                <p className="font-semibold text-vault-ink text-sm truncate max-w-[200px]" title={uploadResult.evidence.filename}>
                  {uploadResult.evidence.filename}
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-vault-muted font-medium uppercase tracking-wider">
                  Raw Ingest Size
                </span>
                <p className="font-mono text-vault-ink text-sm">
                  {uploadResult.evidence.size.toLocaleString()} bytes ({formatBytes(uploadResult.evidence.size)})
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-vault-muted font-medium uppercase tracking-wider">
                  Cipher & Storage Status
                </span>
                <div className="flex items-center gap-2 text-vault-green font-semibold text-sm">
                  <Lock className="w-4 h-4" />
                  <span>Fernet Encrypted at Rest</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-vault-border/50 dark:border-navy-700">
              <span className="text-vault-muted font-medium uppercase tracking-wider block mb-1">
                Calculated SHA-256 Digest
              </span>
              <div className="bg-white p-3 rounded-lg border border-vault-border font-mono text-[10px] text-vault-ink break-all select-all dark:bg-navy-800 dark:text-slate-100 dark:border-navy-700">
                {uploadResult.evidence.sha256}
              </div>
            </div>

            {/* Blockchain Anchoring Status (Phase 4C) */}
            <div className="pt-3 border-t border-vault-border/50 dark:border-navy-700">
              <span className="text-vault-muted font-medium uppercase tracking-wider block mb-1">
                Ethereum Sepolia Blockchain Anchoring
              </span>
              <div className="mt-1">
                {blockchainStatus === 'ANCHORED' ? (
                  <div className="p-3 bg-vault-green-subtle border border-vault-green/30 rounded-xl text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-vault-green">
                      <CheckCircle2 className="w-4 h-4 text-vault-green" />
                      <span>Successfully Anchored on Ethereum Sepolia</span>
                    </div>
                    {blockchainTx && (
                      <p className="font-mono text-[10px] text-vault-green/80 truncate max-w-[260px]">
                        Tx Hash: {blockchainTx}
                      </p>
                    )}
                  </div>
                ) : blockchainStatus === 'FAILED' ? (
                  <div className="p-3 bg-vault-amber-subtle border border-vault-amber/30 rounded-xl text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-vault-amber">
                      <AlertCircle className="w-4 h-4 text-vault-amber" />
                      <span>Blockchain Anchoring Failed (Evidence Ingested Successfully)</span>
                    </div>
                    {blockchainError && (
                      <p className="text-[10px] text-vault-amber/80">{blockchainError}</p>
                    )}
                  </div>
                ) : (
                  <div className="p-3 bg-slate-50 border border-vault-border/30 rounded-xl text-xs text-vault-muted">
                    <span>Blockchain status: {blockchainStatus || 'PENDING'} — awaiting Sepolia confirmation.</span>
                    {blockchainStatusLoadError && (
                      <p role="status" className="mt-1 text-[10px]">{blockchainStatusLoadError} Retrying status check…</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="p-6 border-t border-vault-border/50 dark:border-navy-700 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={resetForm}
              className="btn-ghost"
            >
              Ingest Another File
            </button>
            <Link
              to={`/evidence/${uploadResult.evidence.id}`}
              className="btn-primary"
            >
              <span>Inspect Evidence Record</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        /* Ingestion Form */
        <form onSubmit={handleUploadSubmit} className="space-y-6">
          {uploadError && (
            <div className="p-4 rounded-xl bg-vault-red-subtle border border-vault-red/30 flex items-start gap-3 text-xs text-vault-red">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-vault-red" />
              <div>
                <p className="font-bold">Upload Failed</p>
                <p className="mt-0.5">{uploadError}</p>
              </div>
            </div>
          )}

          <section className="vault-card space-y-4 p-5 md:p-6">
            <div>
              <h2 className="text-sm font-bold text-vault-ink">Choose an open case</h2>
              <p className="mt-1 text-xs text-vault-muted">
                Evidence will be linked to the case you select.
              </p>
            </div>
            <label htmlFor="evidence-case" className="sr-only">Open case</label>
            <select
              id="evidence-case"
              value={selectedCaseId ?? ''}
              onChange={(event) => {
                setSelectedCaseId(event.target.value ? Number(event.target.value) : null);
                setUploadError(null);
              }}
              disabled={isLoadingCases || Boolean(caseLoadError) || openCases.length === 0 || isUploading}
              required
              className="w-full rounded-xl border border-vault-border bg-white px-3 py-3 text-sm text-vault-ink shadow-sm transition focus:border-vault-blue focus:outline-none focus:ring-2 focus:ring-vault-blue/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-vault-muted dark:border-navy-700 dark:bg-navy-800 dark:text-slate-100 dark:disabled:bg-navy-900"
            >
              <option value="">
                {isLoadingCases ? 'Loading open cases...' : 'Select an open case'}
              </option>
              {openCases.map((caseRecord) => (
                <option key={caseRecord.id} value={caseRecord.id}>
                  {caseRecord.case_number} — {caseRecord.case_name}
                </option>
              ))}
            </select>

            {caseLoadError ? (
              <p role="alert" className="text-xs font-medium text-vault-red">
                Unable to load cases: {caseLoadError}
              </p>
            ) : !isLoadingCases && openCases.length === 0 ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-vault-amber/30 bg-vault-amber-subtle p-4 sm:flex-row sm:items-center">
                <p className="text-xs text-vault-ink">
                  There are no open cases. Create a case before uploading evidence.
                </p>
                <Link to="/cases" className="btn-secondary shrink-0">
                  <span>Go to Case Management</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : null}
          </section>

          {/* Interactive Drag & Drop Box */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-200 ${
              isDragging
                ? 'border-vault-blue bg-vault-blue/10 text-vault-blue'
                : selectedFile
                ? 'border-vault-green bg-vault-green/10 text-vault-green'
                : 'border-vault-border bg-slate-50 hover:border-vault-blue/50 hover:bg-vault-blue/5 dark:bg-navy-800/50 dark:border-navy-700'
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              className="hidden"
            />

            <div className="max-w-md mx-auto space-y-4">
              <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center transition-transform duration-300 ${
                selectedFile
                  ? 'bg-vault-green text-white scale-105'
                  : 'bg-blue-50 text-vault-blue'
              }`}>
                {selectedFile ? (
                  <FileText className="w-7 h-7" />
                ) : (
                  <UploadCloud className="w-7 h-7" />
                )}
              </div>

              {selectedFile ? (
                <div className="space-y-1">
                  <p className="text-sm font-bold text-vault-ink truncate max-w-sm mx-auto">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-vault-muted font-mono">
                    {formatBytes(selectedFile.size)} • Click or drop to replace file
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-vault-ink">
                    Drag and drop forensic artifact file here
                  </p>
                  <p className="text-xs text-vault-muted">
                    or <span className="text-vault-blue font-semibold underline">browse from your computer</span>
                  </p>
                  <p className="text-[10px] text-vault-muted pt-2">
                    Accepts all file types (Disk images, logs, memory dumps, PCAP, binaries, documents)
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Security Processing Protocol Note */}
          <div className="bg-slate-50/80 rounded-xl p-4 border border-vault-border/80 space-y-2 text-xs text-vault-muted dark:bg-navy-800/40 dark:border-navy-700/60">
            <div className="flex items-center gap-2 font-bold text-vault-ink dark:text-slate-200">
              <Lock className="w-4 h-4 text-vault-blue" />
              <span>Automated Ingestion Pipeline:</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[10px] leading-relaxed">
              <li>Calculates SHA-256 checksum of original raw bytes for tamper-detection.</li>
              <li>Encrypts byte stream in memory using AES-128 Fernet symmetric key.</li>
              <li>Uploads strictly encrypted payload to Pinata IPFS decentralized storage.</li>
              <li>Attaches chain-of-custody metadata and records an audit log event.</li>
            </ol>
          </div>

          {/* Submit Action */}
          <div className="flex items-center justify-end gap-3">
            {selectedFile && (
              <button
                type="button"
                onClick={resetForm}
                disabled={isUploading}
                className="btn-ghost disabled:opacity-60"
              >
                Clear Selection
              </button>
            )}

            <button
              type="submit"
              disabled={!selectedFile || !selectedCaseId || isLoadingCases || Boolean(caseLoadError) || isUploading}
              className="btn-primary disabled:opacity-60"
            >
              {isUploading ? (
                <>
                  <LoadingSpinner size="sm" />
                  <span>Encrypting & Ingesting...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Encrypt & Ingest Evidence</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
