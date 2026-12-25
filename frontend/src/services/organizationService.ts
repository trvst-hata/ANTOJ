import { apiRequest } from '@/services/api';
import type { ContestSummary } from '@/types/contest';
import type {
  CourseCreatePayload,
  CourseDetailItem,
  CourseLessonItem,
  CourseListResponse,
  LessonCreatePayload,
  OrgContestCreatePayload,
  OrgProblemCreatePayload,
  OrgProblemItem,
  OrgSetterRequestCreatePayload,
  OrgSetterRequestItem,
  OrgSetterRequestReviewPayload,
  OrgTestCaseCreatePayload,
  OrganizationCreatePayload,
  OrganizationDetailResponse,
  OrganizationListResponse,
  OrganizationMembershipResponse,
  OrganizationSummary,
  QuizAttemptHistoryItem,
  QuizAttemptResultResponse,
  QuizAttemptSubmitPayload,
  QuizCreatePayload,
  QuizDetailResponse,
  QuizListResponse,
  QuizSummaryItem,
} from '@/types/organization';

export interface ListOrgsParams {
  search?: string;
  onlyMine?: boolean;
}

export async function listOrgs(
  params: ListOrgsParams = {},
  signal?: AbortSignal,
): Promise<OrganizationListResponse> {
  const qs = new URLSearchParams();
  if (params.search && params.search.trim()) {
    qs.set('search', params.search.trim());
  }
  if (params.onlyMine) {
    qs.set('only_mine', 'true');
  }
  const query = qs.toString();
  return apiRequest<OrganizationListResponse>(`/api/orgs${query ? `?${query}` : ''}`, { signal });
}

export async function createOrg(
  payload: OrganizationCreatePayload,
): Promise<OrganizationSummary> {
  return apiRequest<OrganizationSummary, OrganizationCreatePayload>('/api/orgs', {
    method: 'POST',
    body: payload,
  });
}

export async function getOrgDetail(
  orgId: number,
  signal?: AbortSignal,
): Promise<OrganizationDetailResponse> {
  return apiRequest<OrganizationDetailResponse>(`/api/orgs/${orgId}`, { signal });
}

export async function joinOrg(orgId: number): Promise<OrganizationMembershipResponse> {
  return apiRequest<OrganizationMembershipResponse>(`/api/orgs/${orgId}/join`, {
    method: 'POST',
  });
}

export async function leaveOrg(orgId: number): Promise<OrganizationMembershipResponse> {
  return apiRequest<OrganizationMembershipResponse>(`/api/orgs/${orgId}/leave`, {
    method: 'POST',
  });
}

export async function createCourse(
  orgId: number,
  payload: CourseCreatePayload,
): Promise<CourseDetailItem> {
  return apiRequest<CourseDetailItem, CourseCreatePayload>(`/api/orgs/${orgId}/courses`, {
    method: 'POST',
    body: payload,
  });
}

export async function deleteCourse(
  orgId: number,
  courseId: number,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/orgs/${orgId}/courses/${courseId}`, {
    method: 'DELETE',
  });
}

export async function createLesson(
  orgId: number,
  courseId: number,
  payload: LessonCreatePayload,
): Promise<CourseLessonItem> {
  return apiRequest<CourseLessonItem, LessonCreatePayload>(
    `/api/orgs/${orgId}/courses/${courseId}/lessons`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function createQuiz(
  orgId: number,
  payload: QuizCreatePayload,
): Promise<QuizSummaryItem> {
  return apiRequest<QuizSummaryItem, QuizCreatePayload>(`/api/orgs/${orgId}/quizzes`, {
    method: 'POST',
    body: payload,
  });
}

export async function getQuizDetail(
  orgId: number,
  quizId: number,
  signal?: AbortSignal,
): Promise<QuizDetailResponse> {
  return apiRequest<QuizDetailResponse>(`/api/orgs/${orgId}/quizzes/${quizId}`, { signal });
}

export async function submitQuizAttempt(
  orgId: number,
  quizId: number,
  payload: QuizAttemptSubmitPayload,
): Promise<QuizAttemptResultResponse> {
  return apiRequest<QuizAttemptResultResponse, QuizAttemptSubmitPayload>(
    `/api/orgs/${orgId}/quizzes/${quizId}/attempts`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function listQuizAttempts(
  orgId: number,
  quizId: number,
  signal?: AbortSignal,
): Promise<QuizAttemptHistoryItem[]> {
  return apiRequest<QuizAttemptHistoryItem[]>(
    `/api/orgs/${orgId}/quizzes/${quizId}/attempts`,
    { signal },
  );
}

export async function createOrgProblem(
  orgId: number,
  payload: OrgProblemCreatePayload,
): Promise<OrgProblemItem> {
  return apiRequest<OrgProblemItem, OrgProblemCreatePayload>(
    `/api/orgs/${orgId}/problems`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function addOrgProblemTestcase(
  orgId: number,
  problemId: number,
  payload: OrgTestCaseCreatePayload,
): Promise<OrgProblemItem> {
  return apiRequest<OrgProblemItem, OrgTestCaseCreatePayload>(
    `/api/orgs/${orgId}/problems/${problemId}/testcases`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function deleteOrgProblem(
  orgId: number,
  problemId: number,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/orgs/${orgId}/problems/${problemId}`, {
    method: 'DELETE',
  });
}

export async function createOrgContest(
  orgId: number,
  payload: OrgContestCreatePayload,
): Promise<ContestSummary> {
  return apiRequest<ContestSummary, OrgContestCreatePayload>(
    `/api/orgs/${orgId}/contests`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function deleteOrgContest(
  orgId: number,
  contestId: number,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/orgs/${orgId}/contests/${contestId}`, {
    method: 'DELETE',
  });
}

// --- Internal Setter Applications ---

export async function createSetterRequest(
  orgId: number,
  payload: OrgSetterRequestCreatePayload,
): Promise<OrgSetterRequestItem> {
  return apiRequest<OrgSetterRequestItem, OrgSetterRequestCreatePayload>(
    `/api/orgs/${orgId}/setter-requests`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function reviewSetterRequest(
  orgId: number,
  requestId: number,
  payload: OrgSetterRequestReviewPayload,
): Promise<OrgSetterRequestItem> {
  return apiRequest<OrgSetterRequestItem, OrgSetterRequestReviewPayload>(
    `/api/orgs/${orgId}/setter-requests/${requestId}/review`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

// --- Standalone Courses & Quizzes (/api/courses, /api/quizzes) ---

export async function listAllCourses(
  signal?: AbortSignal,
): Promise<CourseListResponse> {
  return apiRequest<CourseListResponse>('/api/courses', { signal });
}

export async function createStandaloneCourse(
  payload: CourseCreatePayload,
): Promise<CourseDetailItem> {
  return apiRequest<CourseDetailItem, CourseCreatePayload>('/api/courses', {
    method: 'POST',
    body: payload,
  });
}

export async function deleteStandaloneCourse(
  courseId: number,
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/courses/${courseId}`, {
    method: 'DELETE',
  });
}

export async function createStandaloneLesson(
  courseId: number,
  payload: LessonCreatePayload,
): Promise<CourseLessonItem> {
  return apiRequest<CourseLessonItem, LessonCreatePayload>(
    `/api/courses/${courseId}/lessons`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function listAllQuizzes(
  signal?: AbortSignal,
): Promise<QuizListResponse> {
  return apiRequest<QuizListResponse>('/api/quizzes', { signal });
}

export async function createStandaloneQuiz(
  payload: QuizCreatePayload,
): Promise<QuizSummaryItem> {
  return apiRequest<QuizSummaryItem, QuizCreatePayload>('/api/quizzes', {
    method: 'POST',
    body: payload,
  });
}

export async function getStandaloneQuizDetail(
  quizId: number,
  signal?: AbortSignal,
): Promise<QuizDetailResponse> {
  return apiRequest<QuizDetailResponse>(`/api/quizzes/${quizId}`, { signal });
}

export async function submitStandaloneQuizAttempt(
  quizId: number,
  payload: QuizAttemptSubmitPayload,
): Promise<QuizAttemptResultResponse> {
  return apiRequest<QuizAttemptResultResponse, QuizAttemptSubmitPayload>(
    `/api/quizzes/${quizId}/attempts`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function listStandaloneQuizAttempts(
  quizId: number,
  signal?: AbortSignal,
): Promise<QuizAttemptHistoryItem[]> {
  return apiRequest<QuizAttemptHistoryItem[]>(
    `/api/quizzes/${quizId}/attempts`,
    { signal },
  );
}
