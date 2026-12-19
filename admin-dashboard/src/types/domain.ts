export type Locale = 'en' | 'hi' | 'sat';

export type AdminRoleCode = 'super_admin' | 'org_admin' | 'safety_officer' | 'auditor';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roleCode: AdminRoleCode;
  organizationId: string | null;
}

export interface DashboardOverview {
  totalWorkers: number;
  activeWorkers: number;
  completedTrainings: number;
  pendingTrainings: number;
  passRatePct: number | null;
  expiringCertificates: number;
  revokedCertificates: number;
  monthlyTrend: Array<{
    month: string;
    completions: number;
    passes: number;
    fails: number;
  }>;
}

export type WorkerStatus = 'active' | 'inactive' | 'suspended' | 'archived';

export interface WorkerRecord {
  id: string;
  workerCode: string;
  fullName: string;
  department: string | null;
  siteLocation: string | null;
  jobRole: string | null;
  preferredLocale: Locale;
  employmentStatus: WorkerStatus;
  completedModulesCount: number;
  pendingAssessmentsCount: number;
  lastActivityAt: string | null;
}

export interface WorkerInput {
  workerCode: string;
  fullName: string;
  department?: string;
  siteLocation?: string;
  jobRole?: string;
  preferredLocale: Locale;
  employmentStatus: WorkerStatus;
}

export type CertificateStatus =
  | 'active'
  | 'pending_verification'
  | 'expired'
  | 'revoked'
  | 'superseded';

export interface CertificateRecord {
  id: string;
  certificateCode: string;
  workerCode: string;
  workerName: string;
  orgName: string;
  moduleCode: string;
  moduleTitle: string;
  assessmentScorePct: number;
  localeIssued: Locale;
  issuedAt: string;
  expiresAt: string;
  signatureAlgorithm: 'ES256' | 'Ed25519';
  issuanceOrigin: 'offline_device' | 'online_server';
  status: CertificateStatus;
}

export interface AuditLogEntry {
  id: string;
  actorType: 'user' | 'device' | 'system';
  actorLabel: string;
  action: string;
  targetType: string;
  targetId: string | null;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface TrainingAnalytics {
  completionRatePct: number | null;
  passCount: number;
  failCount: number;
  byModule: Array<{
    moduleCode: string;
    moduleTitle: string;
    completed: number;
    inProgress: number;
    avgScorePct: number | null;
  }>;
  competencyGaps: Array<{
    competency: 'hazard_recognition' | 'ppe_selection' | 'procedure_sequencing';
    accuracyPct: number;
  }>;
  certificateExpiryBuckets: Array<{
    bucket: string;
    count: number;
  }>;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ModuleReference {
  code: 'FIRE_SAFETY_01' | 'GAS_CONFINED_02';
  moduleNumber: number;
  slug: string;
  estimatedMinutes: number;
  difficulty: 'standard' | 'advanced';
  passingScorePct: number;
  validityDays: number;
  status: 'under_review' | 'published';
  title: Record<Locale, string>;
  summary: Record<Locale, string>;
  objectives: string[];
  criticalSafetyRules: string[];
  translationGate: Array<{
    locale: Locale;
    scriptName: string;
    fontName: string;
    status: 'approved' | 'pending_review';
  }>;
}

export interface CertificateEnvelopePayload {
  ver: number;
  alg: 'ES256' | 'Ed25519';
  kid: string;
  cid: string;
  wid: string;
  wnm: string;
  org: string;
  iss: string;
  mod: string;
  scr: number;
  loc: Locale;
  iat: string;
  exp: string;
  ori: 'offline_device' | 'online_server';
}

export interface VerificationOutcome {
  state:
    | 'INVALID_FORMAT'
    | 'INVALID_PAYLOAD'
    | 'UNSUPPORTED_ALGORITHM'
    | 'VALID_SIGNATURE'
    | 'INVALID_SIGNATURE'
    | 'EXPIRED'
    | 'KEY_REQUIRED';
  message: string;
  payload?: CertificateEnvelopePayload;
  signatureLengthBytes?: number;
  checkedAt: string;
}
