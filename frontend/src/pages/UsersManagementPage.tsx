import React, { useState, useEffect, useMemo } from 'react';
import {
  UserX,
  UserCheck,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import { usersApi } from '../api/users';
import { authApi, getAuthErrorMessage } from '../api/auth';
import { User } from '../types';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/common/StatusBadge';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const UsersManagementPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [showCreateInvestigatorForm, setShowCreateInvestigatorForm] = useState(false);
  const [createUsername, setCreateUsername] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Modal State
  const [targetUser, setTargetUser] = useState<User | null>(null);
  const [modalAction, setModalAction] = useState<'deactivate' | 'reactivate' | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const fetchUsers = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await usersApi.list();
      setUsers(data);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to fetch user directory');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateInvestigator = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setIsCreating(true);

    try {
      const newUser = await authApi.register({
        username: createUsername.trim(),
        email: createEmail.trim(),
        password: createPassword,
      });

      setUsers((prevUsers) => [newUser, ...prevUsers]);
      setCreateUsername('');
      setCreateEmail('');
      setCreatePassword('');
      setShowCreateInvestigatorForm(false);
      setSuccessMsg(`Investigator '${newUser.username}' created successfully.`);
    } catch (err: unknown) {
      setError(getAuthErrorMessage(err, 'Failed to create investigator.'));
    } finally {
      setIsCreating(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!targetUser || !modalAction) return;

    setIsProcessing(true);
    setError(null);
    setSuccessMsg(null);

    try {
      if (modalAction === 'deactivate') {
        const updated = await usersApi.deactivate(targetUser.id);
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        setSuccessMsg(`User '${targetUser.username}' has been deactivated.`);
      } else {
        const updated = await usersApi.reactivate(targetUser.id);
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        setSuccessMsg(`User '${targetUser.username}' has been reactivated.`);
      }
      setTargetUser(null);
      setModalAction(null);
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to update user status.');
      setTargetUser(null);
      setModalAction(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.id.toString().includes(searchTerm);

      const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;

      return matchesSearch && matchesRole;
    });
  }, [users, searchTerm, roleFilter]);

  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.is_active).length;
  const adminCount = users.filter((u) => u.role === 'ADMIN').length;
  const investigatorCount = users.filter((u) => u.role === 'INVESTIGATOR').length;

  const formatDate = (isoString?: string) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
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
              <UserCheck className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-vault-ink sm:text-xl">User Access Management</h1>
            <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase text-violet-700">
              Admin Only
            </span>
          </div>
          <p className="mt-2 text-sm text-vault-muted">
            Manage investigator accounts, active directory status, and authentication access.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <button
            onClick={() => setShowCreateInvestigatorForm(!showCreateInvestigatorForm)}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span>New Investigator</span>
          </button>
          <button
            onClick={fetchUsers}
            className="btn-secondary"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Users</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-sm font-medium text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {showCreateInvestigatorForm && (
        <form
          onSubmit={handleCreateInvestigator}
          className="vault-card space-y-4 p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Create Investigator</h2>
              <p className="text-xs text-slate-500 mt-1">
                A new account will be created with the INVESTIGATOR role.
              </p>
            </div>
            <StatusBadge status="INVESTIGATOR" size="sm" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="investigator-username">
              Username
            </label>
            <input
              id="investigator-username"
              type="text"
              required
              minLength={3}
              maxLength={50}
              pattern="[a-zA-Z0-9_.\x2D]+"
              value={createUsername}
              onChange={(e) => setCreateUsername(e.target.value)}
              placeholder="e.g. investigator_doe"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="investigator-email">
              Official Email Address
            </label>
            <input
              id="investigator-email"
              type="email"
              required
              minLength={5}
              maxLength={100}
              value={createEmail}
              onChange={(e) => setCreateEmail(e.target.value)}
              placeholder="investigator@agency.gov"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="investigator-password">
              Password
            </label>
            <input
              id="investigator-password"
              type="password"
              required
              minLength={8}
              maxLength={72}
              value={createPassword}
              onChange={(e) => setCreatePassword(e.target.value)}
              placeholder="8-72 characters"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={isCreating}
            className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-sm hover:shadow focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-all disabled:opacity-60 flex items-center justify-center gap-2 text-sm"
          >
            {isCreating ? (
              <LoadingSpinner size="sm" />
            ) : (
              'Create Investigator'
            )}
          </button>
        </form>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="vault-card p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Accounts</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{totalUsers}</p>
        </div>

        <div className="vault-card p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Users</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{activeUsers}</p>
        </div>

        <div className="vault-card p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Investigators</p>
          <p className="text-2xl font-extrabold text-blue-600 mt-1">{investigatorCount}</p>
        </div>

        <div className="vault-card p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Administrators</p>
          <p className="text-2xl font-extrabold text-purple-600 mt-1">{adminCount}</p>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="vault-card flex flex-col items-stretch justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-80">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by username, email, ID..."
            className="w-full rounded-xl border border-vault-border bg-white py-2.5 pl-9 pr-3 text-sm text-vault-ink"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-vault-border bg-slate-50/70 p-1 text-xs">
          {['ALL', 'ADMIN', 'INVESTIGATOR'].map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1 rounded-md font-semibold transition-all ${
                roleFilter === r
                  ? 'bg-white text-vault-ink shadow-card'
                  : 'text-vault-muted hover:text-vault-ink'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* User Table */}
      <div className="vault-card overflow-hidden">
        {isLoading ? (
          <div className="py-20 flex justify-center">
            <LoadingSpinner size="lg" label="Loading user directory..." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-vault-border/60 bg-slate-50/40 font-semibold text-vault-muted">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Email Address</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Created At</th>
                  <th className="px-5 py-3.5 text-right">Access Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vault-border/50">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="table-row">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs uppercase">
                          {u.username[0]}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{u.username}</span>
                            {u.id === currentUser?.id && (
                              <span className="text-[10px] text-blue-600 bg-blue-50 px-1.5 py-0.2 rounded font-semibold">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400 font-mono">User ID #{u.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-slate-600 font-medium">
                      {u.email}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={u.role} size="sm" />
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge
                        status={u.is_active ? 'ACTIVE' : 'INACTIVE'}
                        size="sm"
                      />
                    </td>
                    <td className="px-5 py-4 text-slate-500 whitespace-nowrap">
                      {formatDate(u.created_at)}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      {u.is_active ? (
                        <button
                          onClick={() => {
                            setTargetUser(u);
                            setModalAction('deactivate');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs transition-colors"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Deactivate</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setTargetUser(u);
                            setModalAction('reactivate');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs transition-colors"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Reactivate</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-sm text-vault-muted">
                      No accounts match the current search and role filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={!!targetUser && !!modalAction}
        title={
          modalAction === 'deactivate'
            ? `Deactivate User '${targetUser?.username}'`
            : `Reactivate User '${targetUser?.username}'`
        }
        message={
          modalAction === 'deactivate'
            ? `Are you sure you want to deactivate ${targetUser?.username}? This user will be immediately barred from logging in or making API requests.`
            : `Are you sure you want to restore access for ${targetUser?.username}? They will be able to log in again.`
        }
        confirmText={modalAction === 'deactivate' ? 'Yes, Deactivate' : 'Yes, Reactivate'}
        confirmVariant={modalAction === 'deactivate' ? 'danger' : 'primary'}
        isLoading={isProcessing}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          setTargetUser(null);
          setModalAction(null);
        }}
      />
    </div>
  );
};
