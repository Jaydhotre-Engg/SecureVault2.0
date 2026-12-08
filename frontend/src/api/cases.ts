import { apiClient } from './client';
import {
  Case,
  CaseAccessDecisionRequest,
  CaseAccessRequest,
  CaseAccessStatus,
  CreateCaseRequest,
  Evidence,
  UpdateCaseRequest,
} from '../types';

export const casesApi = {

  list: async (): Promise<Case[]> => {
    const response = await apiClient.get<Case[]>('/cases');
    return response.data;
  },

  getEvidence: async (id: number): Promise<Evidence[]> => {
    const response = await apiClient.get<Evidence[]>(`/cases/${id}/evidence`);
    return response.data;
  },

  getAccessStatus: async (id: number): Promise<CaseAccessStatus> => {
    const response = await apiClient.get<CaseAccessStatus>(`/cases/${id}/access-status`);
    return response.data;
  },

  requestAccess: async (id: number, reason: string): Promise<CaseAccessRequest> => {
    const response = await apiClient.post<CaseAccessRequest>(`/cases/${id}/access-requests`, { reason });
    return response.data;
  },

  listPendingAccessRequests: async (): Promise<CaseAccessRequest[]> => {
    const response = await apiClient.get<CaseAccessRequest[]>('/cases/access-requests/pending');
    return response.data;
  },

  decideAccessRequest: async (
    requestId: number,
    decision: CaseAccessDecisionRequest
  ): Promise<CaseAccessRequest> => {
    const response = await apiClient.post<CaseAccessRequest>(
      `/cases/access-requests/${requestId}/decision`,
      decision
    );
    return response.data;
  },

  getById: async (id: number): Promise<Case> => {
    const response = await apiClient.get<Case>(`/cases/${id}`);
    return response.data;
  },

  create: async (
    data: CreateCaseRequest
  ): Promise<Case> => {
    const response = await apiClient.post<Case>(
      '/cases',
      data
    );

    return response.data;
  },

  update: async (
    id: number,
    data: UpdateCaseRequest
  ): Promise<Case> => {
    const response = await apiClient.patch<Case>(
      `/cases/${id}`,
      data
    );

    return response.data;
  },
};