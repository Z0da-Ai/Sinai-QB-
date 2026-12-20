export type UserRoleCode =
  | 'super_admin'
  | 'platform_admin'
  | 'academic_manager'
  | 'qbank_manager'
  | 'support_staff'
  | 'student';

export type ProductCode = 'academic_planner' | 'question_bank' | 'academic_bundle';
export type FeatureKey = 'planner' | 'question_bank';
export type SubscriptionStatus = 'pending' | 'active' | 'expired' | 'suspended' | 'refunded' | 'cancelled';
export type PaymentStatus = 'pending_verification' | 'paid' | 'rejected' | 'refunded';
export type PaymentProvider = 'manual_vodafone_cash' | 'manual_instapay' | 'bank_transfer' | 'paymob_gateway';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type Locale = 'en' | 'ar';
export type TaskType = 'lecture' | 'practical' | 'review' | 'exam';
export type ExamMode = 'practice' | 'mock' | 'timed';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  facultyId?: string;
  cohortId?: string;
  academicYear?: number;
  studentCode?: string;
  preferredLocale: Locale;
  accountStatus: 'active' | 'suspended' | 'review_required';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserRoleDoc {
  uid: string;
  email?: string;
  role: UserRoleCode;
  assignedBy: string;
  updatedAt?: unknown;
}

export interface Faculty {
  id: string;
  code: string;
  universityName: string;
  nameEn: string;
  nameAr: string;
  isActive: boolean;
}

export interface Cohort {
  id: string;
  facultyId: string;
  yearNumber: number;
  labelEn: string;
  labelAr: string;
  semesterLabelEn: string;
  semesterLabelAr: string;
  isActive: boolean;
}

export interface ModuleItem {
  id: string;
  facultyId: string;
  cohortId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  accentColor: string;
  examDate: string; // YYYY-MM-DD
  sortOrder: number;
}

export interface Product {
  id: string;
  code: ProductCode;
  planId?: string;
  moduleIds?: string[];
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  priceEgp: number;
  compareAtEgp?: number;
  durationDays: number;
  grantsPlanner: boolean;
  grantsQBank: boolean;
  isActive: boolean;
}

export interface RichQBankOption {
  l: string;
  t: string;
}

export interface RichQBankQuestion {
  id: number;
  type: 'mcq' | 'meq';
  q: string;
  o?: RichQBankOption[];
  a?: string;
  e?: string;
  ans?: string;
  sec: string;
  src?: string;
  img?: string;
  ospe?: boolean;
}

export interface OfficialQBankModuleMeta {
  id: string;
  code: 'RES' | 'BLL' | 'CVS' | 'BBS1' | 'BBS2' | 'PEC' | 'IC' | 'COMP' | 'PROJ';
  year: 1 | 2;
  kind?: 'module' | 'subject';
  nameAr: string;
  nameEn: string;
  shortDescAr: string;
  shortDescEn: string;
  accentColor: string;
  isAvailable: boolean;
  dataUrl?: string;
  standaloneProductId?: string;
  defaultPriceEgp: number;
  totalCount: number;
  mcqCount: number;
  meqCount: number;
  ospeCount?: number;
  previewSections: string[];
}

export interface SrsCardState {
  e: number; // ease factor
  i: number; // interval in days
  r: number; // repetition streak
  l: number; // lapses
  due: number; // timestamp ms
}

export interface AcademicPlan {
  id: string;
  facultyId: string;
  cohortId: string;
  titleEn: string;
  titleAr: string;
  versionNumber: number;
  status: 'draft' | 'published' | 'archived';
  publishedBy: string;
  updatedAt?: unknown;
}

export interface PlanVersion {
  id: string;
  planId: string;
  versionNumber: number;
  changelogNote: string;
  publishedBy: string;
  taskCount: number;
  publishedAt?: unknown;
}

export interface PlanDay {
  id: string;
  planId: string;
  studyDate: string; // YYYY-MM-DD
  labelEn: string;
  labelAr: string;
  isExamDay: boolean;
  examTitleEn?: string;
  examTitleAr?: string;
  moduleId?: string;
}

export interface PlanTask {
  id: string;
  planId: string;
  planDayId: string;
  moduleId: string;
  stableTaskKey: string;
  studyDate: string; // YYYY-MM-DD
  titleEn: string;
  titleAr: string;
  taskType: TaskType;
  estimatedMinutes: number;
  versionIntroduced: number;
  isArchived: boolean;
}

export interface StudentPlanProgress {
  id: string;
  userId: string;
  planId: string;
  stableTaskKey: string;
  isCompleted: boolean;
  updatedAt?: unknown;
}

export interface QuestionOption {
  id: string;
  label: string;
  textEn: string;
  textAr: string;
}

export interface QuestionItem {
  id: string;
  facultyId: string;
  cohortId: string;
  moduleId: string;
  topicEn: string;
  topicAr: string;
  questionType: 'mcq_single' | 'true_false';
  difficulty: 'easy' | 'medium' | 'hard';
  stemEn: string;
  stemAr: string;
  options: QuestionOption[];
  status: 'draft' | 'published' | 'archived';
  createdBy: string;
  updatedAt?: unknown;
}

export interface QuestionExplanation {
  id: string;
  questionId: string;
  correctOptionId: string;
  explanationEn: string;
  explanationAr: string;
  referenceNote?: string;
  updatedBy: string;
}

export interface ExamConfig {
  id: string;
  cohortId: string;
  moduleId: string;
  titleEn: string;
  titleAr: string;
  examMode: ExamMode;
  durationMinutes: number;
  questionIds: string[];
  randomizeQuestions: boolean;
  passScorePercent: number;
  isPublished: boolean;
}

export interface StudentAttempt {
  id: string;
  userId: string;
  examId: string;
  examTitleEn?: string;
  examTitleAr?: string;
  moduleId: string;
  mode: ExamMode | 'review_incorrect';
  status: 'in_progress' | 'submitted';
  answers?: Record<string, string>;
  correctCount: number;
  totalCount: number;
  incorrectQuestionIds?: string[];
  startedAt?: unknown;
  submittedAt?: unknown;
}

export interface SubscriptionDoc {
  id: string;
  userId: string;
  userEmail: string;
  userName?: string;
  productId: string;
  productCode: ProductCode;
  priceEgp: number;
  status: SubscriptionStatus;
  paymentStatus: PaymentStatus;
  transactionRef: string;
  createdAt?: unknown;
  activatedAt?: unknown;
  expiresAt?: unknown;
}

export interface EntitlementDoc {
  id: string;
  userId: string;
  subscriptionId: string;
  featureKey: FeatureKey;
  status: 'active' | 'revoked' | 'expired';
  validFrom?: unknown;
  validUntil?: unknown;
  grantedBy: string;
}

export interface PaymentDoc {
  id: string;
  userId: string;
  userEmail: string;
  subscriptionId: string;
  provider: PaymentProvider;
  amountEgp: number;
  externalRef: string;
  receiptNote?: string;
  status: 'pending' | 'verified' | 'rejected' | 'refunded';
  verifiedBy?: string;
  createdAt?: unknown;
  verifiedAt?: unknown;
}

export interface RegisteredDevice {
  id: string;
  userId: string;
  deviceTokenHash: string;
  deviceLabel: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  osFamily: string;
  browserFamily: string;
  status: 'authorized' | 'revoked' | 'pending_verification';
  firstAuthorizedAt?: unknown;
  lastActivityAt?: unknown;
  revokedReason?: string;
}

export interface ActiveSession {
  userId: string;
  activeDeviceId: string;
  sessionShortId: string;
  switchCountWindow: number;
  lastSwitchAt?: unknown;
  lastActivityAt?: unknown;
  status: 'active' | 'revoked';
  approvedTransferId?: string;
}

export interface DeviceTransferRequest {
  id: string;
  userId: string;
  userEmail: string;
  requesterDeviceId: string;
  requesterLabel: string;
  activeDeviceId: string;
  activeDeviceLabel: string;
  status: 'pending' | 'approved' | 'denied' | 'cancelled' | 'completed';
  createdAt?: unknown;
  expiresAt?: unknown;
  approvedByDeviceId?: string;
  approvedAt?: unknown;
}

export interface LoginEvent {
  id: string;
  userId: string;
  userEmail: string;
  deviceId: string;
  outcome: 'success' | 'device_challenge' | 'blocked' | 'device_switched';
  riskScore: number;
  riskLevel: RiskLevel;
  reason: string;
  createdAt?: unknown;
}

export interface SecurityEvent {
  id: string;
  userId: string;
  userEmail?: string;
  eventType:
    | 'concurrent_device_attempt'
    | 'rapid_device_switch'
    | 'qbank_scrape_anomaly'
    | 'device_reset_by_admin'
    | 'session_revoked_by_admin';
  severity: RiskLevel;
  summary: string;
  resolved: boolean;
  resolvedBy?: string;
  createdAt?: unknown;
}

export interface SecurityPolicy {
  maxActiveDevices: number;
  maxSwitchesPerWindow: number;
  cooldownWindowDays: number;
  idleTimeoutMinutes: number;
  absoluteLifetimeDays: number;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  note: string;
  createdAt?: unknown;
}
