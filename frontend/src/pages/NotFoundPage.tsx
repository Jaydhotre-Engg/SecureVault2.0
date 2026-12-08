import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="flex min-h-screen items-center justify-center p-6 text-center">
      <div className="vault-card w-full max-w-md space-y-4 p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
          <ShieldAlert className="h-7 w-7" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-vault-ink">Page not found</h1>
        <p className="text-sm leading-relaxed text-vault-muted">
          This page isn’t available. Return to your SecureVault workspace.
        </p>

        <div className="pt-2">
          <Link
            to="/dashboard"
            className="btn-primary"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Forensic Dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
