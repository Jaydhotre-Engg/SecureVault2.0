import axios from 'axios';
import { apiClient } from './client';
import { User, TokenResponse } from '../types';

export interface LoginPayload {
  username: string; // can be username or email
  password: string;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
}

export const getAuthErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const detail: unknown = error.response?.data?.detail;
    if (typeof detail === 'string') return detail;

    if (Array.isArray(detail)) {
      const messages = detail.flatMap((item): string[] => {
        if (typeof item === 'string') return [item];
        if (typeof item === 'object' && item !== null && 'msg' in item && typeof item.msg === 'string') {
          return [item.msg];
        }
        return [];
      });
      if (messages.length) return messages.join(' ');
    }

    return error.message || fallback;
  }

  return error instanceof Error ? error.message : fallback;
};

export const authApi = {
  login: async (payload: LoginPayload): Promise<TokenResponse> => {
    const response = await apiClient.post<TokenResponse>('/auth/login', payload);
    return response.data;
  },

  register: async (payload: RegisterPayload): Promise<User> => {
    const response = await apiClient.post<User>('/auth/register', payload);
    return response.data;
  },

  getMe: async (): Promise<User> => {
    const response = await apiClient.get<User>('/auth/me');
    return response.data;
  },
};
