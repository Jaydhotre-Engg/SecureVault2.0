import { apiClient } from './client';

export interface Notification {
  id: number;
  recipient_id: number;
  title: string;
  message: string;
  notification_type: string;
  related_evidence_id?: number | null;
  related_custody_event_id?: number | null;
  related_case_id?: number | null;
  is_read: boolean;
  created_at: string;
}

export const getNotifications = async (): Promise<Notification[]> => {
  const response = await apiClient.get<Notification[]>('/notifications');
  return response.data;
};

export const getUnreadCount = async (): Promise<{ unread_count: number }> => {
  const response = await apiClient.get<{ unread_count: number }>('/notifications/unread-count');
  return response.data;
};

export const markNotificationRead = async (id: number): Promise<Notification> => {
  const response = await apiClient.patch<Notification>(`/notifications/${id}/read`, { is_read: true });
  return response.data;
};

export const markAllNotificationsRead = async (): Promise<{ message: string; updated_count: number }> => {
  const response = await apiClient.post<{ message: string; updated_count: number }>('/notifications/mark-all-read');
  return response.data;
};
