import type {
  AuditLogEntry,
  AuthUser,
  CertificateRecord,
  DashboardOverview,
  PaginatedResult,
  TrainingAnalytics,
  WorkerInput,
  WorkerRecord,
} from '../types/domain';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:4000/api/v1';

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem('sv_access_token');
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem('sv_access_token', token);
    } else {
      sessionStorage.removeItem('sv_access_token');
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      `Backend API is unreachable at ${API_BASE_URL}. Start the backend service (Phase 8) or verify network settings.`,
      0,
      'API_UNREACHABLE',
    );
  }

  if (!response.ok) {
    let code = `HTTP_${response.status}`;
    let message = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } };
      if (body.error?.code) code = body.error.code;
      if (body.error?.message) message = body.error.message;
    } catch {
      // keep default error text
    }
    if (response.status === 401 && path !== '/auth/login') {
      setStoredToken(null);
      window.dispatchEvent(new CustomEvent('sv:unauthorized'));
    }
    throw new ApiError(message, response.status, code);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const api = {
  checkHealth: () =>
    request<{ status: 'ok'; database?: string; timestamp: string }>('/health'),

  login: (email: string, password: string) =>
    request<{ accessToken: string; expiresIn: number; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () => request<void>('/auth/logout', { method: 'POST' }),

  getOverview: () => request<DashboardOverview>('/dashboard/overview'),

  listWorkers: (params: { q?: string; status?: string; department?: string; page?: number; pageSize?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.status) qs.set('status', params.status);
    if (params.department) qs.set('department', params.department);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    return request<PaginatedResult<WorkerRecord>>(`/workers?${qs.toString()}`);
  },

  createWorker: (input: WorkerInput) =>
    request<WorkerRecord>('/workers', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getWorkerDetail: (workerId: string) =>
    request<{
      worker: WorkerInput & { id: string };
      progress: Array<{ moduleCode: string; moduleTitle: string; deliveryMode: string; status: string; completionPct: number; updatedAt: string }>;
      attempts: Array<{ id: string; moduleCode: string; attemptNumber: number; serverScorePct: number | null; passedServer: boolean; validationStatus: string; completedAt: string | null }>;
      certificates: Array<{ id: string; certificateCode: string; moduleCode: string; assessmentScorePct: number; status: string; issuedAt: string; expiresAt: string }>;
    }>(`/workers/${workerId}`),

  updateWorker: (workerId: string, input: Partial<WorkerInput> & { fullName: string }) =>
    request<WorkerInput & { id: string }>(`/workers/${workerId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  listCertificates: (params: { q?: string; status?: string; page?: number; pageSize?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.status) qs.set('status', params.status);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    return request<PaginatedResult<CertificateRecord>>(`/certificates?${qs.toString()}`);
  },

  revokeCertificate: (certificateId: string, reasonCode: string, reasonDetails?: string) =>
    request<{ status: 'revoked' }>(`/certificates/${certificateId}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reasonCode, reasonDetails }),
    }),

  getTrainingAnalytics: () => request<TrainingAnalytics>('/training/analytics'),

  submitWebAssessment: (input: {
    workerId: string;
    moduleCode: 'FIRE_SAFETY_01' | 'GAS_CONFINED_02';
    localeUsed: 'en' | 'hi' | 'sat';
    rawResponses: Array<{
      questionCode: string;
      optionId?: string;
      optionIds?: string[];
      orderedIds?: string[];
    }>;
  }) =>
    request<{
      evaluation: { scorePct: number; passed: boolean };
      certificate: { certificateCode: string; envelope: string; publicKeySpkiB64: string } | null;
    }>('/assessments/submit', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  listAuditLogs: (params: { action?: string; page?: number }) => {
    const qs = new URLSearchParams();
    if (params.action) qs.set('action', params.action);
    if (params.page) qs.set('page', String(params.page));
    return request<PaginatedResult<AuditLogEntry>>(`/audit-logs?${qs.toString()}`);
  },
};
