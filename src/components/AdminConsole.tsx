import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Database,
  Gift,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { z } from 'zod';
import type {
  AcademicPlan,
  ActiveSession,
  AuditLog,
  EntitlementDoc,
  Faculty,
  FeatureKey,
  Locale,
  ModuleItem,
  PaymentDoc,
  Product,
  QuestionItem,
  SecurityEvent,
  SecurityPolicy,
  SubscriptionDoc,
  UserProfile,
  UserRoleCode,
  UserRoleDoc,
} from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';
import { computeEntitlementGrants, formatEgp, isAccessWindowOpen } from '../lib/securityLogic.ts';
import { PRESET_UNIVERSITIES, normalizeInstitutionKey } from '../lib/institutionRegistry.ts';
import { AdminBillingPanel } from './AdminBillingPanel.tsx';

interface AdminConsoleProps {
  locale: Locale;
  actorUid: string;
  actorRole: UserRoleCode;
  isSeeded: boolean;
  products: Product[];
  faculties: Faculty[];
  availablePlans: AcademicPlan[];
  modules: ModuleItem[];
  currentPlanVersion: number;
  users: UserProfile[];
  subscriptions: SubscriptionDoc[];
  entitlements: EntitlementDoc[];
  payments: PaymentDoc[];
  securityEvents: SecurityEvent[];
  activeSessions: ActiveSession[];
  auditLogs: AuditLog[];
  roles: UserRoleDoc[];
  allQuestions: QuestionItem[];
  policy: SecurityPolicy;
  onRefresh: () => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onSyncRealCatalog: () => Promise<void>;
  onCreateFullPlan: (params: {
    facultyId: string;
    newFaculty?: {
      universityName: string;
      nameEn: string;
      nameAr: string;
      code: string;
    };
    yearNumber: number;
    semesterLabelEn: string;
    semesterLabelAr: string;
    titleEn: string;
    titleAr: string;
    subjectNames: string[];
    examDate: string;
    priceEgp?: number;
  }) => Promise<void>;
  onUpdateProduct: (params: {
    product: Product;
    priceEgp: number;
    compareAtEgp?: number;
    durationDays: number;
    isActive: boolean;
  }) => Promise<void>;
  onApprovePayment: (payment: PaymentDoc, sub: SubscriptionDoc) => Promise<void>;
  onApprovePendingAsComplimentary: (
    payment: PaymentDoc,
    sub: SubscriptionDoc,
  ) => Promise<{ subscriptionId: string; refundedAmountEgp: number }>;
  onRejectPayment: (payment: PaymentDoc, sub: SubscriptionDoc) => Promise<void>;
  onRevokeSub: (sub: SubscriptionDoc, reason: string) => Promise<void>;
  onSetFeatureAccess: (
    targetUser: { uid: string; email: string },
    featureKey: FeatureKey,
    nextStatus: 'active' | 'revoked',
  ) => Promise<void>;
  onToggleAccountStatus: (
    targetUser: UserProfile,
    nextStatus: 'active' | 'suspended',
  ) => Promise<{ refundedAmountEgp: number }>;
  onDeleteAccount: (targetUser: UserProfile) => Promise<{ removedAmountEgp: number }>;
  onGrantComplimentarySub: (params: {
    targetUser: { uid: string; email: string; displayName: string };
    product?: Product;
    products?: Product[];
    durationDays: number;
    note?: string;
    refundPriorPayments?: boolean;
  }) => Promise<{ subscriptionIds: string[]; refundedAmountEgp: number }>;
  onResetDevices: (targetUserId: string, reason: string) => Promise<void>;
  onResolveEvent: (eventId: string) => Promise<void>;
  onSavePolicy: (policy: Omit<SecurityPolicy, 'updatedBy' | 'updatedAt'>) => Promise<void>;
  onPublishPlanVersion: (params: {
    planId: string;
    currentVersion: number;
    changelogNote: string;
    newTaskTitleEn: string;
    newTaskTitleAr: string;
    moduleId: string;
    studyDate: string;
    estimatedMinutes: number;
  }) => Promise<void>;
  onCreateQuestion: (params: {
    moduleId: string;
    topicEn: string;
    topicAr: string;
    difficulty: 'easy' | 'medium' | 'hard';
    stemEn: string;
    stemAr: string;
    options: Array<{ id: string; label: string; textEn: string; textAr: string }>;
    correctOptionId: string;
    explanationEn: string;
    explanationAr: string;
    referenceNote?: string;
  }) => Promise<void>;
  onAssignRole: (targetUid: string, targetEmail: string, role: UserRoleCode) => Promise<void>;
  initialTab?: AdminTab | null;
  onClearInitialTab?: () => void;
  livePendingCount?: number;
  browserNotifyPermission?: NotificationPermission | 'unsupported';
  soundEnabled?: boolean;
  onRequestBrowserNotify?: () => Promise<void>;
  onToggleSound?: () => void;
}

export type AdminTab = 'overview' | 'plans' | 'qbank' | 'billing' | 'security' | 'roles';

const bulkQuestionSchema = z.array(
  z.object({
    moduleId: z.string().min(2),
    topicEn: z.string().min(2).max(115),
    topicAr: z.string().min(1).max(115),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    stemEn: z.string().min(5).max(1180),
    stemAr: z.string().min(1).max(1180),
    options: z
      .array(
        z.object({
          id: z.string().min(1),
          label: z.string().min(1),
          textEn: z.string().min(1),
          textAr: z.string().min(1),
        }),
      )
      .min(2)
      .max(5),
    correctOptionId: z.string().min(1),
    explanationEn: z.string().min(2).max(1500),
    explanationAr: z.string().min(1).max(1500),
  }),
);

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  locale,
  actorUid,
  actorRole,
  isSeeded,
  products,
  faculties,
  availablePlans,
  modules,
  currentPlanVersion,
  users,
  subscriptions,
  entitlements,
  payments,
  securityEvents,
  activeSessions,
  auditLogs,
  roles,
  allQuestions,
  policy,
  onRefresh,
  onSeedCatalog,
  onSyncRealCatalog,
  onCreateFullPlan,
  onUpdateProduct,
  onApprovePayment,
  onApprovePendingAsComplimentary,
  onRejectPayment,
  onRevokeSub,
  onSetFeatureAccess,
  onToggleAccountStatus,
  onDeleteAccount,
  onGrantComplimentarySub,
  onResetDevices,
  onResolveEvent,
  onSavePolicy,
  onPublishPlanVersion,
  onCreateQuestion,
  onAssignRole,
  initialTab,
  onClearInitialTab,
  livePendingCount,
  browserNotifyPermission = 'unsupported',
  soundEnabled = true,
  onRequestBrowserNotify,
  onToggleSound,
}) => {
  const t = getCopy(locale);
  const [activeTab, setActiveTab] = useState<AdminTab>(() => initialTab ?? 'overview');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [accountSearch, setAccountSearch] = useState('');
  const [confirmAccountAction, setConfirmAccountAction] = useState<{
    kind: 'suspend' | 'delete';
    uid: string;
  } | null>(null);
  const [confirmSubRevokeId, setConfirmSubRevokeId] = useState<string | null>(null);
  const [freeGrantRow, setFreeGrantRow] = useState<{
    uid: string;
    productIds: string[];
    durationDays: number;
    refundPrior: boolean;
  } | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      onClearInitialTab?.();
    }
  }, [initialTab, onClearInitialTab]);

  // Quick Create Plan builder state
  const [newPlanUni, setNewPlanUni] = useState<string>(PRESET_UNIVERSITIES[0].value);
  const [newPlanFacultyId, setNewPlanFacultyId] = useState<string>(
    faculties[0]?.id ?? 'arish_medicine',
  );
  const [customFacultyMode, setCustomFacultyMode] = useState(false);
  const [customFacNameAr, setCustomFacNameAr] = useState('');
  const [customFacNameEn, setCustomFacNameEn] = useState('');
  const [newPlanYear, setNewPlanYear] = useState(1);
  const [newPlanTerm, setNewPlanTerm] = useState('Term 1');
  const [newPlanPriceEgp, setNewPlanPriceEgp] = useState(50);
  const [newPlanTitleAr, setNewPlanTitleAr] = useState('');
  const [newPlanTitleEn, setNewPlanTitleEn] = useState('');
  const [newPlanSubjects, setNewPlanSubjects] = useState('');
  const [newPlanExamDate, setNewPlanExamDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });

  const builderFaculties = useMemo(() => {
    const uniKey = normalizeInstitutionKey(newPlanUni);
    return faculties.filter((f) => normalizeInstitutionKey(f.universityName) === uniKey);
  }, [faculties, newPlanUni]);

  const resolvedBuilderFacultyId = builderFaculties.some((f) => f.id === newPlanFacultyId)
    ? newPlanFacultyId
    : builderFaculties[0]?.id ?? '';

  // Plan versioning form
  const [targetPlanId, setTargetPlanId] = useState<string>(availablePlans[0]?.id ?? 'plan_y2_s1');
  const selectedPlan =
    availablePlans.find((p) => p.id === targetPlanId) ?? availablePlans[0] ?? null;
  const effectivePlanId = selectedPlan?.id ?? 'plan_y2_s1';
  const effectivePlanVersion = selectedPlan?.versionNumber ?? currentPlanVersion;
  const targetPlanModules = useMemo(() => {
    if (!selectedPlan) return modules;
    const scoped = modules.filter((m) => m.cohortId === selectedPlan.cohortId);
    return scoped.length > 0 ? scoped : modules;
  }, [modules, selectedPlan]);

  const [changelogNote, setChangelogNote] = useState('');
  const [newTaskEn, setNewTaskEn] = useState('');
  const [newTaskAr, setNewTaskAr] = useState('');
  const [planModuleId, setPlanModuleId] = useState(targetPlanModules[0]?.id ?? 'mod_cvs');
  const [taskDate, setTaskDate] = useState(new Date().toISOString().slice(0, 10));
  const [taskMins, setTaskMins] = useState(45);

  const resolvedPlanModuleId = targetPlanModules.some((m) => m.id === planModuleId)
    ? planModuleId
    : targetPlanModules[0]?.id ?? modules[0]?.id ?? 'mod_cvs';

  // QBank add / bulk import
  const [qModule, setQModule] = useState(modules[0]?.id ?? 'mod_cvs');
  const [qTopicEn, setQTopicEn] = useState('');
  const [qTopicAr, setQTopicAr] = useState('');
  const [qStemEn, setQStemEn] = useState('');
  const [qStemAr, setQStemAr] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrect, setQCorrect] = useState('A');
  const [qExpEn, setQExpEn] = useState('');
  const [qExpAr, setQExpAr] = useState('');
  const [bulkJson, setBulkJson] = useState('');

  // Security Policy state
  const [policyDraft, setPolicyDraft] = useState({
    maxActiveDevices: policy.maxActiveDevices,
    maxSwitchesPerWindow: policy.maxSwitchesPerWindow,
    cooldownWindowDays: policy.cooldownWindowDays,
    idleTimeoutMinutes: policy.idleTimeoutMinutes,
    absoluteLifetimeDays: policy.absoluteLifetimeDays,
  });

  // Role assignment form
  const [roleUid, setRoleUid] = useState('');
  const [roleEmail, setRoleEmail] = useState('');
  const [roleValue, setRoleValue] = useState<UserRoleCode>('support_staff');

  const isSuper = actorRole === 'super_admin';
  const canBilling = isSuper || actorRole === 'platform_admin';
  const canPlans = canBilling || actorRole === 'academic_manager';
  const canQBank = canBilling || actorRole === 'qbank_manager';
  const canSecurity = canBilling || actorRole === 'support_staff';

  const stats = useMemo(() => {
    const activeSubs = subscriptions.filter((s) => s.status === 'active');
    const pendingPays = payments.filter((p) => p.status === 'pending');
    const verifiedPays = payments.filter((p) => p.status === 'verified');
    const revenue = verifiedPays.reduce((sum, p) => sum + (Number(p.amountEgp) || 0), 0);
    const openIncidents = securityEvents.filter((e) => !e.resolved).length;
    const productMix = products.map((p) => {
      const label = locale === 'ar' ? p.nameAr : p.nameEn;
      return {
        name: label.length > 22 ? `${label.slice(0, 22)}…` : label,
        count: activeSubs.filter((s) => s.productId === p.id).length,
      };
    });
    return {
      totalUsers: users.length,
      activeSubsCount: activeSubs.length,
      pendingPaysCount: pendingPays.length,
      revenue,
      openIncidents,
      productMix,
    };
  }, [users, subscriptions, payments, securityEvents, products, locale]);

  const filteredUsers = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    const list = q
      ? users.filter(
          (u) =>
            u.displayName.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.uid.toLowerCase().includes(q),
        )
      : users;
    return list;
  }, [users, accountSearch]);

  const runAction = async (fn: () => Promise<string | void>, successText: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const customMessage = await fn();
      setFeedback({
        kind: 'ok',
        text: typeof customMessage === 'string' && customMessage ? customMessage : successText,
      });
      await onRefresh();
    } catch (error) {
      setFeedback({
        kind: 'err',
        text: error instanceof Error ? error.message.slice(0, 160) : 'Operation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.adminTitle}
          </h1>
          <p className="mt-1 text-xs font-mono uppercase text-slate-500">
            Role: {actorRole.replace('_', ' ')} · All privileged writes audited
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isSuper && !isSeeded && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(onSeedCatalog, 'All official study plans initialized.')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c88a1e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b07716] disabled:opacity-50"
            >
              <Database className="h-4 w-4" />
              {t.seedButton}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => onRefresh()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 w-fit max-w-full overflow-x-auto">
        {(
          [
            ['overview', t.tabOverview, true],
            ['plans', t.tabPlans, canPlans],
            ['qbank', t.tabQBank, canQBank],
            ['billing', `${t.tabBilling}${Math.max(livePendingCount ?? 0, stats.pendingPaysCount) > 0 ? ` (${Math.max(livePendingCount ?? 0, stats.pendingPaysCount)})` : ''}`, canBilling || actorRole === 'support_staff'],
            ['security', t.tabSecurity, canSecurity],
            ['roles', t.tabRoles, canBilling],
          ] as Array<[AdminTab, string, boolean]>
        )
          .filter(([, , allowed]) => allowed)
          .map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
      </div>

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Registered Students', value: String(stats.totalUsers) },
              { label: 'Active Subscriptions', value: String(stats.activeSubsCount) },
              { label: 'Verified Revenue', value: formatEgp(stats.revenue, locale) },
              { label: 'Open Security Alerts', value: String(stats.openIncidents) },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
              >
                <p className="text-xs text-slate-500">{kpi.label}</p>
                <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                Active Subscriptions by Product
              </h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.productMix}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0b2545" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Platform Snapshot
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <button
                  type="button"
                  onClick={() => setActiveTab('billing')}
                  className="w-full py-2.5 flex justify-between items-center text-start hover:opacity-80 transition-opacity"
                >
                  <span className="text-slate-500 underline underline-offset-4">
                    {locale === 'ar' ? 'طلبات الدفع قيد المراجعة' : 'Pending Payment Proofs'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    {Math.max(livePendingCount ?? 0, stats.pendingPaysCount)}
                  </span>
                </button>
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-500">Published Plan Version</span>
                  <span className="font-mono font-semibold">v{currentPlanVersion}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-500">Published Question Bank Items</span>
                  <span className="font-mono font-semibold">{allQuestions.length}</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-500">Tracked Active Sessions</span>
                  <span className="font-mono font-semibold">
                    {activeSessions.filter((s) => s.status === 'active').length}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {locale === 'ar'
                    ? 'إدارة الحسابات وصلاحيات الوصول (الخطة والبنك)'
                    : 'Registered Accounts, Plan & QBank Access Controls'}
                </h2>
                <p className="text-xs text-slate-500">
                  {locale === 'ar'
                    ? 'يمكنك إلغاء أو فتح وصول الخطة أو بنك الأسئلة لكل طالب منفردًا، أو تفعيل باقة مجانية (0 ج.م) لأي صديق بدون احتساب أي ربح وهمي.'
                    : 'Revoke or restore Study Plan vs QBank access independently, revoke individual packages, or grant 0 EGP complimentary friend access with zero phantom revenue.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[200px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                  <input
                    type="search"
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                    placeholder={
                      locale === 'ar' ? 'بحث بالاسم أو الإيميل...' : 'Search name or email...'
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-8 pe-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
                  {filteredUsers.length} / {users.length} {locale === 'ar' ? 'حساب' : 'total'}
                </span>
              </div>
            </div>
            {filteredUsers.length === 0 ? (
              <p className="text-sm text-slate-500">
                {users.length === 0
                  ? locale === 'ar'
                    ? 'لا توجد حسابات مسجلة حتى الآن.'
                    : 'No registered user accounts recorded yet.'
                  : locale === 'ar'
                    ? 'لا توجد حسابات مطابقة للبحث.'
                    : 'No matching accounts.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 text-start font-medium">
                        {locale === 'ar' ? 'الاسم والإيميل' : 'Student'}
                      </th>
                      <th className="py-2 px-3 text-start font-medium">
                        {locale === 'ar' ? 'حالة الدخول' : 'Sign-in'}
                      </th>
                      <th className="py-2 px-3 text-start font-medium">
                        {locale === 'ar' ? 'الوصول والاشتراكات (خطة / بنك)' : 'Access & Subscriptions'}
                      </th>
                      <th className="py-2 px-3 text-end font-medium">
                        {locale === 'ar' ? 'المدفوع الفعلي' : 'Real Paid'}
                      </th>
                      {canBilling && (
                        <th className="py-2 text-end font-medium">
                          {locale === 'ar' ? 'إدارة الحساب' : 'Manage'}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.slice(0, 80).map((u) => {
                      const sess = activeSessions.find((s) => s.userId === u.uid);
                      const userSubs = subscriptions.filter((s) => s.userId === u.uid);
                      const activeUserSubs = userSubs.filter(
                        (s) => s.status === 'active' && isAccessWindowOpen(s.expiresAt),
                      );
                      const userEnts = entitlements.filter((e) => e.userId === u.uid);
                      const plannerEnt = userEnts.find((e) => e.featureKey === 'planner');
                      const qbankEnt = userEnts.find((e) => e.featureKey === 'question_bank');
                      const hasActivePlannerSub = activeUserSubs.some((s) =>
                        computeEntitlementGrants(s.productCode).includes('planner'),
                      );
                      const hasActiveQBankSub = activeUserSubs.some((s) =>
                        computeEntitlementGrants(s.productCode).includes('question_bank'),
                      );
                      const plannerOpen =
                        Boolean(plannerEnt) &&
                        plannerEnt!.status === 'active' &&
                        isAccessWindowOpen(plannerEnt!.validUntil) &&
                        hasActivePlannerSub;
                      const qbankOpen =
                        Boolean(qbankEnt) &&
                        qbankEnt!.status === 'active' &&
                        isAccessWindowOpen(qbankEnt!.validUntil) &&
                        hasActiveQBankSub;

                      const userVerifiedPaid = payments
                        .filter((p) => p.userId === u.uid && p.status === 'verified')
                        .reduce((sum, p) => sum + (Number(p.amountEgp) || 0), 0);
                      const userRefundedSum = payments
                        .filter((p) => p.userId === u.uid && p.status === 'refunded')
                        .reduce((sum, p) => sum + (Number(p.amountEgp) || 0), 0);
                      const isOwnerTarget =
                        u.uid === actorUid ||
                        u.email.toLowerCase() === 'zodamoda2007@gmail.com';
                      const isSuspended = u.accountStatus === 'suspended';
                      const isConfirmingSuspend =
                        confirmAccountAction?.kind === 'suspend' &&
                        confirmAccountAction.uid === u.uid;
                      const isConfirmingDelete =
                        confirmAccountAction?.kind === 'delete' &&
                        confirmAccountAction.uid === u.uid;
                      const isFreeGrantOpen = freeGrantRow?.uid === u.uid;

                      return (
                        <React.Fragment key={u.uid}>
                          <tr
                            className={`align-top ${
                              isSuspended ? 'bg-rose-50/40 dark:bg-rose-950/10' : ''
                            }`}
                          >
                            <td className="py-2.5 min-w-[190px]">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {u.displayName}
                              </p>
                              <p dir="ltr" className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {u.email}
                              </p>
                              {sess && (
                                <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                                  {sess.status} ({sess.sessionShortId})
                                </p>
                              )}
                            </td>
                            <td
                              className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                                isSuspended
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : u.accountStatus === 'review_required'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {locale === 'ar'
                                ? isSuspended
                                  ? 'موقوف عن الدخول'
                                  : u.accountStatus === 'review_required'
                                    ? 'قيد المراجعة'
                                    : 'نشط (دخول)'
                                : isSuspended
                                  ? 'Deactivated'
                                  : u.accountStatus === 'review_required'
                                    ? 'Review'
                                    : 'Active'}
                            </td>
                            <td className="py-2.5 px-3 min-w-[240px] space-y-1.5">
                              {isOwnerTarget ? (
                                <span className="text-[11px] text-slate-400">
                                  {locale === 'ar' ? 'كل الصلاحيات (المالك)' : 'Full owner access'}
                                </span>
                              ) : (
                                <>
                                  {/* Independent Feature Toggles (Study Plan vs QBank) */}
                                  {(hasActivePlannerSub || hasActiveQBankSub || plannerEnt || qbankEnt) ? (
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                      {(hasActivePlannerSub || plannerEnt) && (
                                        <span className="inline-flex items-center gap-1.5 text-[11px]">
                                          <span
                                            className={
                                              plannerOpen
                                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                                : 'text-slate-400 line-through'
                                            }
                                          >
                                            {locale === 'ar' ? 'الخطة' : 'Plan'}
                                          </span>
                                          {canBilling && (plannerOpen || hasActivePlannerSub) && (
                                            <button
                                              type="button"
                                              disabled={busy}
                                              onClick={() =>
                                                void runAction(
                                                  () =>
                                                    onSetFeatureAccess(
                                                      { uid: u.uid, email: u.email },
                                                      'planner',
                                                      plannerOpen ? 'revoked' : 'active',
                                                    ),
                                                  locale === 'ar'
                                                    ? plannerOpen
                                                      ? `تم إلغاء وصول الخطة لـ ${u.displayName}.`
                                                      : `تم فتح وصول الخطة لـ ${u.displayName}.`
                                                    : plannerOpen
                                                      ? `Revoked planner access for ${u.email}.`
                                                      : `Restored planner access for ${u.email}.`,
                                                )
                                              }
                                              className={`underline underline-offset-2 font-medium disabled:opacity-50 ${
                                                plannerOpen
                                                  ? 'text-rose-700 dark:text-rose-400 hover:text-rose-800'
                                                  : 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-800'
                                              }`}
                                            >
                                              {plannerOpen
                                                ? locale === 'ar'
                                                  ? 'إلغاء'
                                                  : 'Revoke'
                                                : locale === 'ar'
                                                  ? 'فتح'
                                                  : 'Restore'}
                                            </button>
                                          )}
                                        </span>
                                      )}

                                      {(hasActiveQBankSub || qbankEnt) && (
                                        <span className="inline-flex items-center gap-1.5 text-[11px]">
                                          <span
                                            className={
                                              qbankOpen
                                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                                : 'text-slate-400 line-through'
                                            }
                                          >
                                            {locale === 'ar' ? 'البنك' : 'QBank'}
                                          </span>
                                          {canBilling && (qbankOpen || hasActiveQBankSub) && (
                                            <button
                                              type="button"
                                              disabled={busy}
                                              onClick={() =>
                                                void runAction(
                                                  () =>
                                                    onSetFeatureAccess(
                                                      { uid: u.uid, email: u.email },
                                                      'question_bank',
                                                      qbankOpen ? 'revoked' : 'active',
                                                    ),
                                                  locale === 'ar'
                                                    ? qbankOpen
                                                      ? `تم إلغاء وصول البنك لـ ${u.displayName}.`
                                                      : `تم فتح وصول البنك لـ ${u.displayName}.`
                                                    : qbankOpen
                                                      ? `Revoked QBank access for ${u.email}.`
                                                      : `Restored QBank access for ${u.email}.`,
                                                )
                                              }
                                              className={`underline underline-offset-2 font-medium disabled:opacity-50 ${
                                                qbankOpen
                                                  ? 'text-rose-700 dark:text-rose-400 hover:text-rose-800'
                                                  : 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-800'
                                              }`}
                                            >
                                              {qbankOpen
                                                ? locale === 'ar'
                                                  ? 'إلغاء'
                                                  : 'Revoke'
                                                : locale === 'ar'
                                                  ? 'فتح'
                                                  : 'Restore'}
                                            </button>
                                          )}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">
                                      {locale === 'ar' ? 'بدون اشتراك نشط' : 'No active access'}
                                    </span>
                                  )}

                                  {/* Active Subscription rows with per-package revoke */}
                                  {activeUserSubs.length > 0 && (
                                    <div className="space-y-1 pt-0.5">
                                      {activeUserSubs.map((s) => {
                                        const prod = products.find((p) => p.id === s.productId);
                                        const prodTitle = prod
                                          ? locale === 'ar'
                                            ? prod.nameAr
                                            : prod.nameEn
                                          : s.productCode.replace(/_/g, ' ');
                                        const isFreeSub = Number(s.priceEgp) === 0;
                                        const isConfirmRevokeThis = confirmSubRevokeId === s.id;
                                        return (
                                          <div
                                            key={s.id}
                                            className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300"
                                          >
                                            <span className="truncate max-w-[180px]" title={prodTitle}>
                                              · {prodTitle}
                                            </span>
                                            <span
                                              className={`font-mono tabular-nums ${
                                                isFreeSub
                                                  ? 'text-sky-700 dark:text-sky-400 font-semibold'
                                                  : 'text-slate-500'
                                              }`}
                                            >
                                              {isFreeSub
                                                ? locale === 'ar'
                                                  ? '(مجاني 0 ج.م)'
                                                  : '(0 EGP free)'
                                                : `(${formatEgp(s.priceEgp, locale)})`}
                                            </span>
                                            {canBilling &&
                                              (isConfirmRevokeThis ? (
                                                <span className="inline-flex items-center gap-1">
                                                  <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => {
                                                      setConfirmSubRevokeId(null);
                                                      void runAction(
                                                        () =>
                                                          onRevokeSub(
                                                            s,
                                                            'Revoked from account manager',
                                                          ),
                                                        locale === 'ar'
                                                          ? `تم إلغاء باقة "${prodTitle}" من ${u.displayName}.`
                                                          : `Revoked ${prodTitle} for ${u.email}.`,
                                                      );
                                                    }}
                                                    className="rounded bg-rose-700 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-800"
                                                  >
                                                    {locale === 'ar' ? 'تأكيد' : 'Confirm'}
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => setConfirmSubRevokeId(null)}
                                                    className="text-[10px] text-slate-500 underline"
                                                  >
                                                    {t.cancel}
                                                  </button>
                                                </span>
                                              ) : (
                                                <button
                                                  type="button"
                                                  disabled={busy}
                                                  onClick={() => setConfirmSubRevokeId(s.id)}
                                                  className="text-[10px] font-medium text-rose-700 dark:text-rose-400 underline underline-offset-2 hover:text-rose-800 disabled:opacity-50"
                                                >
                                                  {locale === 'ar' ? 'إلغاء الباقة' : 'Revoke pkg'}
                                                </button>
                                              ))}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {formatEgp(userVerifiedPaid, locale)}
                              </span>
                              {userRefundedSum > 0 && (
                                <span className="block text-[10px] text-slate-400">
                                  {locale === 'ar' ? 'مسترد:' : 'refunded:'}{' '}
                                  {formatEgp(userRefundedSum, locale)}
                                </span>
                              )}
                            </td>
                            {canBilling && (
                              <td className="py-2.5 text-end whitespace-nowrap">
                                {isOwnerTarget ? (
                                  <span className="text-[11px] text-slate-400">
                                    {locale === 'ar' ? 'المالك' : 'Owner'}
                                  </span>
                                ) : isConfirmingSuspend ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setConfirmAccountAction(null);
                                        void runAction(async () => {
                                          const res = await onToggleAccountStatus(u, 'suspended');
                                          void res;
                                        }, locale === 'ar'
                                          ? userVerifiedPaid > 0
                                            ? `تم إلغاء تفعيل حساب ${u.email} وخصم ${formatEgp(userVerifiedPaid, 'ar')} من الإيرادات.`
                                            : `تم إلغاء تفعيل حساب ${u.email}.`
                                          : `Deactivated ${u.email} and removed ${userVerifiedPaid} EGP from revenue.`);
                                      }}
                                      className="rounded-md bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
                                    >
                                      {locale === 'ar'
                                        ? userVerifiedPaid > 0
                                          ? `تأكيد (خصم ${userVerifiedPaid} ج.م)`
                                          : 'تأكيد إلغاء التفعيل'
                                        : userVerifiedPaid > 0
                                          ? `Confirm (-${userVerifiedPaid} EGP)`
                                          : 'Confirm deactivate'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmAccountAction(null)}
                                      className="rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300"
                                    >
                                      {t.cancel}
                                    </button>
                                  </div>
                                ) : isConfirmingDelete ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setConfirmAccountAction(null);
                                        void runAction(
                                          async () => {
                                            await onDeleteAccount(u);
                                          },
                                          locale === 'ar'
                                            ? `تم حذف حساب ${u.email} وجميع مدفوعاته وبياناته نهائيًا.`
                                            : `Permanently deleted ${u.email} and all records.`,
                                        );
                                      }}
                                      className="rounded-md bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                                    >
                                      {locale === 'ar' ? 'تأكيد الحذف النهائي' : 'Confirm delete'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmAccountAction(null)}
                                      className="rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300"
                                    >
                                      {t.cancel}
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                    {isSuper && !isSuspended && products.length > 0 && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          setFreeGrantRow((prev) =>
                                            prev?.uid === u.uid
                                              ? null
                                              : {
                                                  uid: u.uid,
                                                  productIds: [],
                                                  durationDays: 180,
                                                  refundPrior: true,
                                                },
                                          )
                                        }
                                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                                          isFreeGrantOpen
                                            ? 'border-sky-600 bg-sky-600 text-white'
                                            : 'border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30'
                                        }`}
                                      >
                                        <Gift className="h-3 w-3 shrink-0" />
                                        <span>{locale === 'ar' ? 'تفعيل مجاني' : 'Free access'}</span>
                                      </button>
                                    )}
                                    {isSuspended ? (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void runAction(
                                            async () => {
                                              await onToggleAccountStatus(u, 'active');
                                            },
                                            locale === 'ar'
                                              ? `تمت إعادة تفعيل حساب ${u.email}.`
                                              : `Reactivated ${u.email}.`,
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50 transition-colors"
                                      >
                                        <UserCheck className="h-3 w-3 shrink-0" />
                                        <span>{locale === 'ar' ? 'إعادة تفعيل' : 'Reactivate'}</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          setConfirmAccountAction({ kind: 'suspend', uid: u.uid })
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-50 transition-colors"
                                      >
                                        <UserX className="h-3 w-3 shrink-0" />
                                        <span>{locale === 'ar' ? 'إلغاء التفعيل' : 'Deactivate'}</span>
                                      </button>
                                    )}
                                    {isSuper && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          setConfirmAccountAction({ kind: 'delete', uid: u.uid })
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 transition-colors"
                                      >
                                        <Trash2 className="h-3 w-3 shrink-0" />
                                        <span>{locale === 'ar' ? 'حذف' : 'Delete'}</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            )}
                          </tr>
                          {isFreeGrantOpen && freeGrantRow && (
                            <tr className="bg-sky-50/60 dark:bg-sky-950/20">
                              <td colSpan={canBilling ? 5 : 4} className="px-4 py-3.5">
                                <div className="space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <p className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                                        {locale === 'ar'
                                          ? `تفعيل مجاني انتقائي لـ ${u.displayName} (0 ج.م · حدد العناصر المطلوبة فقط)`
                                          : `Selective 0 EGP free access for ${u.displayName} (pick specific items only)`}
                                      </p>
                                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                        {locale === 'ar'
                                          ? 'لن يتم فتح أي مادة أو باقة أخرى غير المحددة هنا، ولا يُحتسب أي مبلغ في الأرباح.'
                                          : 'Only checked items are unlocked for this specific account; zero revenue counted.'}
                                      </p>
                                    </div>
                                    <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                      <span>{locale === 'ar' ? 'المدة (أيام):' : 'Days:'}</span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={3650}
                                        value={freeGrantRow.durationDays}
                                        onChange={(e) =>
                                          setFreeGrantRow({
                                            ...freeGrantRow,
                                            durationDays: Number(e.target.value),
                                          })
                                        }
                                        className="w-20 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-950 px-2.5 py-1 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                                      />
                                    </label>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {products
                                      .filter((p) => p.isActive)
                                      .map((p) => {
                                        const checked = freeGrantRow.productIds.includes(p.id);
                                        const scopeHint =
                                          p.code === 'academic_bundle'
                                            ? locale === 'ar'
                                              ? 'خطة + بنك الأسئلة'
                                              : 'Plan + QBanks'
                                            : p.code === 'academic_planner'
                                              ? locale === 'ar'
                                                ? 'خطة المذاكرة فقط'
                                                : 'Study Plan only'
                                              : locale === 'ar'
                                                ? 'بنك أسئلة فقط'
                                                : 'QBank only';
                                        return (
                                          <label
                                            key={p.id}
                                            className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${
                                              checked
                                                ? 'border-sky-600 bg-white dark:bg-slate-900 shadow-xs'
                                                : 'border-sky-200/80 dark:border-sky-900/60 bg-white/70 dark:bg-slate-950/60 hover:bg-white dark:hover:bg-slate-900'
                                            }`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={(e) => {
                                                const nextIds = e.target.checked
                                                  ? [...freeGrantRow.productIds, p.id]
                                                  : freeGrantRow.productIds.filter((id) => id !== p.id);
                                                setFreeGrantRow({
                                                  ...freeGrantRow,
                                                  productIds: nextIds,
                                                });
                                              }}
                                              className="mt-0.5 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                                            />
                                            <span className="min-w-0 flex-1">
                                              <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                                {locale === 'ar' ? p.nameAr : p.nameEn}
                                              </span>
                                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                                {scopeHint} · {locale === 'ar' ? 'مجاني 0 ج.م' : '0 EGP'}
                                              </span>
                                            </span>
                                          </label>
                                        );
                                      })}
                                  </div>

                                  {userVerifiedPaid > 0 && (
                                    <label className="flex items-start gap-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={freeGrantRow.refundPrior}
                                        onChange={(e) =>
                                          setFreeGrantRow({
                                            ...freeGrantRow,
                                            refundPrior: e.target.checked,
                                          })
                                        }
                                        className="mt-0.5 rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                                      />
                                      <span>
                                        {locale === 'ar'
                                          ? `استرداد وخصم المبلغ المدفوع سابقًا (${formatEgp(userVerifiedPaid, 'ar')}) من الإيرادات تلقائيًا — لأن الحساب يتحوّل لتفعيل مجاني وسيتم إرجاع فلوسه.`
                                          : `Refund & deduct previously paid ${formatEgp(userVerifiedPaid, 'en')} from verified revenue (money returned on free conversion).`}
                                      </span>
                                    </label>
                                  )}

                                  <div className="flex flex-wrap items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      disabled={busy || freeGrantRow.productIds.length === 0}
                                      onClick={() => {
                                        const selectedProds = products.filter((p) =>
                                          freeGrantRow.productIds.includes(p.id),
                                        );
                                        if (selectedProds.length === 0) return;
                                        const days = freeGrantRow.durationDays;
                                        const refundPrior = freeGrantRow.refundPrior;
                                        setFreeGrantRow(null);
                                        const names = selectedProds
                                          .map((p) => (locale === 'ar' ? p.nameAr : p.nameEn))
                                          .join(' + ');
                                        void runAction(
                                          async () => {
                                            const res = await onGrantComplimentarySub({
                                              targetUser: {
                                                uid: u.uid,
                                                email: u.email,
                                                displayName: u.displayName,
                                              },
                                              products: selectedProds,
                                              durationDays: days,
                                              refundPriorPayments: refundPrior,
                                              note: 'Selective friend / complimentary 0 EGP',
                                            });
                                            if (locale === 'ar') {
                                              return res.refundedAmountEgp > 0
                                                ? `تم التفعيل المجاني (${names}) لـ ${u.displayName} (0 ج.م) وتم استرداد وخصم ${formatEgp(res.refundedAmountEgp, 'ar')} مدفوعة سابقًا من الإيرادات.`
                                                : `تم التفعيل المجاني (${names}) لـ ${u.displayName} (0 ج.م) بدون احتساب أي أرباح.`;
                                            }
                                            return res.refundedAmountEgp > 0
                                              ? `Granted free access (${names}) to ${u.email} and refunded ${formatEgp(res.refundedAmountEgp, 'en')} prior paid revenue.`
                                              : `Granted free access (${names}) to ${u.email} at 0 EGP.`;
                                          },
                                          locale === 'ar'
                                            ? `تم التفعيل المجاني لـ ${u.displayName}.`
                                            : `Granted free access to ${u.email}.`,
                                        );
                                      }}
                                      className="rounded-lg bg-sky-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-50"
                                    >
                                      {locale === 'ar'
                                        ? `تفعيل المحدد مجانًا (${freeGrantRow.productIds.length})`
                                        : `Activate selected free (${freeGrantRow.productIds.length})`}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setFreeGrantRow(null)}
                                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                                    >
                                      {t.cancel}
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PLANS & VERSIONING */}
      {activeTab === 'plans' && (
        <div className="space-y-6">
          {isSuper && (
            <div className="rounded-xl border border-[#0b2545]/20 dark:border-[#c88a1e]/40 bg-[#0b2545] text-white p-5 flex flex-wrap items-center justify-between gap-4 max-w-4xl">
              <div className="space-y-1 max-w-2xl">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#f0c775]">
                  {locale === 'ar'
                    ? 'مزامنة الكتالوج الرسمي · 3 خطط حقيقية + باقة مستقلة لكل خطة'
                    : 'Official Catalog Sync · 3 Real Plans + 1 Dedicated Package Each'}
                </p>
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {locale === 'ar'
                    ? 'تنظيف البيانات الوهمية ومزامنة الخطط والباقات الرسمية الـ 3'
                    : 'Purge Dummy Data & Sync the 3 Official Study Plans & Packages'}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {locale === 'ar'
                    ? 'يحذف أي خطط أو كليات أو أسئلة وهمية قديمة من قاعدة البيانات، ويبقي فقط على خطط طب العريش وتالتة إعدادي (عام ولغات) مع باقة مستقلة لكل خطة بدون المساس بتقدم الطلاب.'
                    : 'Removes legacy dummy plans, faculties, and sample questions from Firestore and syncs Arish Medicine + Grade 9 General & Languages with 1 dedicated package per plan.'}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    onSyncRealCatalog,
                    locale === 'ar'
                      ? 'تم تنظيف البيانات الوهمية ومزامنة الخطط والباقات الرسمية بنجاح.'
                      : 'Purged dummy data and synced the 3 official study plans & packages.',
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg bg-[#c88a1e] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#b07716] disabled:opacity-50 shrink-0 transition-colors"
              >
                <Database className="h-4 w-4" />
                {locale === 'ar' ? 'تنظيف ومزامنة الآن' : 'Clean & Sync Now'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Instant Plan Builder */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const subjects = newPlanSubjects
                  .split(/[,\n،]+/)
                  .map((s) => s.trim())
                  .filter(Boolean);
                runAction(async () => {
                  await onCreateFullPlan({
                    facultyId: resolvedBuilderFacultyId,
                    ...(customFacultyMode || !resolvedBuilderFacultyId
                      ? {
                          newFaculty: {
                            universityName: newPlanUni,
                            nameAr: customFacNameAr.trim() || customFacNameEn.trim(),
                            nameEn: customFacNameEn.trim() || customFacNameAr.trim(),
                            code: (customFacNameEn || 'FAC')
                              .toUpperCase()
                              .replace(/[^A-Z0-9]/g, '')
                              .slice(0, 12),
                          },
                        }
                      : {}),
                    yearNumber: newPlanYear,
                    semesterLabelEn: newPlanTerm,
                    semesterLabelAr: newPlanTerm,
                    titleEn: newPlanTitleEn.trim() || newPlanTitleAr.trim(),
                    titleAr: newPlanTitleAr.trim() || newPlanTitleEn.trim(),
                    subjectNames: subjects,
                    examDate: newPlanExamDate,
                    priceEgp: newPlanPriceEgp,
                  });
                  setNewPlanTitleAr('');
                  setNewPlanTitleEn('');
                  setNewPlanSubjects('');
                  setCustomFacNameAr('');
                  setCustomFacNameEn('');
                }, locale === 'ar' ? 'تم إنشاء ونشر الخطة والباقة الخاصة بها بنجاح.' : 'New official plan and dedicated package created.');
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {locale === 'ar'
                    ? 'إنشاء خطة جديدة لأي جامعة / كلية / مسار'
                    : 'Create New Official Plan'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {locale === 'ar'
                    ? 'اختر الجامعة أو المرحلة (عام / لغات)، الكلية، وأضف اسم الخطة والمواد فتُنشأ وتُنشر فورًا.'
                    : 'Pick the university or school track (General/Languages), faculty, and subjects to publish instantly.'}
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {locale === 'ar' ? 'الجامعة أو المرحلة' : 'University / Stage'}
                  </label>
                  <select
                    value={newPlanUni}
                    onChange={(e) => {
                      setNewPlanUni(e.target.value);
                      setCustomFacultyMode(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    {PRESET_UNIVERSITIES.map((u) => (
                      <option key={u.key} value={u.value}>
                        {locale === 'ar' ? u.labelAr : u.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === 'ar' ? 'الكلية / المسار' : 'Faculty / Track'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomFacultyMode((v) => !v)}
                    className="text-xs font-medium text-[#c88a1e] hover:underline"
                  >
                    {customFacultyMode
                      ? locale === 'ar'
                        ? 'اختيار من القائمة'
                        : 'Pick existing'
                      : locale === 'ar'
                        ? '+ إضافة كلية جديدة'
                        : '+ New faculty'}
                  </button>
                </div>

                {customFacultyMode || builderFaculties.length === 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder={locale === 'ar' ? 'اسم الكلية (عربي)' : 'Faculty name (AR)'}
                      value={customFacNameAr}
                      onChange={(e) => setCustomFacNameAr(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      required
                      placeholder={locale === 'ar' ? 'اسم الكلية (EN)' : 'Faculty name (EN)'}
                      value={customFacNameEn}
                      onChange={(e) => setCustomFacNameEn(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                ) : (
                  <select
                    value={resolvedBuilderFacultyId}
                    onChange={(e) => setNewPlanFacultyId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    {builderFaculties.map((f) => (
                      <option key={f.id} value={f.id}>
                        {locale === 'ar' ? f.nameAr : f.nameEn}
                      </option>
                    ))}
                  </select>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={newPlanYear}
                    onChange={(e) => setNewPlanYear(Number(e.target.value))}
                    placeholder={locale === 'ar' ? 'الفرقة' : 'Year'}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={newPlanTerm}
                    onChange={(e) => setNewPlanTerm(e.target.value)}
                    placeholder={locale === 'ar' ? 'الترم / الفصل' : 'Term / Semester'}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={newPlanPriceEgp}
                    onChange={(e) => setNewPlanPriceEgp(Number(e.target.value))}
                    placeholder={locale === 'ar' ? 'السعر (ج.م)' : 'Price (EGP)'}
                    title={locale === 'ar' ? 'سعر باقة الخطة بالجنيه' : 'Dedicated package price (EGP)'}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="date"
                    required
                    value={newPlanExamDate}
                    onChange={(e) => setNewPlanExamDate(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                </div>

                <input
                  type="text"
                  required
                  placeholder={locale === 'ar' ? 'اسم الخطة بالعربي (مثال: فرقة أولى صيدلة — ترم أول)' : 'Plan title (Arabic)'}
                  value={newPlanTitleAr}
                  onChange={(e) => setNewPlanTitleAr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder={locale === 'ar' ? 'اسم الخطة بالإنجليزي (اختياري)' : 'Plan title (English)'}
                  value={newPlanTitleEn}
                  onChange={(e) => setNewPlanTitleEn(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  placeholder={
                    locale === 'ar'
                      ? 'المواد مفصولة بفاصلة (مثال: Anatomy, Physiology, Biochemistry)'
                      : 'Subjects separated by commas (e.g. Anatomy, Physiology, Biochemistry)'
                  }
                  value={newPlanSubjects}
                  onChange={(e) => setNewPlanSubjects(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#c88a1e] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#b07716] disabled:opacity-50"
              >
                {locale === 'ar' ? 'إنشاء ونشر الخطة' : 'Create & Publish Plan'}
              </button>
            </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {locale === 'ar'
                  ? `نشر إصدار جديد من الخطة (الإصدار الحالي: v${effectivePlanVersion})`
                  : `Publish New Plan Version (Current: v${effectivePlanVersion})`}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {locale === 'ar'
                  ? 'يضيف مهمة جديدة بمفتاح ثابت ويسجّل إصداراً جديداً دون فقدان أي تقدّم سابق للطلاب.'
                  : 'Adds a new task with a unique stableTaskKey and records an immutable version snapshot. Existing students retain 100% of their completed task progress.'}
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  () =>
                    onPublishPlanVersion({
                      planId: effectivePlanId,
                      currentVersion: effectivePlanVersion,
                      changelogNote,
                      newTaskTitleEn: newTaskEn,
                      newTaskTitleAr: newTaskAr || newTaskEn,
                      moduleId: resolvedPlanModuleId,
                      studyDate: taskDate,
                      estimatedMinutes: taskMins,
                    }),
                  `Published ${effectivePlanId} v${effectivePlanVersion + 1} without affecting student progress.`,
                );
                setChangelogNote('');
                setNewTaskEn('');
                setNewTaskAr('');
              }}
              className="space-y-4"
            >
              {availablePlans.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {locale === 'ar' ? 'الخطة المستهدفة' : 'Target Plan'}
                  </label>
                  <select
                    value={effectivePlanId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTargetPlanId(nextId);
                      const nextPlan = availablePlans.find((p) => p.id === nextId);
                      if (nextPlan) {
                        const firstMod = modules.find((m) => m.cohortId === nextPlan.cohortId);
                        if (firstMod) setPlanModuleId(firstMod.id);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    {availablePlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {locale === 'ar' ? p.titleAr : p.titleEn} (v{p.versionNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {locale === 'ar' ? 'المادة / الموديول' : 'Module / Subject'}
                  </label>
                  <select
                    value={resolvedPlanModuleId}
                    onChange={(e) => setPlanModuleId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    {targetPlanModules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} — {locale === 'ar' ? m.nameAr : m.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {locale === 'ar' ? 'تاريخ المذاكرة' : 'Study Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={taskDate}
                    onChange={(e) => setTaskDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            <input
              type="text"
              required
              placeholder="New task title (English)"
              value={newTaskEn}
              onChange={(e) => setNewTaskEn(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="عنوان المهمة الجديدة (عربي)"
              value={newTaskAr}
              onChange={(e) => setNewTaskAr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="number"
                min={5}
                max={600}
                value={taskMins}
                onChange={(e) => setTaskMins(Number(e.target.value))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
              <input
                type="text"
                required
                placeholder="Changelog note (e.g. Added high-yield revision)"
                value={changelogNote}
                onChange={(e) => setChangelogNote(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#0b2545] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#081c36] disabled:opacity-50"
            >
              {t.publishVersion}
            </button>
          </form>
        </div>
          </div>
        </div>
      )}

      {/* QUESTION BANK MANAGEMENT */}
      {activeTab === 'qbank' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(async () => {
                await onCreateQuestion({
                  moduleId: qModule,
                  topicEn: qTopicEn,
                  topicAr: qTopicAr || qTopicEn,
                  difficulty: 'medium',
                  stemEn: qStemEn,
                  stemAr: qStemAr || qStemEn,
                  options: [
                    { id: 'A', label: 'A', textEn: qOptA, textAr: qOptA },
                    { id: 'B', label: 'B', textEn: qOptB, textAr: qOptB },
                    { id: 'C', label: 'C', textEn: qOptC, textAr: qOptC },
                    { id: 'D', label: 'D', textEn: qOptD, textAr: qOptD },
                  ],
                  correctOptionId: qCorrect,
                  explanationEn: qExpEn,
                  explanationAr: qExpAr || qExpEn,
                });
                setQStemEn('');
                setQStemAr('');
                setQOptA('');
                setQOptB('');
                setQOptC('');
                setQOptD('');
                setQExpEn('');
                setQExpAr('');
              }, 'MCQ created with separated answer key document.');
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.addQuestion}
            </h2>
            <select
              value={qModule}
              onChange={(e) => setQModule(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.nameEn}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Topic (EN)"
                value={qTopicEn}
                onChange={(e) => setQTopicEn(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <input
                placeholder="Topic (AR)"
                value={qTopicAr}
                onChange={(e) => setQTopicAr(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder="Question stem (EN)"
              value={qStemEn}
              onChange={(e) => setQStemEn(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="نص السؤال (AR)"
              value={qStemAr}
              onChange={(e) => setQStemAr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input required placeholder="Option A" value={qOptA} onChange={(e) => setQOptA(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
              <input required placeholder="Option B" value={qOptB} onChange={(e) => setQOptB(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
              <input required placeholder="Option C" value={qOptC} onChange={(e) => setQOptC(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
              <input required placeholder="Option D" value={qOptD} onChange={(e) => setQOptD(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs" />
            </div>
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Correct Option:
              </label>
              <select
                value={qCorrect}
                onChange={(e) => setQCorrect(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
              >
                {['A', 'B', 'C', 'D'].map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={2}
              placeholder="Explanation rationale (EN)"
              value={qExpEn}
              onChange={(e) => setQExpEn(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#0b2545] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#081c36] disabled:opacity-50"
            >
              {t.addQuestion}
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.bulkImport}
            </h2>
            <p className="text-xs text-slate-500">
              Paste a validated JSON array of MCQs (each with options + explanation). Answer keys
              are automatically split into separate protected documents.
            </p>
            <textarea
              rows={10}
              value={bulkJson}
              onChange={(e) => setBulkJson(e.target.value)}
              placeholder='[{"moduleId":"mod_cvs","topicEn":"ECG","topicAr":"تخطيط القلب","difficulty":"medium","stemEn":"...","stemAr":"...","options":[{"id":"A","label":"A","textEn":"...","textAr":"..."},{"id":"B","label":"B","textEn":"...","textAr":"..."}],"correctOptionId":"A","explanationEn":"...","explanationAr":"..."}]'
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
            />
            <button
              type="button"
              disabled={busy || !bulkJson.trim()}
              onClick={() =>
                runAction(async () => {
                  const parsed = bulkQuestionSchema.parse(JSON.parse(bulkJson));
                  for (const item of parsed) {
                    await onCreateQuestion(item);
                  }
                  setBulkJson('');
                }, 'Batch import completed with separated answer keys.')
              }
              className="rounded-lg bg-[#c88a1e] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Validate & Import Batch
            </button>
          </div>
        </div>
      )}

      {/* BILLING & SUBSCRIPTIONS */}
      {activeTab === 'billing' && (
        <AdminBillingPanel
          locale={locale}
          isSuper={isSuper}
          canBilling={canBilling}
          busy={busy}
          products={products}
          users={users}
          subscriptions={subscriptions}
          payments={payments}
          browserNotifyPermission={browserNotifyPermission}
          soundEnabled={soundEnabled}
          onRequestBrowserNotify={onRequestBrowserNotify ?? (async () => undefined)}
          onToggleSound={onToggleSound ?? (() => undefined)}
          onRunAction={runAction}
          onApprovePayment={onApprovePayment}
          onApprovePendingAsComplimentary={onApprovePendingAsComplimentary}
          onRejectPayment={onRejectPayment}
          onRevokeSub={onRevokeSub}
          onGrantComplimentarySub={onGrantComplimentarySub}
          onUpdateProduct={onUpdateProduct}
        />
      )}

      {/* SECURITY & DEVICES */}
      {activeTab === 'security' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Account-Sharing & Security Alerts
            </h2>
            {securityEvents.length === 0 ? (
              <p className="text-sm text-slate-500">No security alerts recorded.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {securityEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{ev.summary}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {ev.userEmail || ev.userId} · {ev.eventType} · {ev.severity.toUpperCase()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            () => onResetDevices(ev.userId, 'Identity verified via support desk'),
                            'Student devices revoked and reset cleanly.',
                          )
                        }
                        className="rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs font-medium"
                      >
                        {t.resetDevices}
                      </button>
                      {!ev.resolved && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(() => onResolveEvent(ev.id), 'Alert marked resolved.')
                          }
                          className="rounded-md bg-[#0b2545] px-3 py-1 text-xs font-semibold text-white"
                        >
                          {t.resolveAlert}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isSuper && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  () => onSavePolicy({ ...policyDraft, maxActiveDevices: 1 }),
                  locale === 'ar'
                    ? 'تم حفظ سياسة الأجهزة وتسجيلها (جهاز واحد لكل الحسابات ما عدا المالك).'
                    : 'Security policy saved and audited (1 device max for all accounts except Owner).',
                );
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-w-2xl"
            >
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <ShieldCheck className="h-5 w-5 text-[#c88a1e]" />
                <h2 className="text-base font-semibold">Device Replacement Policy (Super Admin)</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500">
                    {locale === 'ar' ? 'أقصى عدد أجهزة (لغير المالك)' : 'Max Active Devices (Non-Owner)'}
                  </span>
                  <input
                    type="number"
                    value={1}
                    disabled
                    readOnly
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 px-3 py-2 font-mono text-sm text-slate-500 cursor-not-allowed"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">
                    {locale === 'ar' ? 'عدد التبديلات المسموحة' : 'Switches / Window'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={policyDraft.maxSwitchesPerWindow}
                    onChange={(e) =>
                      setPolicyDraft({
                        ...policyDraft,
                        maxSwitchesPerWindow: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">
                    {locale === 'ar' ? 'مدة الانتظار (يوم)' : 'Cooldown Window (days)'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={policyDraft.cooldownWindowDays}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, cooldownWindowDays: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm"
                  />
                </label>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {locale === 'ar'
                  ? 'حساب المالك فقط مسموح له بالدخول من أكثر من جهاز في نفس الوقت. باقي الحسابات (طلاب ومشرفين) مقفلة على جهاز واحد فقط. (0 = نقل الجهاز بموافقة الدعم فقط، 1 = تبديل ذاتي واحد كل فترة انتظار).'
                  : 'Only the Owner account is allowed to sign in from multiple devices simultaneously. All other accounts (students and staff) are locked to 1 active device. (0 = Support-Only lock, 1 = one self-service transfer per cooldown window).'}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#0b2545] dark:bg-[#c88a1e] px-5 py-2 text-xs font-semibold text-white"
                >
                  {t.savePolicy}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const locked = { ...policyDraft, maxActiveDevices: 1, maxSwitchesPerWindow: 0 };
                    setPolicyDraft(locked);
                    runAction(
                      () => onSavePolicy(locked),
                      locale === 'ar'
                        ? 'تم تفعيل القفل الكامل: نقل الجهاز بموافقة الدعم فقط.'
                        : 'Support-only device lock enabled (0 self-service switches).',
                    );
                  }}
                  className="rounded-lg border border-[#c2841a] px-4 py-2 text-xs font-semibold text-[#c2841a] dark:text-[#e2ac49] hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                >
                  {locale === 'ar' ? 'قفل كامل: بموافقة الدعم فقط' : 'Lock: Support-Only (0 Switches)'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ROLES & AUDIT LOG */}
      {activeTab === 'roles' && (
        <div className="space-y-6">
          {isSuper && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  () => onAssignRole(roleUid.trim(), roleEmail.trim(), roleValue),
                  `Assigned ${roleValue} to ${roleEmail}.`,
                );
                setRoleUid('');
                setRoleEmail('');
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-w-2xl"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Assign Staff Role (Super Admin Only)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  placeholder="User UID"
                  value={roleUid}
                  onChange={(e) => setRoleUid(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
                <input
                  required
                  type="email"
                  placeholder="Email"
                  value={roleEmail}
                  onChange={(e) => setRoleEmail(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <select
                  value={roleValue}
                  onChange={(e) => setRoleValue(e.target.value as UserRoleCode)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="student">Student</option>
                  <option value="support_staff">Support Staff</option>
                  <option value="academic_manager">Academic Content Manager</option>
                  <option value="qbank_manager">Question Bank Manager</option>
                  <option value="platform_admin">Platform Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#0b2545] px-4 py-2 text-xs font-semibold text-white"
              >
                Save Role Assignment
              </button>
              {roles.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                  {roles.map((r) => (
                    <div key={r.uid} className="flex justify-between font-mono text-slate-600 dark:text-slate-400">
                      <span>{r.email || r.uid}</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{r.role}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Immutable Audit Log
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {log.action} · <span className="font-normal text-slate-500">{log.note}</span>
                    </p>
                    <p className="font-mono text-slate-500">
                      {log.actorEmail} → {log.targetCollection}/{log.targetId}
                    </p>
                  </div>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <p className="py-4 text-slate-500">No privileged actions recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
