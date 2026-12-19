import React, { useMemo, useState } from 'react';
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
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { z } from 'zod';
import type {
  AcademicPlan,
  ActiveSession,
  AuditLog,
  Faculty,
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
import { formatEgp } from '../lib/securityLogic.ts';
import { PRESET_UNIVERSITIES, normalizeInstitutionKey } from '../lib/institutionRegistry.ts';

interface AdminConsoleProps {
  locale: Locale;
  actorRole: UserRoleCode;
  isSeeded: boolean;
  products: Product[];
  faculties: Faculty[];
  availablePlans: AcademicPlan[];
  modules: ModuleItem[];
  currentPlanVersion: number;
  users: UserProfile[];
  subscriptions: SubscriptionDoc[];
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
  onRejectPayment: (payment: PaymentDoc, sub: SubscriptionDoc) => Promise<void>;
  onRevokeSub: (sub: SubscriptionDoc, reason: string) => Promise<void>;
  onGrantComplimentarySub: (params: {
    targetUser: { uid: string; email: string; displayName: string };
    product: Product;
    durationDays: number;
    note?: string;
  }) => Promise<void>;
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
}

type AdminTab = 'overview' | 'plans' | 'qbank' | 'billing' | 'security' | 'roles';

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
  actorRole,
  isSeeded,
  products,
  faculties,
  availablePlans,
  modules,
  currentPlanVersion,
  users,
  subscriptions,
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
  onRejectPayment,
  onRevokeSub,
  onGrantComplimentarySub,
  onResetDevices,
  onResolveEvent,
  onSavePolicy,
  onPublishPlanVersion,
  onCreateQuestion,
  onAssignRole,
}) => {
  const t = getCopy(locale);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Pricing draft map (Super Admin only)
  const [priceDrafts, setPriceDrafts] = useState<
    Record<string, { priceEgp: number; compareAtEgp: string; durationDays: number; isActive: boolean }>
  >({});

  const getProductDraft = (p: Product) =>
    priceDrafts[p.id] ?? {
      priceEgp: p.priceEgp,
      compareAtEgp: p.compareAtEgp ? String(p.compareAtEgp) : '',
      durationDays: p.durationDays,
      isActive: p.isActive,
    };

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

  // Owner-only complimentary subscription grant form
  const [compUserUid, setCompUserUid] = useState('');
  const [compProductId, setCompProductId] = useState(products[0]?.id ?? 'prod_plan_y2_s1');
  const [compDurationDays, setCompDurationDays] = useState(180);
  const [compNote, setCompNote] = useState('');

  const isSuper = actorRole === 'super_admin';
  const canBilling = isSuper || actorRole === 'platform_admin';
  const canPlans = canBilling || actorRole === 'academic_manager';
  const canQBank = canBilling || actorRole === 'qbank_manager';
  const canSecurity = canBilling || actorRole === 'support_staff';

  const stats = useMemo(() => {
    const activeSubs = subscriptions.filter((s) => s.status === 'active');
    const pendingPays = payments.filter((p) => p.status === 'pending');
    const revenue = activeSubs.reduce((sum, s) => sum + s.priceEgp, 0);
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

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
      setFeedback({ kind: 'ok', text: successText });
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
            ['billing', t.tabBilling, canBilling || actorRole === 'support_staff'],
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
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-500">Pending Payment Proofs</span>
                  <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                    {stats.pendingPaysCount}
                  </span>
                </div>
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
        <div className="space-y-6">
          {isSuper && products.length > 0 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const target = users.find((u) => u.uid === (compUserUid || users[0]?.uid));
                const prod = products.find((p) => p.id === compProductId) ?? products[0];
                if (!target || !prod) return;
                runAction(async () => {
                  await onGrantComplimentarySub({
                    targetUser: {
                      uid: target.uid,
                      email: target.email,
                      displayName: target.displayName,
                    },
                    product: prod,
                    durationDays: compDurationDays,
                    note: compNote,
                  });
                  setCompNote('');
                }, locale === 'ar'
                  ? `تم تفعيل اشتراك ${prod.nameAr} مجانًا للحساب ${target.email} فورًا.`
                  : `Complimentary ${prod.nameEn} granted to ${target.email}.`);
              }}
              className="rounded-xl border border-[#0b2545]/20 dark:border-[#c88a1e]/40 bg-[#fdfaf3] dark:bg-[#11192a] p-6 space-y-4"
            >
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#c2841a] dark:text-[#e2ac49]">
                  {locale === 'ar' ? 'صلاحية المالك فقط · محمية بقواعد السيرفر' : 'Owner Only · Enforced Server-Side'}
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[#0b2545] dark:text-white">
                  {locale === 'ar'
                    ? 'منح اشتراك مجاني مباشر بدون دفع'
                    : 'Grant Direct Complimentary Subscription'}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {locale === 'ar'
                    ? 'اختر أي حساب مسجّل على المنصة (مثل حساب اختبار لك أو أحد أفراد فريقك) وفعّل له الخدمة المختارة فورًا بدون فورم دفع.'
                    : 'Pick any registered account and activate Planner, Question Bank, or Bundle immediately at 0 EGP.'}
                </p>
              </div>
              {users.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {locale === 'ar'
                    ? 'لا توجد حسابات مسجلة بعد — بمجرد تسجيل دخول أي حساب بـ Google سيظهر هنا.'
                    : 'No registered accounts yet — any Google account will appear here after signing in.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {locale === 'ar' ? 'الحساب المستهدف' : 'Target Account'}
                    </span>
                    <select
                      value={compUserUid || users[0]?.uid || ''}
                      onChange={(e) => setCompUserUid(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                    >
                      {users.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.email} ({u.displayName})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {locale === 'ar' ? 'الخدمة' : 'Service'}
                    </span>
                    <select
                      value={compProductId}
                      onChange={(e) => setCompProductId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {locale === 'ar' ? p.nameAr : p.nameEn}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {locale === 'ar' ? 'المدة (بالأيام)' : 'Duration (Days)'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={compDurationDays}
                      onChange={(e) => setCompDurationDays(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2 text-xs font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] disabled:opacity-50 transition-colors"
                  >
                    {locale === 'ar' ? 'تفعيل مجاني الآن' : 'Grant Free Access'}
                  </button>
                  <input
                    type="text"
                    maxLength={140}
                    value={compNote}
                    onChange={(e) => setCompNote(e.target.value)}
                    placeholder={
                      locale === 'ar'
                        ? 'ملاحظة اختيارية في سجل التدقيق (مثل: حساب اختبار / فريق العمل)'
                        : 'Optional audit note (e.g. test account / staff)'
                    }
                    className="md:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
              )}
            </form>
          )}

          {isSuper && products.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {locale === 'ar'
                    ? 'إدارة الأسعار ومدة الاشتراك (للمالك فقط)'
                    : 'Product Pricing & Duration (Super Admin Only)'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {locale === 'ar'
                    ? 'أي تعديل في السعر يُحفظ فورًا في قاعدة البيانات ويُسجَّل في سجل التدقيق وتُطبَّق الأسعار الجديدة على الطلبات الجديدة فقط.'
                    : 'Price updates apply immediately to new orders and are recorded in the immutable audit log.'}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {products.map((prod) => {
                  const draft = getProductDraft(prod);
                  return (
                    <div
                      key={prod.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {locale === 'ar' ? prod.nameAr : prod.nameEn}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {prod.planId ? `${prod.id} · ${prod.planId}` : prod.id}
                        </p>
                      </div>
                      <label className="block space-y-1 text-xs">
                        <span className="text-slate-500">
                          {locale === 'ar' ? 'السعر (ج.م)' : 'Price (EGP)'}
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={draft.priceEgp}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [prod.id]: { ...draft, priceEgp: Number(e.target.value) },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono text-sm"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <label className="block space-y-1">
                          <span className="text-slate-500">
                            {locale === 'ar' ? 'قبل الخصم' : 'Compare At'}
                          </span>
                          <input
                            type="number"
                            min={0}
                            placeholder="—"
                            value={draft.compareAtEgp}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [prod.id]: { ...draft, compareAtEgp: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-slate-500">
                            {locale === 'ar' ? 'المدة (يوم)' : 'Days'}
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            value={draft.durationDays}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [prod.id]: { ...draft, durationDays: Number(e.target.value) },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                          />
                        </label>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [prod.id]: { ...draft, isActive: e.target.checked },
                              }))
                            }
                          />
                          <span>{locale === 'ar' ? 'مفعّل للبيع' : 'Active'}</span>
                        </label>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              () =>
                                onUpdateProduct({
                                  product: prod,
                                  priceEgp: draft.priceEgp,
                                  compareAtEgp: draft.compareAtEgp
                                    ? Number(draft.compareAtEgp)
                                    : undefined,
                                  durationDays: draft.durationDays,
                                  isActive: draft.isActive,
                                }),
                              locale === 'ar'
                                ? `تم تحديث سعر ${prod.nameAr} إلى ${draft.priceEgp} ج.م.`
                                : `Updated ${prod.nameEn} price to ${draft.priceEgp} EGP.`,
                            )
                          }
                          className="rounded-md bg-[#0b2545] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#081c36] disabled:opacity-50"
                        >
                          {locale === 'ar' ? 'حفظ' : 'Save'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Pending Payment Proofs & Verification Queue
            </h2>
            {payments.length === 0 ? (
              <p className="text-sm text-slate-500">No payment records submitted yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                      <th className="py-2 text-start font-medium">Reference</th>
                      <th className="py-2 px-3 text-start font-medium">Student</th>
                      <th className="py-2 px-3 text-start font-medium">Provider</th>
                      <th className="py-2 px-3 text-end font-medium">Amount</th>
                      <th className="py-2 px-3 text-start font-medium">Status</th>
                      <th className="py-2 text-end font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {payments.map((pay) => {
                      const sub = subscriptions.find((s) => s.id === pay.subscriptionId);
                      return (
                        <tr key={pay.id}>
                          <td className="py-3 font-mono text-xs">{pay.externalRef}</td>
                          <td className="py-3 px-3 text-xs">{pay.userEmail}</td>
                          <td className="py-3 px-3 text-xs font-mono">{pay.provider}</td>
                          <td className="py-3 px-3 text-end font-mono tabular-nums">
                            {formatEgp(pay.amountEgp, locale)}
                          </td>
                          <td className="py-3 px-3 text-xs font-semibold uppercase">
                            <span
                              className={
                                pay.status === 'verified'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : pay.status === 'pending'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-rose-700 dark:text-rose-400'
                              }
                            >
                              {pay.status}
                            </span>
                          </td>
                          <td className="py-3 text-end space-x-2 rtl:space-x-reverse whitespace-nowrap">
                            {pay.status === 'pending' && sub && canBilling && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runAction(
                                      () => onApprovePayment(pay, sub),
                                      `Payment ${pay.externalRef} verified and entitlement granted.`,
                                    )
                                  }
                                  className="rounded-md bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                                >
                                  {t.approvePayment}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runAction(
                                      () => onRejectPayment(pay, sub),
                                      `Payment ${pay.externalRef} rejected.`,
                                    )
                                  }
                                  className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300"
                                >
                                  {t.rejectPayment}
                                </button>
                              </>
                            )}
                            {sub && sub.status === 'active' && canBilling && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    () => onRevokeSub(sub, 'Refunded / suspended by admin'),
                                    `Subscription ${sub.transactionRef} revoked immediately.`,
                                  )
                                }
                                className="rounded-md border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-400"
                              >
                                {t.refundSub}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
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
                runAction(() => onSavePolicy(policyDraft), 'Security policy saved and audited.');
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-w-2xl"
            >
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <ShieldCheck className="h-5 w-5 text-[#c88a1e]" />
                <h2 className="text-base font-semibold">Device Replacement Policy (Super Admin)</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500">Max Active Devices</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={policyDraft.maxActiveDevices}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, maxActiveDevices: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm"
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
                  ? '0 = قفل كامل (نقل الجهاز بموافقة الدعم الفني فقط). 1 = تبديل ذاتي واحد كل فترة انتظار.'
                  : '0 = Support-Only Lock (no self-service device transfers). 1 = one self-service transfer per cooldown window.'}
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
