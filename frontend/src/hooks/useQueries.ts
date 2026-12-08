import { useQuery, useMutation, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { evidenceApi } from '../api/evidence';
import { casesApi } from '../api/cases';
import { custodyApi } from '../api/custody';
import { auditApi } from '../api/audit';
import { usersApi } from '../api/users';
import type { Evidence, Case, AuditLog, User } from '../types';

// Query keys — centralised so invalidation stays consistent across pages
export const queryKeys = {
  evidence: ['evidence'] as const,
  evidenceList: ['evidence', 'list'] as const,
  evidenceDetail: (id: number) => ['evidence', 'detail', id] as const,
  cases: ['cases'] as const,
  casesList: ['cases', 'list'] as const,
  caseDetail: (id: number) => ['cases', 'detail', id] as const,
  caseAccess: (id: number) => ['cases', 'access', id] as const,
  custody: (id: number) => ['custody', id] as const,
  audit: ['audit'] as const,
  auditLogs: ['audit', 'logs'] as const,
  users: ['users'] as const,
  usersList: ['users', 'list'] as const,
};

// --- Evidence ---

export function useEvidenceList(
  options?: Omit<UseQueryOptions<Evidence[]>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.evidenceList,
    queryFn: () => evidenceApi.list(),
    staleTime: 2 * 60 * 1000,
    ...options,
  });
}

export function useEvidenceDetail(
  id: number | undefined,
  options?: Omit<UseQueryOptions<Evidence>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.evidenceDetail(id!),
    queryFn: () => evidenceApi.getById(id!),
    enabled: !!id,
    staleTime: 2 * 60 * 1000,
    ...options,
  });
}

// --- Cases ---

export function useCasesList(
  options?: Omit<UseQueryOptions<Case[]>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.casesList,
    queryFn: () => casesApi.list(),
    staleTime: 2 * 60 * 1000,
    ...options,
  });
}

export function useCaseDetail(
  id: number | undefined,
  options?: Omit<UseQueryOptions<Case>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.caseDetail(id!),
    queryFn: () => casesApi.getById(id!),
    enabled: !!id,
    staleTime: 2 * 60 * 1000,
    ...options,
  });
}

// --- Custody ---

export function useCustodyEvents(
  evidenceId: number | undefined,
  options?: Omit<UseQueryOptions<any[]>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.custody(evidenceId!),
    queryFn: () => custodyApi.getEvents(evidenceId!),
    enabled: !!evidenceId,
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

// --- Audit ---

export function useAuditLogs(
  options?: Omit<UseQueryOptions<AuditLog[]>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.auditLogs,
    queryFn: () => auditApi.getLogs(150),
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

// --- Users ---

export function useUsersList(
  options?: Omit<UseQueryOptions<User[]>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: queryKeys.usersList,
    queryFn: () => usersApi.list(),
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

// --- Mutations ---

export function useCreateCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: casesApi.create,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.casesList }),
  });
}

export function useUpdateCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; data: any }) => casesApi.update(vars.id, vars.data),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: queryKeys.caseDetail(vars.id) });
      qc.invalidateQueries({ queryKey: queryKeys.casesList });
    },
  });
}

export function useDeactivateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: usersApi.deactivate,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.usersList }),
  });
}

export function useReactivateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: usersApi.reactivate,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.usersList }),
  });
}

