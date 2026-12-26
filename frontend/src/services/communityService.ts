import { apiRequest } from '@/services/api';
import type {
  AnnouncementCommentItem,
  AnnouncementCreatePayload,
  AnnouncementItem,
  AnnouncementLikeToggleResponse,
  AnnouncementListResponse,
  ProposalCreatePayload,
  ProposalItem,
  ProposalListResponse,
  ProposalType,
  ReportCreatePayload,
  ReportItem,
  ReportListResponse,
  ReportStatus,
  ReportType,
} from '@/types/community';

export async function fetchAnnouncements(
  signal?: AbortSignal,
): Promise<AnnouncementListResponse> {
  return apiRequest<AnnouncementListResponse>('/api/announcements', { signal });
}

export async function createAnnouncement(
  payload: AnnouncementCreatePayload,
): Promise<AnnouncementItem> {
  return apiRequest<AnnouncementItem, AnnouncementCreatePayload>('/api/announcements', {
    method: 'POST',
    body: payload,
  });
}

export async function deleteAnnouncement(id: number): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/announcements/${id}`, {
    method: 'DELETE',
  });
}

export async function toggleAnnouncementLike(
  id: number,
): Promise<AnnouncementLikeToggleResponse> {
  return apiRequest<AnnouncementLikeToggleResponse>(`/api/announcements/${id}/like`, {
    method: 'POST',
  });
}

export async function fetchAnnouncementComments(
  id: number,
): Promise<AnnouncementCommentItem[]> {
  return apiRequest<AnnouncementCommentItem[]>(`/api/announcements/${id}/comments`);
}

export async function createAnnouncementComment(
  id: number,
  content: string,
): Promise<AnnouncementCommentItem> {
  return apiRequest<AnnouncementCommentItem, { content: string }>(
    `/api/announcements/${id}/comments`,
    {
      method: 'POST',
      body: { content },
    },
  );
}

export async function fetchProposals(
  type?: ProposalType | 'ALL',
  signal?: AbortSignal,
): Promise<ProposalListResponse> {
  const query = type && type !== 'ALL' ? `?type=${encodeURIComponent(type)}` : '';
  return apiRequest<ProposalListResponse>(`/api/proposals${query}`, { signal });
}

export async function createProposal(
  payload: ProposalCreatePayload,
): Promise<ProposalItem> {
  return apiRequest<ProposalItem, ProposalCreatePayload>('/api/proposals', {
    method: 'POST',
    body: payload,
  });
}

export async function reviewProposal(
  id: number,
  action: 'APPROVE' | 'REJECT',
  reviewNote?: string,
): Promise<ProposalItem> {
  return apiRequest<ProposalItem, { action: 'APPROVE' | 'REJECT'; review_note?: string }>(
    `/api/proposals/${id}/review`,
    {
      method: 'POST',
      body: { action, review_note: reviewNote?.trim() || undefined },
    },
  );
}

export async function fetchReports(
  type?: ReportType | 'ALL',
  signal?: AbortSignal,
): Promise<ReportListResponse> {
  const query = type && type !== 'ALL' ? `?type=${encodeURIComponent(type)}` : '';
  return apiRequest<ReportListResponse>(`/api/reports${query}`, { signal });
}

export async function createReport(
  payload: ReportCreatePayload,
): Promise<ReportItem> {
  return apiRequest<ReportItem, ReportCreatePayload>('/api/reports', {
    method: 'POST',
    body: payload,
  });
}

export async function updateReportStatus(
  id: number,
  status: ReportStatus,
  adminNote?: string,
): Promise<ReportItem> {
  return apiRequest<ReportItem, { status: ReportStatus; admin_note?: string }>(
    `/api/reports/${id}`,
    {
      method: 'PATCH',
      body: { status, admin_note: adminNote?.trim() || undefined },
    },
  );
}
