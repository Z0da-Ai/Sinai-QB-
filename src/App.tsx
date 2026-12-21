import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, getRedirectResult, type User as FirebaseUser } from 'firebase/auth';
import {
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Globe,
  LayoutGrid,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth, logOut, reauthenticateWithGoogle, signInWithGoogle, testConnection } from './lib/firebase.ts';
import { getCopy } from './lib/i18n.ts';
import {
  adminApprovePayment,
  adminApprovePaymentById,
  adminApprovePendingAsComplimentary,
  adminAssignUserRole,
  adminCreateFullPlan,
  adminCreateQuestion,
  adminDeleteAccount,
  adminGrantComplimentarySubscription,
  adminPublishPlanVersion,
  adminRejectPayment,
  adminResetUserDevices,
  adminResolveSecurityEvent,
  adminRevokeSubscription,
  adminSaveSecurityPolicy,
  adminSetAccountStatus,
  adminSetFeatureAccess,
  adminUpdateProductPricing,
  completeDeviceSwitch,
  createExamAttempt,
  createPendingSubscriptionOrder,
  ensureUserProfileAndRole,
  fetchAdminOverviewData,
  fetchAllAcademicPlans,
  fetchMyCommercialState,
  fetchPlannerData,
  fetchPublicCatalog,
  fetchQuestionBankData,
  fetchExplanationsForQuestions,
  getProductModuleIds,
  getProductPlanId,
  getSecurityPolicy,
  isCatalogSeeded,
  needsArishMedPlanSync,
  needsGrade9PlansSync,
  needsMedY1QBankProductsSync,
  needsMedY2QBankProductsSync,
  needsRealCatalogCleanup,
  seedInitialCatalog,
  submitExamAttempt,
  respondToDeviceTransfer,
  requestDeviceTransfer,
  subscribeDeviceTransferStatus,
  subscribePendingDeviceTransfers,
  subscribePendingPayments,
  subscribeToActiveSession,
  syncArishMedY2S1OfficialPlan,
  syncGrade9OfficialPlans,
  syncMedY1QBankProducts,
  syncMedY2QBankProducts,
  syncRealCatalogOnly,
  toggleStudentTaskProgress,
  updateUserLocale,
  verifyAndRegisterDeviceSession,
  getTimestampMs,
  type DeviceSessionCheckResult,
  type DeviceTransferInfo,
  type DeviceTransferStatus,
} from './services/platformService.ts';
import {
  formatPaymentDateTime,
  formatProviderLabel,
  getBrowserNotifyPermission,
  getPaymentSoundEnabled,
  playPaymentChime,
  requestBrowserNotifyPermission,
  setPaymentSoundEnabled,
  showBrowserPaymentNotification,
} from './lib/paymentNotifications.ts';
import { formatEgp, isAccessWindowOpen } from './lib/securityLogic.ts';
import { OFFICIAL_QBANK_MODULE_IDS } from './lib/qbankCatalog.ts';
import {
  SUPPORT_HANDLE,
  SUPPORT_PHONE_DISPLAY,
  TELEGRAM_URL,
  WHATSAPP_URL,
} from './lib/contactConfig.ts';
import type {
  AcademicPlan,
  ActiveSession,
  AuditLog,
  DeviceTransferRequest,
  EntitlementDoc,
  ExamConfig,
  Faculty,
  Locale,
  LoginEvent,
  ModuleItem,
  PaymentDoc,
  PaymentProvider,
  PlanDay,
  PlanTask,
  PlanVersion,
  Product,
  QuestionItem,
  RegisteredDevice,
  SecurityEvent,
  SecurityPolicy,
  StudentAttempt,
  SubscriptionDoc,
  UserProfile,
  UserRoleCode,
  UserRoleDoc,
} from './types/domain.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { DeviceChallengeModal } from './components/DeviceChallengeModal.tsx';
import { DeviceTransferApprovalModal } from './components/DeviceTransferApprovalModal.tsx';
import { LandingStorefront } from './components/LandingStorefront.tsx';
import { PlannerWorkspace } from './components/PlannerWorkspace.tsx';
import { QuestionBankWorkspace } from './components/QuestionBankWorkspace.tsx';
import { AccountSecurityPanel } from './components/AccountSecurityPanel.tsx';
import { AdminConsole, type AdminTab } from './components/AdminConsole.tsx';

type View = 'catalog' | 'planner' | 'qbank' | 'account' | 'admin';
type OwnerPreviewMode = 'owner' | 'student_subscribed' | 'student_locked';

const LOGO_SRC = '/assets/aistudio/file_00000000bbc482108a46462e3d5b5e18_1fe23208.png';

const DEFAULT_POLICY: SecurityPolicy = {
  maxActiveDevices: 1,
  maxSwitchesPerWindow: 1,
  cooldownWindowDays: 30,
  idleTimeoutMinutes: 60,
  absoluteLifetimeDays: 14,
  updatedBy: 'default',
};

export default function App() {
  const [locale, setLocale] = useState<Locale>('ar');
  const [dark, setDark] = useState(false);
  const [view, setView] = useState<View>('catalog');
  const [ownerPreviewMode, setOwnerPreviewMode] = useState<OwnerPreviewMode>('owner');

  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRoleCode>('student');
  const [deviceState, setDeviceState] = useState<DeviceSessionCheckResult | null>(null);
  const [incomingTransfer, setIncomingTransfer] = useState<DeviceTransferRequest | null>(null);
  const [transferRespondBusy, setTransferRespondBusy] = useState(false);
  const [transferRespondError, setTransferRespondError] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [policy, setPolicy] = useState<SecurityPolicy>(DEFAULT_POLICY);
  const [isSeeded, setIsSeeded] = useState(false);
  const [pendingCheckoutProductId, setPendingCheckoutProductId] = useState<string | null>(null);
  const [catalogSyncVersion, setCatalogSyncVersion] = useState(0);
  const autoSyncedRef = useRef(false);

  const [entitlements, setEntitlements] = useState<EntitlementDoc[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionDoc[]>([]);
  const [devices, setDevices] = useState<RegisteredDevice[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [loginEvents, setLoginEvents] = useState<LoginEvent[]>([]);

  // Planner state
  const [plannerLoading, setPlannerLoading] = useState(false);
  const [availablePlans, setAvailablePlans] = useState<AcademicPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('plan_y2_s1');
  const [plan, setPlan] = useState<AcademicPlan | null>(null);
  const [planVersions, setPlanVersions] = useState<PlanVersion[]>([]);
  const [planDays, setPlanDays] = useState<PlanDay[]>([]);
  const [planTasks, setPlanTasks] = useState<PlanTask[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, boolean>>({});

  // QBank state
  const [qbankLoading, setQbankLoading] = useState(false);
  const [pendingQBankYear, setPendingQBankYear] = useState<1 | 2 | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [exams, setExams] = useState<ExamConfig[]>([]);
  const [attempts, setAttempts] = useState<StudentAttempt[]>([]);

  // Admin state
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminSubs, setAdminSubs] = useState<SubscriptionDoc[]>([]);
  const [adminEntitlements, setAdminEntitlements] = useState<EntitlementDoc[]>([]);
  const [adminPayments, setAdminPayments] = useState<PaymentDoc[]>([]);
  const [adminSecEvents, setAdminSecEvents] = useState<SecurityEvent[]>([]);
  const [adminSessions, setAdminSessions] = useState<ActiveSession[]>([]);
  const [adminAudits, setAdminAudits] = useState<AuditLog[]>([]);
  const [adminRoles, setAdminRoles] = useState<UserRoleDoc[]>([]);
  const [adminQuestions, setAdminQuestions] = useState<QuestionItem[]>([]);
  const [pendingAdminTab, setPendingAdminTab] = useState<AdminTab | null>(null);

  // Real-time staff payment confirmation notifications
  const [livePendingPayments, setLivePendingPayments] = useState<PaymentDoc[]>([]);
  const [paymentToast, setPaymentToast] = useState<PaymentDoc | null>(null);
  const [toastApproveBusy, setToastApproveBusy] = useState(false);
  const [toastApproveError, setToastApproveError] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getPaymentSoundEnabled());
  const [browserNotifyPerm, setBrowserNotifyPerm] = useState<
    NotificationPermission | 'unsupported'
  >(() => getBrowserNotifyPermission());
  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const initializedPendingRef = useRef(false);
  const baseTitleRef = useRef<string | null>(null);
  const notifMenuRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const t = getCopy(locale);

  useEffect(() => {
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    void testConnection();
    void fetchPublicCatalog().then((cat) => {
      setProducts(cat.products);
      setFaculties(cat.faculties);
      setModules(cat.modules);
      setAvailablePlans(cat.plans);
    });
  }, []);

  // Read the redirect sign-in result only once on mount.
  useEffect(() => {
    void getRedirectResult(auth).catch((error: any) => {
      if (error?.code === 'auth/unauthorized-domain') {
        const isAr = document.documentElement.lang === 'ar';
        const domain = typeof window !== 'undefined' ? window.location.hostname : 'رابط موقعك';
        const msg = isAr
          ? `⚠️ هذا النطاق (${domain}) غير مصرح به في Firebase Console!\n\nلحل المشكلة في دقيقة:\n1. افتح Firebase Console\n2. اذهب إلى Authentication -> Settings -> Authorized domains\n3. اضغط Add Domain وأضف: ${domain}`
          : `⚠️ Domain (${domain}) is not authorized in Firebase Console!\n\nTo fix:\n1. Open Firebase Console\n2. Authentication -> Settings -> Authorized domains\n3. Click Add Domain and add: ${domain}`;
        window.alert(msg);
      }
    });
  }, []);

  const refreshCommercial = useCallback(async (uid: string) => {
    const state = await fetchMyCommercialState(uid);
    setEntitlements(state.entitlements);
    setSubscriptions(state.subscriptions);
    setDevices(state.devices);
    setActiveSession(state.activeSession);
    setLoginEvents(state.loginEvents);
  }, []);

  const refreshAdmin = useCallback(async () => {
    const data = await fetchAdminOverviewData();
    setAdminUsers(data.users);
    setAdminSubs(data.subscriptions);
    setAdminEntitlements(data.entitlements);
    setAdminPayments(data.payments);
    setAdminSecEvents(data.securityEvents);
    setAdminSessions(data.activeSessions);
    setAdminAudits(data.auditLogs);
    setAdminRoles(data.roles);
    setAdminQuestions(data.allQuestions);
    setPolicy(data.policy);
    const [seeded, allPlans, cat] = await Promise.all([
      isCatalogSeeded(),
      fetchAllAcademicPlans(),
      fetchPublicCatalog(),
    ]);
    setIsSeeded(seeded);
    setAvailablePlans(allPlans);
    setProducts(cat.products);
    setFaculties(cat.faculties);
    setModules(cat.modules);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (!user) {
        setProfile(null);
        setRole('student');
        setDeviceState(null);
        setEntitlements([]);
        setSubscriptions([]);
        setDevices([]);
        setActiveSession(null);
        setLoginEvents([]);
        setAuthReady(true);
        return;
      }
      try {
        const [{ profile: prof, role: userRole }, pol, seeded] = await Promise.all([
          ensureUserProfileAndRole(user, locale),
          getSecurityPolicy(),
          isCatalogSeeded(),
        ]);
        setProfile(prof);
        setRole(userRole);
        setPolicy(pol);
        setIsSeeded(seeded);
        if (prof.preferredLocale && prof.preferredLocale !== locale) {
          setLocale(prof.preferredLocale);
        }
        if (prof.accountStatus === 'suspended' && userRole !== 'super_admin') {
          setDeviceState(null);
          setEntitlements([]);
          setSubscriptions([]);
          setDevices([]);
          setActiveSession(null);
          setLoginEvents([]);
          setPlanDays([]);
          setPlanTasks([]);
          setQuestions([]);
          setExams([]);
          return;
        }
        const devResult = await verifyAndRegisterDeviceSession(user, userRole === 'super_admin');
        setDeviceState(devResult);
        if (devResult.status === 'authorized') {
          await refreshCommercial(user.uid);
          if (userRole === 'super_admin' && !autoSyncedRef.current) {
            autoSyncedRef.current = true;
            void (async () => {
              try {
                let didSync = false;
                if (!seeded) {
                  await seedInitialCatalog(user.uid, user.email ?? '');
                  setIsSeeded(true);
                  didSync = true;
                } else {
                  if (await needsRealCatalogCleanup()) {
                    await syncRealCatalogOnly(user.uid, user.email ?? '');
                    didSync = true;
                  }
                  if (await needsArishMedPlanSync()) {
                    await syncArishMedY2S1OfficialPlan(user.uid, user.email ?? '');
                    didSync = true;
                  }
                  if (await needsGrade9PlansSync()) {
                    await syncGrade9OfficialPlans(user.uid, user.email ?? '');
                    didSync = true;
                  }
                  if (await needsMedY2QBankProductsSync()) {
                    await syncMedY2QBankProducts(user.uid, user.email ?? '');
                    didSync = true;
                  }
                  if (await needsMedY1QBankProductsSync()) {
                    await syncMedY1QBankProducts(user.uid, user.email ?? '');
                    didSync = true;
                  }
                }
                if (didSync) {
                  const cat = await fetchPublicCatalog();
                  setProducts(cat.products);
                  setFaculties(cat.faculties);
                  setModules(cat.modules);
                  setAvailablePlans(cat.plans);
                  setCatalogSyncVersion((v) => v + 1);
                }
              } catch (syncErr) {
                console.warn('Background official plan sync deferred:', syncErr);
              }
            })();
          }
        }
      } catch (err) {
        console.error('Auth initialization failed:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Active device listens for transfer requests and must approve them explicitly.
  // Owner account is exempt since it supports simultaneous multi-device sign-in.
  useEffect(() => {
    if (!fbUser || deviceState?.status !== 'authorized' || role === 'super_admin') {
      setIncomingTransfer(null);
      return;
    }
    const unsub = subscribePendingDeviceTransfers(fbUser.uid, deviceState.deviceId, (request) => {
      setTransferRespondError('');
      setIncomingTransfer(request);
    });
    return () => unsub();
  }, [fbUser, deviceState?.status, deviceState?.deviceId, role]);

  // Instant real-time kick-out when another device takes over or admin revokes session.
  // Super Admin owner stays exempt so multi-device store management never self-locks.
  useEffect(() => {
    if (!fbUser || !deviceState || deviceState.status !== 'authorized' || role === 'super_admin') {
      return;
    }
    const unsub = subscribeToActiveSession(fbUser.uid, deviceState.deviceId, () => {
      setEntitlements([]);
      setPlanDays([]);
      setPlanTasks([]);
      setQuestions([]);
      setExams([]);
      setDeviceState({
        status: 'session_replaced',
        deviceId: deviceState.deviceId,
        sessionShortId: '',
        riskLevel: 'high',
      });
    });
    return () => unsub();
  }, [fbUser, deviceState?.status, deviceState?.deviceId, role]);

  const isOwner = role === 'super_admin';

  const isAccountSuspended = Boolean(fbUser && !isOwner && profile?.accountStatus === 'suspended');

  const isStaff =
    !isAccountSuspended &&
    (role === 'super_admin' ||
      role === 'platform_admin' ||
      role === 'academic_manager' ||
      role === 'qbank_manager' ||
      role === 'support_staff');

  const canReceivePaymentAlerts =
    !isAccountSuspended &&
    (role === 'super_admin' || role === 'platform_admin' || role === 'support_staff');

  const canQuickApprovePayments =
    !isAccountSuspended && (role === 'super_admin' || role === 'platform_admin');

  const handleOpenBillingPanel = useCallback(() => {
    setNotifOpen(false);
    setPaymentToast(null);
    setToastApproveError('');
    setOwnerPreviewMode('owner');
    setPendingAdminTab('billing');
    setView('admin');
    if (isStaff) {
      void refreshAdmin();
    }
  }, [isStaff, refreshAdmin]);

  const handleQuickApproveFromToast = useCallback(
    async (payment: PaymentDoc) => {
      if (!fbUser || !canQuickApprovePayments) return;
      setToastApproveBusy(true);
      setToastApproveError('');
      try {
        const sub = adminSubs.find((s) => s.id === payment.subscriptionId);
        const durationDays = sub
          ? products.find((p) => p.id === sub.productId)?.durationDays
          : undefined;
        await adminApprovePaymentById({
          actorUid: fbUser.uid,
          actorEmail: fbUser.email ?? '',
          payment,
          durationDays,
        });
        setPaymentToast(null);
        if (view === 'admin') {
          await refreshAdmin();
        }
      } catch (err) {
        setToastApproveError(
          err instanceof Error
            ? err.message.slice(0, 120)
            : locale === 'ar'
              ? 'تعذر التفعيل المباشر، افتح لوحة المدفوعات.'
              : 'Could not approve directly; open billing.',
        );
      } finally {
        setToastApproveBusy(false);
      }
    },
    [fbUser, canQuickApprovePayments, adminSubs, products, view, refreshAdmin, locale],
  );

  const handleRequestBrowserNotify = useCallback(async () => {
    const next = await requestBrowserNotifyPermission();
    setBrowserNotifyPerm(next);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setPaymentSoundEnabled(next);
      return next;
    });
  }, []);

  // Global real-time listener: alerts ONLY when a customer submits a pending payment for activation
  useEffect(() => {
    if (
      !fbUser ||
      deviceState?.status !== 'authorized' ||
      !canReceivePaymentAlerts
    ) {
      setLivePendingPayments([]);
      setPaymentToast(null);
      setToastApproveError('');
      initializedPendingRef.current = false;
      seenPendingIdsRef.current.clear();
      return;
    }

    const unsub = subscribePendingPayments((pendingList) => {
      const onlyPending = pendingList.filter((p) => p.status === 'pending');
      setLivePendingPayments(onlyPending);

      if (!initializedPendingRef.current) {
        seenPendingIdsRef.current = new Set(onlyPending.map((p) => p.id));
        initializedPendingRef.current = true;
        return;
      }

      const newlyArrived = onlyPending.filter((p) => !seenPendingIdsRef.current.has(p.id));
      for (const p of onlyPending) {
        seenPendingIdsRef.current.add(p.id);
      }

      if (newlyArrived.length > 0) {
        const latest = newlyArrived[0];
        setToastApproveError('');
        setPaymentToast(latest);
        if (toastTimerRef.current) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
          setPaymentToast((curr) => (curr?.id === latest.id ? null : curr));
        }, 20000);

        playPaymentChime();
        showBrowserPaymentNotification({
          title:
            locale === 'ar'
              ? `تأكيد دفع بانتظار التفعيل · ${formatEgp(latest.amountEgp, 'ar')}`
              : `Payment confirmation · ${formatEgp(latest.amountEgp, 'en')}`,
          body: `${latest.userEmail} · ${formatProviderLabel(latest.provider, locale)} · ${latest.externalRef}`,
          tag: `sinai-pay-${latest.id}`,
          onClick: handleOpenBillingPanel,
        });

        // Refresh admin tables immediately so the new row & subscription appear live
        if (view === 'admin') {
          void refreshAdmin();
        }
      } else {
        // Auto-close toast if that payment was approved, rejected, or removed
        setPaymentToast((curr) =>
          curr && !onlyPending.some((p) => p.id === curr.id) ? null : curr,
        );
      }
    });

    return () => {
      unsub();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [fbUser, deviceState?.status, canReceivePaymentAlerts, locale, view, refreshAdmin, handleOpenBillingPanel]);

  // Reflect pending payment confirmations awaiting activation in the browser tab title
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (baseTitleRef.current === null) {
      baseTitleRef.current = document.title;
    }
    const base = baseTitleRef.current;
    if (canReceivePaymentAlerts && livePendingPayments.length > 0) {
      document.title =
        locale === 'ar'
          ? `(${livePendingPayments.length}) تأكيد دفع للتفعيل · ${base}`
          : `(${livePendingPayments.length}) Payment to activate · ${base}`;
    } else {
      document.title = base;
    }
  }, [canReceivePaymentAlerts, livePendingPayments.length, locale]);

  // Close notification dropdown on outside click
  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [notifOpen]);

  // Only active, unexpired access counts. Firestore rules enforce the same expiry check.
  const activeSubscriptions = useMemo(
    () => subscriptions.filter((s) => s.status === 'active' && isAccessWindowOpen(s.expiresAt)),
    [subscriptions],
  );

  const hasPlannerAccess =
    role === 'super_admin' ||
    role === 'platform_admin' ||
    role === 'academic_manager' ||
    entitlements.some(
      (e) =>
        e.featureKey === 'planner' &&
        e.status === 'active' &&
        isAccessWindowOpen(e.validUntil),
    );

  const hasQBankAccess =
    role === 'super_admin' ||
    role === 'platform_admin' ||
    role === 'qbank_manager' ||
    entitlements.some(
      (e) =>
        e.featureKey === 'question_bank' &&
        e.status === 'active' &&
        isAccessWindowOpen(e.validUntil),
    );

  // Per-plan access control: requires active 'planner' entitlement AND matching active subscription
  const unlockedPlanIds = useMemo(() => {
    const allIds = availablePlans.map((p) => p.id);
    if (isOwner) {
      return ownerPreviewMode === 'student_locked' ? [] : allIds;
    }
    if (role === 'platform_admin' || role === 'academic_manager') {
      return allIds;
    }
    if (!hasPlannerAccess) {
      return [];
    }
    const activeSubs = activeSubscriptions;
    if (activeSubs.some((s) => s.productId === 'prod_planner' || s.productId === 'prod_bundle')) {
      return allIds;
    }
    const ids = new Set<string>();
    for (const sub of activeSubs) {
      const prod = products.find((p) => p.id === sub.productId);
      const pid = getProductPlanId({ id: sub.productId, planId: prod?.planId });
      if (pid) ids.add(pid);
    }
    return Array.from(ids);
  }, [isOwner, ownerPreviewMode, role, hasPlannerAccess, availablePlans, activeSubscriptions, products]);

  // Per-module QBank access control: requires active 'question_bank' entitlement AND matching active subscription
  const unlockedQBankModuleIds = useMemo(() => {
    if (isOwner) {
      return ownerPreviewMode === 'student_locked' ? [] : OFFICIAL_QBANK_MODULE_IDS;
    }
    if (role === 'platform_admin' || role === 'qbank_manager') {
      return OFFICIAL_QBANK_MODULE_IDS;
    }
    if (!hasQBankAccess) {
      return [];
    }
    const activeSubs = activeSubscriptions;
    const ids = new Set<string>();
    for (const sub of activeSubs) {
      const prod = products.find((p) => p.id === sub.productId);
      for (const mid of getProductModuleIds({ id: sub.productId, moduleIds: prod?.moduleIds })) {
        ids.add(mid);
      }
    }
    return Array.from(ids);
  }, [isOwner, ownerPreviewMode, role, hasQBankAccess, activeSubscriptions, products]);

  const effectiveQBankAccess = isOwner
    ? ownerPreviewMode !== 'student_locked'
    : hasQBankAccess;

  const showAdminNav = isOwner ? ownerPreviewMode === 'owner' : isStaff;
  const isSelectedPlanUnlocked = unlockedPlanIds.includes(selectedPlanId);

  useEffect(() => {
    if (!fbUser || deviceState?.status !== 'authorized') return;
    if (view === 'planner' && isSelectedPlanUnlocked) {
      setPlannerLoading(true);
      void fetchPlannerData(fbUser.uid, selectedPlanId)
        .then((d) => {
          setAvailablePlans(d.availablePlans);
          setPlan(d.plan);
          if (d.plan && d.plan.id !== selectedPlanId) {
            setSelectedPlanId(d.plan.id);
          }
          setPlanVersions(d.versions);
          setPlanDays(d.days);
          setPlanTasks(d.tasks);
          setProgressMap(d.progressMap);
        })
        .catch(console.error)
        .finally(() => setPlannerLoading(false));
    }
    if (view === 'qbank' && hasQBankAccess) {
      setQbankLoading(true);
      void fetchQuestionBankData(fbUser.uid)
        .then((d) => {
          setQuestions(d.questions);
          setExams(d.exams);
          setAttempts(d.attempts);
        })
        .catch(console.error)
        .finally(() => setQbankLoading(false));
    }
    if (view === 'admin' && isStaff) {
      void refreshAdmin();
    }
  }, [
    view,
    fbUser,
    deviceState?.status,
    isSelectedPlanUnlocked,
    hasQBankAccess,
    isStaff,
    selectedPlanId,
    catalogSyncVersion,
    refreshAdmin,
  ]);

  const handleSubscribeProduct = useCallback((productId: string) => {
    setPendingCheckoutProductId(productId);
    setView('catalog');
    window.setTimeout(() => {
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const handleSubscribePlan = useCallback(
    (planId: string) => {
      // Prefer the standalone study plan package when clicking from a locked plan
      const targetProd =
        products.find(
          (p) => p.isActive && p.code === 'academic_planner' && getProductPlanId(p) === planId,
        ) ?? products.find((p) => p.isActive && getProductPlanId(p) === planId);
      setPendingCheckoutProductId(targetProd?.id ?? null);
      setView('catalog');
      window.setTimeout(() => {
        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    },
    [products],
  );

  const handleOpenPlan = useCallback((planId: string) => {
    setSelectedPlanId(planId);
    setView('planner');
  }, []);

  const handleOpenQBankYear = useCallback((year: 1 | 2) => {
    setPendingQBankYear(year);
    setView('qbank');
  }, []);

  const handleToggleLocale = () => {
    const next: Locale = locale === 'en' ? 'ar' : 'en';
    setLocale(next);
    if (fbUser) {
      void updateUserLocale(fbUser.uid, next);
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (error: any) {
      console.error('Sign in failed:', error);
      if (error?.code === 'auth/unauthorized-domain') {
        const domain = typeof window !== 'undefined' ? window.location.hostname : 'رابط موقعك على Vercel';
        const msg = locale === 'ar'
          ? `⚠️ دومين الموقع (${domain}) غير مصرح به في Firebase Console!\n\nلحل المشكلة في دقيقة واحدة:\n1. افتح Firebase Console على مشروعك (gen-lang-client-0231262144)\n2. اذهب إلى Authentication ➡️ Settings ➡️ Authorized domains\n3. اضغط Add Domain واكتب: ${domain}\n\nوبعدها سيعمل تسجيل الدخول عبر Google فوراً وبشكل طبيعي!`
          : `⚠️ Domain (${domain}) is not authorized in Firebase Console!\n\nTo fix:\n1. Open Firebase Console (gen-lang-client-0231262144)\n2. Go to Authentication ➡️ Settings ➡️ Authorized domains\n3. Click "Add domain" and enter: ${domain}`;
        window.alert(msg);
        return;
      }
      const msg = locale === 'ar'
        ? 'تعذر تسجيل الدخول عبر Google. قد تكون النافذة المنبثقة محظورة من المتصفح، يرجى السماح بالنوافذ المنبثقة أو فتح التطبيق في نافذة جديدة.'
        : 'Google Sign-In failed. Popups might be blocked by your browser. Please allow popups or open in a new tab.';
      window.alert(msg);
    }
  };

  const handleVerifyAndRequestTransfer = useCallback(async (): Promise<DeviceTransferInfo> => {
    if (!fbUser) throw new Error('NOT_SIGNED_IN');
    await reauthenticateWithGoogle();
    return requestDeviceTransfer(fbUser);
  }, [fbUser]);

  const handleWatchTransfer = useCallback(
    (requestId: string, onChange: (status: DeviceTransferStatus) => void) =>
      subscribeDeviceTransferStatus(requestId, onChange),
    [],
  );

  const handleCompleteDeviceSwitch = useCallback(async (requestId: string) => {
    if (!fbUser) return;
    const newSessionShort = await completeDeviceSwitch(fbUser, requestId);
    setDeviceState({
      status: 'authorized',
      deviceId: deviceState?.deviceId ?? 'active',
      sessionShortId: newSessionShort,
      riskLevel: 'low',
    });
    await refreshCommercial(fbUser.uid);
  }, [fbUser, deviceState?.deviceId, refreshCommercial]);

  const handleRespondTransfer = async (approve: boolean) => {
    if (!fbUser || !incomingTransfer) return;
    setTransferRespondBusy(true);
    setTransferRespondError('');
    try {
      await respondToDeviceTransfer(fbUser, incomingTransfer.id, approve);
      setIncomingTransfer(null);
    } catch {
      setTransferRespondError(t.transferRespondError);
    } finally {
      setTransferRespondBusy(false);
    }
  };

  const handleSubmitOrder = async (params: {
    product: Product;
    provider: PaymentProvider;
    externalRef: string;
    receiptNote: string;
  }) => {
    if (!fbUser) return;
    await createPendingSubscriptionOrder({
      uid: fbUser.uid,
      email: fbUser.email ?? '',
      displayName: profile?.displayName ?? fbUser.displayName ?? 'Student',
      product: params.product,
      provider: params.provider,
      externalRef: params.externalRef,
      receiptNote: params.receiptNote,
    });
    await refreshCommercial(fbUser.uid);
  };

  const handleToggleTask = async (stableTaskKey: string, nextVal: boolean) => {
    if (!fbUser) return;
    setProgressMap((prev) => ({ ...prev, [stableTaskKey]: nextVal }));
    try {
      await toggleStudentTaskProgress(
        fbUser.uid,
        plan?.id ?? selectedPlanId,
        stableTaskKey,
        nextVal,
      );
    } catch {
      setProgressMap((prev) => ({ ...prev, [stableTaskKey]: !nextVal }));
    }
  };

  const isDeviceBlocked =
    !isOwner &&
    Boolean(fbUser) &&
    deviceState !== null &&
    (deviceState.status === 'challenge_required' ||
      deviceState.status === 'cooldown_blocked' ||
      deviceState.status === 'session_replaced');

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#faf8f4] dark:bg-[#070d19] text-[#0b2545] dark:text-[#f1efe9] flex flex-col pb-16 md:pb-0">
      {!isOwner && incomingTransfer && fbUser && deviceState?.status === 'authorized' && (
        <DeviceTransferApprovalModal
          locale={locale}
          requesterLabel={incomingTransfer.requesterLabel}
          busy={transferRespondBusy}
          error={transferRespondError}
          onApprove={() => void handleRespondTransfer(true)}
          onDeny={() => void handleRespondTransfer(false)}
        />
      )}
      {/* Crisp 3-Zone Top Bar (Compact 56px mobile, 68px desktop) */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-[#faf8f4]/92 dark:bg-[#070d19]/92 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 h-14 sm:h-[68px] flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Seamless Brand Mark + Wordmark */}
          <button
            type="button"
            onClick={() => setView('catalog')}
            className="inline-flex items-center gap-2 sm:gap-2.5 text-base sm:text-lg font-extrabold tracking-tight text-[#0b2545] dark:text-white whitespace-nowrap shrink-0"
          >
            <img
              src={LOGO_SRC}
              alt="Sinai QB"
              className="h-9 w-9 sm:h-10 sm:w-10 object-contain shrink-0 mix-blend-multiply dark:mix-blend-normal dark:bg-white dark:rounded-lg dark:p-0.5"
            />
            <span className="tracking-tight">
              Sinai <span className="text-[#c2841a] dark:text-[#e2ac49]">QB</span>
            </span>
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setView('catalog')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0b2545] dark:hover:text-white ${
                view === 'catalog'
                  ? 'text-[#0b2545] dark:text-white font-semibold underline underline-offset-8 decoration-2 decoration-[#c2841a] dark:decoration-[#e2ac49]'
                  : ''
              }`}
            >
              {t.navCatalog}
            </button>
            <button
              type="button"
              onClick={() => setView('qbank')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0b2545] dark:hover:text-white ${
                view === 'qbank'
                  ? 'text-[#0b2545] dark:text-white font-semibold underline underline-offset-8 decoration-2 decoration-[#c2841a] dark:decoration-[#e2ac49]'
                  : ''
              }`}
            >
              {t.navQBank}
            </button>
            <button
              type="button"
              onClick={() => setView('planner')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0b2545] dark:hover:text-white ${
                view === 'planner'
                  ? 'text-[#0b2545] dark:text-white font-semibold underline underline-offset-8 decoration-2 decoration-[#c2841a] dark:decoration-[#e2ac49]'
                  : ''
              }`}
            >
              {t.navPlanner}
            </button>
            {fbUser && (
              <button
                type="button"
                onClick={() => setView('account')}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0b2545] dark:hover:text-white ${
                  view === 'account'
                    ? 'text-[#0b2545] dark:text-white font-semibold underline underline-offset-8 decoration-2 decoration-[#c2841a] dark:decoration-[#e2ac49]'
                    : ''
                }`}
              >
                {t.navSecurity}
              </button>
            )}
            {fbUser && showAdminNav && (
              <button
                type="button"
                onClick={() => setView('admin')}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0b2545] dark:hover:text-white ${
                  view === 'admin'
                    ? 'text-[#0b2545] dark:text-white font-semibold underline underline-offset-8 decoration-2 decoration-[#c2841a] dark:decoration-[#e2ac49]'
                    : ''
                }`}
              >
                {t.navAdmin}
                {canReceivePaymentAlerts && livePendingPayments.length > 0
                  ? ` (${livePendingPayments.length})`
                  : ''}
              </button>
            )}
          </nav>

          {/* Zone 3: Compact Primary Action + Utility */}
          <div className="flex items-center gap-2 shrink-0">
            {fbUser && canReceivePaymentAlerts && (
              <div ref={notifMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  title={locale === 'ar' ? 'إشعارات الدفع' : 'Payment notifications'}
                  aria-label={locale === 'ar' ? 'إشعارات الدفع' : 'Payment notifications'}
                  className="relative rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {livePendingPayments.length > 0 && (
                    <span className="absolute -top-0.5 -end-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center leading-none">
                      {livePendingPayments.length > 9 ? '9+' : livePendingPayments.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute end-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {locale === 'ar'
                          ? `طلبات الدفع الجديدة (${livePendingPayments.length})`
                          : `Pending payments (${livePendingPayments.length})`}
                      </span>
                      <button
                        type="button"
                        onClick={handleToggleSound}
                        title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                        className="p-1 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {soundEnabled ? (
                          <Volume2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>
                    </div>

                    {livePendingPayments.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        {locale === 'ar'
                          ? 'مفيش طلبات دفع بانتظار المراجعة حالياً.'
                          : 'No pending payments right now.'}
                      </p>
                    ) : (
                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                        {livePendingPayments.slice(0, 6).map((p) => {
                          const dt = formatPaymentDateTime(getTimestampMs(p.createdAt), locale);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={handleOpenBillingPanel}
                              className="w-full px-4 py-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {p.userEmail}
                                </span>
                                <span className="text-xs font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400 shrink-0">
                                  {formatEgp(p.amountEgp, locale)}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {formatProviderLabel(p.provider, locale)} ·{' '}
                                <span dir="ltr" className="font-mono">
                                  {p.externalRef}
                                </span>{' '}
                                · {dt.relative}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-2">
                      {browserNotifyPerm === 'default' ? (
                        <button
                          type="button"
                          onClick={() => void handleRequestBrowserNotify()}
                          className="text-[11px] font-semibold text-[#c2841a] dark:text-[#e2ac49] hover:underline underline-offset-4"
                        >
                          {locale === 'ar' ? 'تفعيل إشعارات المتصفح' : 'Enable browser alerts'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {browserNotifyPerm === 'granted'
                            ? locale === 'ar'
                              ? 'إشعارات المتصفح مفعّلة'
                              : 'Browser alerts on'
                            : locale === 'ar'
                              ? 'تنبيه داخل الموقع'
                              : 'In-app alerts only'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleOpenBillingPanel}
                        className="text-xs font-bold text-[#0b2545] dark:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                      >
                        {locale === 'ar' ? 'لوحة المدفوعات' : 'Open billing'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={handleToggleLocale}
              title="Toggle Arabic / English"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Globe className="h-4 w-4" />
              <span>{locale === 'ar' ? 'EN' : 'ع'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              title="Toggle Theme"
              className="rounded-lg p-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {fbUser ? (
              <button
                type="button"
                onClick={() => void logOut()}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {t.signOut}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="rounded-lg bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] transition-colors whitespace-nowrap shrink-0"
              >
                {t.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Super Admin Owner Preview Bar (Visible ONLY to the platform owner) */}
      {fbUser && isOwner && (
        <div className="w-full border-b border-[#c88a1e]/30 bg-[#0b2545] text-white">
          <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 max-w-full">
              <span className="font-bold text-[#f0c775]">
                {locale === 'ar' ? 'وضع المالك (ظاهر لك فقط):' : 'Owner View (Only visible to you):'}
              </span>
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-white/10 p-1 max-w-full">
                {(
                  [
                    ['owner', locale === 'ar' ? 'المالك (كل شيء مفتوح)' : 'Owner (Full Access)'],
                    ['student_subscribed', locale === 'ar' ? 'معاينة طالب مشترك' : 'Subscribed Student'],
                    ['student_locked', locale === 'ar' ? 'معاينة طالب غير مشترك' : 'Locked Student'],
                  ] as Array<[OwnerPreviewMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setOwnerPreviewMode(mode);
                      if (mode !== 'owner' && view === 'admin') {
                        setView('catalog');
                      }
                    }}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                      ownerPreviewMode === mode
                        ? 'bg-[#c88a1e] text-white'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-semibold text-slate-200">
              <button
                type="button"
                onClick={() => setView('planner')}
                className="hover:text-[#f0c775] underline underline-offset-4 transition-colors"
              >
                {locale === 'ar' ? 'افتح خطة المذاكرة' : 'Open Study Plan'}
              </button>
              <span className="text-white/30">·</span>
              <button
                type="button"
                onClick={() => setView('qbank')}
                className="hover:text-[#f0c775] underline underline-offset-4 transition-colors"
              >
                {locale === 'ar' ? 'افتح بنك الأسئلة' : 'Open Question Bank'}
              </button>
              <span className="text-white/30">·</span>
              <button
                type="button"
                onClick={() => {
                  setOwnerPreviewMode('owner');
                  setView('admin');
                }}
                className="hover:text-[#f0c775] underline underline-offset-4 transition-colors"
              >
                {locale === 'ar' ? 'لوحة الإدارة' : 'Admin Console'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content — Full-bleed for Landing Storefront, Contained for Workspaces */}
      <main
        className={`flex-1 w-full ${
          view === 'catalog' && !isDeviceBlocked && !isAccountSuspended
            ? ''
            : 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8'
        }`}
      >
        <ErrorBoundary>
          {!authReady ? (
            <div className="py-28 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <div className="h-7 w-7 rounded-full border-2 border-[#0b2545]/20 border-t-[#c2841a] animate-spin" />
              <span>{locale === 'ar' ? 'جاري تحميل المنصة...' : 'Loading Sinai QB...'}</span>
            </div>
          ) : isAccountSuspended ? (
            <div className="mx-auto max-w-md py-20">
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
                <div className="mx-auto h-11 w-11 rounded-full bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center text-rose-700 dark:text-rose-400">
                  <UserX className="h-5 w-5" />
                </div>
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                  {locale === 'ar' ? 'تم إلغاء تفعيل هذا الحساب' : 'Account Deactivated'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {locale === 'ar'
                    ? 'تم إيقاف الحساب وإلغاء اشتراكاته من قبل إدارة المنصة. للمساعدة أو الاستفسار يرجى التواصل مع الدعم الفني.'
                    : 'Your account has been deactivated and its subscriptions revoked by platform administration. Please contact support for assistance.'}
                </p>
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void logOut()}
                    className="rounded-lg bg-[#0b2545] dark:bg-[#c88a1e] px-5 py-2 text-xs font-semibold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] transition-colors"
                  >
                    {t.signOut}
                  </button>
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    {locale === 'ar' ? 'تواصل مع الدعم' : 'Contact Support'}
                  </a>
                </div>
              </div>
            </div>
          ) : isDeviceBlocked && deviceState ? (
            <DeviceChallengeModal
              locale={locale}
              status={
                deviceState.status === 'session_replaced'
                  ? 'session_replaced'
                  : deviceState.status === 'cooldown_blocked'
                    ? 'cooldown_blocked'
                    : 'challenge_required'
              }
              activeDeviceLabel={deviceState.activeDeviceLabel}
              remainingCooldownDays={deviceState.remainingCooldownDays}
              onVerifyAndRequest={handleVerifyAndRequestTransfer}
              onWatchTransfer={handleWatchTransfer}
              onCompleteSwitch={handleCompleteDeviceSwitch}
              onSignOut={() => void logOut()}
            />
          ) : view === 'catalog' ? (
            <LandingStorefront
              locale={locale}
              isAuthenticated={Boolean(fbUser)}
              userUid={fbUser?.uid ?? 'guest'}
              userDisplayName={profile?.displayName ?? fbUser?.displayName ?? ''}
              unlockedPlanIds={unlockedPlanIds}
              unlockedQBankModuleIds={unlockedQBankModuleIds}
              hasQBankAccess={effectiveQBankAccess}
              products={products}
              entitlements={
                ownerPreviewMode === 'student_locked'
                  ? []
                  : entitlements.filter(
                      (e) => e.status === 'active' && isAccessWindowOpen(e.validUntil),
                    )
              }
              subscriptions={ownerPreviewMode === 'student_locked' ? [] : subscriptions}
              initialCheckoutProductId={pendingCheckoutProductId}
              onClearInitialCheckout={() => setPendingCheckoutProductId(null)}
              onSignIn={() => void handleSignIn()}
              onSubmitOrder={handleSubmitOrder}
              onNavigate={(v) => setView(v)}
              onOpenPlan={handleOpenPlan}
              onOpenQBankYear={handleOpenQBankYear}
            />
          ) : view === 'planner' ? (
            <PlannerWorkspace
              locale={locale}
              unlockedPlanIds={unlockedPlanIds}
              loading={plannerLoading}
              faculties={faculties}
              availablePlans={availablePlans}
              products={products}
              plan={
                isSelectedPlanUnlocked
                  ? plan
                  : availablePlans.find((p) => p.id === selectedPlanId) ?? null
              }
              versions={isSelectedPlanUnlocked ? planVersions : []}
              modules={modules}
              days={isSelectedPlanUnlocked ? planDays : []}
              tasks={isSelectedPlanUnlocked ? planTasks : []}
              progressMap={progressMap}
              onSelectPlan={setSelectedPlanId}
              onToggleTask={handleToggleTask}
              onSubscribePlan={handleSubscribePlan}
            />
          ) : view === 'qbank' ? (
            <QuestionBankWorkspace
              locale={locale}
              unlockedModuleIds={unlockedQBankModuleIds}
              canRecordCloudAttempt={Boolean(fbUser && hasQBankAccess && ownerPreviewMode !== 'student_locked')}
              loading={qbankLoading}
              userDisplayName={profile?.displayName ?? fbUser?.displayName ?? 'Student'}
              userUid={fbUser?.uid ?? 'guest'}
              userEmail={fbUser?.email ?? ''}
              sessionShortId={deviceState?.sessionShortId ?? 's_active'}
              products={products}
              modules={modules}
              questions={questions}
              exams={exams}
              attempts={attempts}
              onLoadExplanations={fetchExplanationsForQuestions}
              onStartAttempt={(params) =>
                createExamAttempt({
                  userId: fbUser!.uid,
                  ...params,
                })
              }
              onSubmitAttempt={async (params) => {
                await submitExamAttempt(params);
                const refreshed = await fetchQuestionBankData(fbUser!.uid);
                setAttempts(refreshed.attempts);
              }}
              onSubscribeProduct={handleSubscribeProduct}
              initialYearFilter={pendingQBankYear}
              onClearInitialYearFilter={() => setPendingQBankYear(null)}
              onGoToCatalog={() => {
                setView('catalog');
                window.setTimeout(() => {
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }}
            />
          ) : view === 'account' && fbUser ? (
            <AccountSecurityPanel
              locale={locale}
              email={fbUser.email ?? ''}
              displayName={profile?.displayName ?? fbUser.displayName ?? 'Student'}
              role={role}
              products={products}
              entitlements={entitlements}
              subscriptions={subscriptions}
              devices={devices}
              activeSession={activeSession}
              loginEvents={loginEvents}
              policy={policy}
            />
          ) : view === 'admin' && fbUser && isStaff ? (
            <AdminConsole
              locale={locale}
              actorUid={fbUser.uid}
              actorRole={role}
              isSeeded={isSeeded}
              products={products}
              faculties={faculties}
              availablePlans={availablePlans}
              modules={modules}
              currentPlanVersion={plan?.versionNumber ?? 1}
              users={adminUsers}
              subscriptions={adminSubs}
              entitlements={adminEntitlements}
              payments={adminPayments}
              securityEvents={adminSecEvents}
              activeSessions={adminSessions}
              auditLogs={adminAudits}
              roles={adminRoles}
              allQuestions={adminQuestions}
              policy={policy}
              onRefresh={refreshAdmin}
              onSeedCatalog={() => seedInitialCatalog(fbUser.uid, fbUser.email ?? '')}
              onSyncRealCatalog={async () => {
                await syncRealCatalogOnly(fbUser.uid, fbUser.email ?? '');
                await syncArishMedY2S1OfficialPlan(fbUser.uid, fbUser.email ?? '');
                await syncGrade9OfficialPlans(fbUser.uid, fbUser.email ?? '');
                setCatalogSyncVersion((v) => v + 1);
              }}
              onCreateFullPlan={async (params) => {
                await adminCreateFullPlan({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  ...params,
                });
              }}
              onUpdateProduct={async (params) => {
                await adminUpdateProductPricing({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  ...params,
                });
              }}
              onApprovePayment={(pay, sub) =>
                adminApprovePayment({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  payment: pay,
                  subscription: sub,
                  durationDays: products.find((p) => p.id === sub.productId)?.durationDays,
                }).then(() => undefined)
              }
              onApprovePendingAsComplimentary={async (pay, sub) => {
                const res = await adminApprovePendingAsComplimentary({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  payment: pay,
                  subscription: sub,
                  durationDays: products.find((p) => p.id === sub.productId)?.durationDays,
                });
                setPaymentToast((curr) => (curr?.id === pay.id ? null : curr));
                return res;
              }}
              onRejectPayment={(pay, sub) =>
                adminRejectPayment({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  payment: pay,
                  subscription: sub,
                })
              }
              onRevokeSub={(sub, reason) =>
                adminRevokeSubscription({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  subscription: sub,
                  reason,
                })
              }
              onSetFeatureAccess={(targetUser, featureKey, nextStatus) =>
                adminSetFeatureAccess({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  targetUser,
                  featureKey,
                  status: nextStatus,
                })
              }
              onToggleAccountStatus={async (targetUser, nextStatus) => {
                const res = await adminSetAccountStatus({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  targetUser,
                  accountStatus: nextStatus,
                });
                if (nextStatus === 'suspended') {
                  setPaymentToast((curr) => (curr?.userId === targetUser.uid ? null : curr));
                }
                return res;
              }}
              onDeleteAccount={async (targetUser) => {
                const res = await adminDeleteAccount({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  targetUser,
                });
                setPaymentToast((curr) => (curr?.userId === targetUser.uid ? null : curr));
                return res;
              }}
              onGrantComplimentarySub={(params) =>
                adminGrantComplimentarySubscription({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  ...params,
                })
              }
              onResetDevices={(targetUserId, reason) =>
                adminResetUserDevices({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  targetUserId,
                  reason,
                })
              }
              onResolveEvent={(eventId) => adminResolveSecurityEvent(fbUser.uid, eventId)}
              onSavePolicy={(pol) =>
                adminSaveSecurityPolicy(fbUser.uid, fbUser.email ?? '', pol)
              }
              onPublishPlanVersion={async (params) => {
                await adminPublishPlanVersion({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  ...params,
                });
              }}
              onCreateQuestion={async (params) => {
                await adminCreateQuestion({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  ...params,
                });
              }}
              onAssignRole={(targetUid, targetEmail, targetRole) =>
                adminAssignUserRole({
                  actorUid: fbUser.uid,
                  actorEmail: fbUser.email ?? '',
                  targetUid,
                  targetEmail,
                  role: targetRole,
                })
              }
              initialTab={pendingAdminTab}
              onClearInitialTab={() => setPendingAdminTab(null)}
              livePendingCount={livePendingPayments.length}
              browserNotifyPermission={browserNotifyPerm}
              soundEnabled={soundEnabled}
              onRequestBrowserNotify={handleRequestBrowserNotify}
              onToggleSound={handleToggleSound}
            />
          ) : null}
        </ErrorBoundary>
      </main>

      {/* Real-time New Payment Confirmation Toast (Fires strictly when a student confirms payment for activation) */}
      {paymentToast && canReceivePaymentAlerts && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-16 md:bottom-5 end-4 sm:end-5 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 shadow-xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Bell className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {locale === 'ar'
                    ? `تأكيد دفع جديد · ${formatEgp(paymentToast.amountEgp, 'ar')}`
                    : `Payment confirmation · ${formatEgp(paymentToast.amountEgp, 'en')}`}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {paymentToast.userEmail}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {formatProviderLabel(paymentToast.provider, locale)} ·{' '}
                  <span dir="ltr" className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                    {paymentToast.externalRef}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPaymentToast(null)}
              aria-label={locale === 'ar' ? 'إغلاق' : 'Dismiss'}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {toastApproveError && (
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
              {toastApproveError}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {canQuickApprovePayments && (
              <button
                type="button"
                disabled={toastApproveBusy}
                onClick={() => void handleQuickApproveFromToast(paymentToast)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {toastApproveBusy
                    ? locale === 'ar'
                      ? 'جاري التفعيل...'
                      : 'Activating...'
                    : locale === 'ar'
                      ? 'اعتماد وتفعيل الآن'
                      : 'Approve & Activate'}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={toastApproveBusy}
              onClick={handleOpenBillingPanel}
              className="rounded-lg bg-[#0b2545] dark:bg-[#c88a1e] px-3 py-2 text-xs font-semibold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] transition-colors whitespace-nowrap"
            >
              {locale === 'ar' ? 'مراجعة' : 'Review'}
            </button>
            <button
              type="button"
              onClick={() => setPaymentToast(null)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
            >
              {locale === 'ar' ? 'لاحقًا' : 'Later'}
            </button>
          </div>
        </div>
      )}

      {/* Flagship Deep Navy Editorial Footer */}
      <footer className="bg-[#07192f] text-slate-300 border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-6 space-y-3">
            <div className="inline-flex items-center gap-3">
              <img
                src={LOGO_SRC}
                alt="Sinai QB"
                className="h-9 w-9 object-contain rounded-lg bg-white p-0.5 shrink-0"
              />
              <span className="text-lg font-extrabold tracking-tight text-white">
                Sinai <span className="text-[#e2ac49]">QB</span>
              </span>
            </div>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              {t.facultySubtitle}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#e2ac49]">
              {locale === 'ar' ? 'الأقسام' : 'Navigation'}
            </p>
            <div className="flex flex-col items-start gap-2 text-slate-300">
              <button
                type="button"
                onClick={() => setView('catalog')}
                className="hover:text-white transition-colors"
              >
                {t.navCatalog}
              </button>
              <button
                type="button"
                onClick={() => setView('qbank')}
                className="hover:text-white transition-colors"
              >
                {t.navQBank}
              </button>
              <button
                type="button"
                onClick={() => setView('planner')}
                className="hover:text-white transition-colors"
              >
                {t.navPlanner}
              </button>
            </div>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#e2ac49]">
              {locale === 'ar' ? 'الدفع والدعم الفني' : 'Payments & Support'}
            </p>
            <p className="text-slate-400 leading-relaxed">
              Vodafone Cash · InstaPay
            </p>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-semibold">
              <span dir="ltr" className="text-white">
                {SUPPORT_PHONE_DISPLAY}
              </span>
              <span className="text-slate-600">·</span>
              <span dir="ltr" className="text-[#e2ac49]">
                {SUPPORT_HANDLE}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 hover:text-emerald-300 underline underline-offset-4 transition-colors"
              >
                {locale === 'ar' ? 'واتساب' : 'WhatsApp'} ({SUPPORT_HANDLE})
              </a>
              <span className="text-slate-600">·</span>
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 hover:text-sky-300 underline underline-offset-4 transition-colors"
              >
                {locale === 'ar' ? 'تليجرام' : 'Telegram'} ({SUPPORT_HANDLE})
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              {locale === 'ar'
                ? '© 2026 منصة Sinai QB — جميع الحقوق محفوظة'
                : '© 2026 Sinai QB — All rights reserved'}
            </span>
            <span>
              {locale === 'ar'
                ? 'سيناء · مصر'
                : 'Sinai · Egypt'}
            </span>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (Single 56px bar, compliant with 15% sticky cap) */}
      <nav
        aria-label={locale === 'ar' ? 'التنقل السريع' : 'Mobile Navigation'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 dark:border-slate-800/90 bg-[#faf8f4]/95 dark:bg-[#070d19]/95 backdrop-blur-md"
      >
        <div className="mx-auto flex h-14 max-w-lg items-center justify-around px-1">
          {(
            [
              ['catalog', locale === 'ar' ? 'الباقات' : 'Store', LayoutGrid, true, 0],
              ['qbank', locale === 'ar' ? 'البنك' : 'QBank', BookOpen, true, 0],
              ['planner', locale === 'ar' ? 'الخطة' : 'Plan', CalendarDays, true, 0],
              ['account', locale === 'ar' ? 'حسابي' : 'Account', ShieldCheck, Boolean(fbUser), 0],
              [
                'admin',
                locale === 'ar' ? 'الإدارة' : 'Admin',
                SlidersHorizontal,
                Boolean(fbUser && showAdminNav),
                canReceivePaymentAlerts ? livePendingPayments.length : 0,
              ],
            ] as Array<[View, string, React.ComponentType<{ className?: string }>, boolean, number]>
          )
            .filter(([, , , show]) => show)
            .map(([v, label, Icon, , badgeCount]) => {
              const active = view === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 min-h-[44px] transition-colors ${
                    active
                      ? 'text-[#0b2545] dark:text-[#e2ac49]'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span className="relative inline-flex">
                    <Icon className="h-[19px] w-[19px]" />
                    {badgeCount > 0 && (
                      <span className="absolute -top-1 -end-2 min-w-[15px] h-[15px] px-0.5 rounded-full bg-amber-600 text-white text-[9px] font-bold font-mono tabular-nums flex items-center justify-center leading-none">
                        {badgeCount > 9 ? '9+' : badgeCount}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] leading-none whitespace-nowrap ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
        </div>
      </nav>
    </div>
  );
}
