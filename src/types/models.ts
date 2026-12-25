export type MailCategory = 'onemli' | 'odev' | 'duyuru' | 'reklam';
export type ItemSource = 'manual' | 'mail' | 'note' | 'campus';

export interface ApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error_code?: string;
  message?: string;
}

export interface Profile {
  id: string;
  full_name: string | null;
  mail_provider: 'google' | 'microsoft' | null;
  mail_sync_enabled: boolean;
  last_mail_sync_at: string | null;
  notifications_enabled: boolean;
}

export interface Course {
  id: string;
  user_id?: string;
  name: string;
  code: string | null;
  instructor: string | null;
  color_hex: string | null;
}

export interface ScheduleItem {
  id: string;
  user_id?: string;
  course_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room: string | null;
  courses?: { name: string; color_hex?: string | null } | null;
}

export interface TaskItem {
  id: string;
  user_id?: string;
  course_id: string | null;
  title: string;
  description: string | null;
  due_at: string | null;
  is_completed: boolean;
  attachment_path: string | null;
  notification_id: string | null;
  source: ItemSource;
  created_at?: string;
}

export interface CalendarEvent {
  id: string;
  user_id?: string;
  title: string;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  notification_id: string | null;
  source: ItemSource;
  created_at?: string;
}

export interface CampusEvent {
  id: string;
  source_id: string;
  external_url: string;
  title: string;
  description: string | null;
  starts_at: string | null;
  source_updated_at: string | null;
  location: string | null;
  fetched_at: string;
}

export interface MailItem {
  id: string;
  user_id?: string;
  account_id?: string | null;
  external_message_id?: string;
  subject: string | null;
  sender: string | null;
  snippet: string | null;
  received_at: string | null;
  category: MailCategory;
  is_read?: boolean;
  converted_task_id?: string | null;
  converted_event_id?: string | null;
  is_mock?: boolean;
  mail_accounts?: Pick<MailAccount, 'label' | 'email' | 'provider'> | null;
}

export type MailProvider = 'gmail' | 'outlook' | 'mock';
export type MailAccountStatus = 'active' | 'needs_reauth' | 'error';

export interface MailAccount {
  id: string;
  user_id: string;
  email: string;
  provider: MailProvider;
  label: string;
  sync_enabled: boolean;
  last_mail_sync_at: string | null;
  status: MailAccountStatus;
  created_at: string;
}

export interface NoteArchive {
  id: string;
  user_id?: string;
  course_id: string | null;
  title: string;
  clean_markdown: string | null;
  clean_html: string | null;
  key_concepts: string[];
  exam_highlights: string[];
  suggested_actions: string[];
  pdf_path: string | null;
  created_at?: string;
}

export interface NotePhoto {
  id: string;
  note_id: string;
  storage_path: string;
  sort_order: number;
}

export type MailConnectionStatus = {
  connected: boolean;
  expired: boolean;
  expiresAt: number | null;
};
