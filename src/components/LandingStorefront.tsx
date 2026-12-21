import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Flame,
  GraduationCap,
  Play,
  School,
  X,
  XCircle,
} from 'lucide-react';
import type {
  EntitlementDoc,
  Locale,
  OfficialQBankModuleMeta,
  PaymentProvider,
  Product,
  SubscriptionDoc,
} from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';
import { formatEgp } from '../lib/securityLogic.ts';
import { getReadableFirestoreError } from '../lib/firebase.ts';
import {
  OFFICIAL_QBANK_MODULES,
  getModuleSrsStats,
  loadUserSrs,
} from '../lib/qbankCatalog.ts';
import { getProductModuleIds, getProductPlanId } from '../services/platformService.ts';
import {
  PAYMENT_ACCOUNT_NUMBER,
  SUPPORT_HANDLE,
  TELEGRAM_URL,
  WHATSAPP_URL,
} from '../lib/contactConfig.ts';

const HERO_IMG = '/src/assets/images/hero_sinai_qb_campus_1797688421124.jpg';
const FOCUS_IMG = '/src/assets/images/sinai_qb_exam_focus_1797688419603.jpg';

type TrackFilter = 'all' | 'med_y1' | 'med_y2' | 'prep3';

interface LandingStorefrontProps {
  locale: Locale;
  isAuthenticated: boolean;
  userUid?: string;
  userDisplayName?: string;
  unlockedPlanIds: string[];
  unlockedQBankModuleIds: string[];
  hasQBankAccess?: boolean;
  products: Product[];
  entitlements: EntitlementDoc[];
  subscriptions: SubscriptionDoc[];
  initialCheckoutProductId?: string | null;
  onClearInitialCheckout?: () => void;
  onSignIn: () => void;
  onSubmitOrder: (params: {
    product: Product;
    provider: PaymentProvider;
    externalRef: string;
    receiptNote: string;
  }) => Promise<void>;
  onNavigate: (view: 'planner' | 'qbank' | 'account') => void;
  onOpenPlan?: (planId: string) => void;
  onOpenQBankYear?: (year: 1 | 2) => void;
}

interface HeroDemoQuestion {
  modCode: string;
  modColor: string;
  sectionAr: string;
  sectionEn: string;
  stem: string;
  options: Array<{ l: string; t: string }>;
  correct: string;
  explanationAr: string;
  explanationEn: string;
}

const HERO_DEMO_QUESTIONS: HeroDemoQuestion[] = [
  {
    modCode: 'RES',
    modColor: '#0b2545',
    sectionAr: 'أناتومي · الجهاز التنفسي',
    sectionEn: 'Anatomy · Respiratory',
    stem: 'Which of the following is the most common site for aspirated foreign bodies?',
    options: [
      { l: 'A', t: 'Left main bronchus' },
      { l: 'B', t: 'Right main bronchus' },
      { l: 'C', t: 'Trachea' },
      { l: 'D', t: 'Left upper lobe bronchus' },
    ],
    correct: 'B',
    explanationAr:
      'الشعب الهوائية الرئيسي الأيمن (Right main bronchus) أوسع وأقصر وأكثر رأسية من الأيسر، لذلك الأجسام الغريبة تدخل فيه أكثر.',
    explanationEn:
      'The right main bronchus is wider, shorter, and more vertical than the left, making it the most frequent site for aspirated foreign bodies.',
  },
  {
    modCode: 'CVS',
    modColor: '#b45309',
    sectionAr: 'امتحان القلب والأوعية',
    sectionEn: 'Cardiovascular Exam',
    stem: 'Which coronary artery branch supplies the diaphragmatic surface of the left ventricle?',
    options: [
      { l: 'A', t: 'Right marginal' },
      { l: 'B', t: 'Left marginal' },
      { l: 'C', t: 'Anterior interventricular' },
      { l: 'D', t: 'Posterior interventricular' },
    ],
    correct: 'D',
    explanationAr:
      'الشريان بين البطينين الخلفي (Posterior interventricular / PDA) يمر على السطح الحجابي ويغذي السطح الحجابي للبطينين الأيسر والأيمن والثلث الخلفي من الحاجز.',
    explanationEn:
      'The posterior interventricular artery (PDA) runs in the posterior interventricular groove and supplies the diaphragmatic surface of both ventricles.',
  },
  {
    modCode: 'BLL',
    modColor: '#991b1b',
    sectionAr: 'فسيولوجيا الدم واللمف',
    sectionEn: 'Blood & Lymph Physiology',
    stem: 'Erythrocyte production:',
    options: [
      { l: 'A', t: 'occurs in the bone marrow in neonates' },
      { l: 'B', t: 'is impaired at high altitudes' },
      { l: 'C', t: 'is stimulated by hyperoxia' },
      { l: 'D', t: 'is stimulated by erythropoietin released from the liver and spleen' },
    ],
    correct: 'A',
    explanationAr:
      'عند حديثي الولادة يكون نخاع العظم كله نشطاً في إنتاج كرات الدم الحمراء؛ والإريثروبويتين يُفرز أساساً من الكلى والكبد وليس من الطحال.',
    explanationEn:
      'In neonates, active red bone marrow fills nearly all bones; erythropoietin is produced mainly by the kidneys (and liver), not the spleen.',
  },
];

export const LandingStorefront: React.FC<LandingStorefrontProps> = ({
  locale,
  isAuthenticated,
  userUid = 'guest',
  userDisplayName = '',
  unlockedPlanIds,
  unlockedQBankModuleIds,
  hasQBankAccess = false,
  products,
  entitlements,
  subscriptions,
  initialCheckoutProductId,
  onClearInitialCheckout,
  onSignIn,
  onSubmitOrder,
  onNavigate,
  onOpenPlan,
  onOpenQBankYear,
}) => {
  const t = getCopy(locale);
  const isAr = locale === 'ar';
  const DirArrow = isAr ? ArrowLeft : ArrowRight;

  // Checkout modal state
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [provider, setProvider] = useState<PaymentProvider>('manual_vodafone_cash');
  const [externalRef, setExternalRef] = useState('');
  const [receiptNote, setReceiptNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderMessage, setOrderMessage] = useState('');
  const [orderError, setOrderError] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);

  // Image resilience & interactive hero demo state
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [focusImgFailed, setFocusImgFailed] = useState(false);
  const [heroVisualTab, setHeroVisualTab] = useState<'demo' | 'photo'>('demo');
  const [demoIdx, setDemoIdx] = useState(0);
  const [demoAnswers, setDemoAnswers] = useState<Record<number, string>>({});

  // Catalog filter state (persisted so users return directly to their track)
  const [catalogFilter, setCatalogFilter] = useState<TrackFilter>(() => {
    if (typeof window === 'undefined') return 'all';
    const saved = window.localStorage.getItem('sinai_qb_store_track');
    if (saved === 'med_y1' || saved === 'med_y2' || saved === 'prep3' || saved === 'all') {
      return saved;
    }
    return 'all';
  });

  const selectTrack = (track: TrackFilter, scrollToCatalog = false) => {
    setCatalogFilter(track);
    try {
      window.localStorage.setItem('sinai_qb_store_track', track);
    } catch {
      // ignore storage errors
    }
    if (scrollToCatalog) {
      window.setTimeout(() => {
        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  // FAQ accordion state
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Auto-open checkout modal when redirected from a specific locked study plan or module
  useEffect(() => {
    if (!initialCheckoutProductId) return;
    const match = products.find((p) => p.id === initialCheckoutProductId && p.isActive);
    if (match && isAuthenticated) {
      setOrderError('');
      setSelectedProduct(match);
    }
    onClearInitialCheckout?.();
  }, [initialCheckoutProductId, products, isAuthenticated, onClearInitialCheckout]);

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT_ACCOUNT_NUMBER);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      setCopiedAccount(false);
    }
  };

  const hasActiveQBank =
    hasQBankAccess ||
    unlockedQBankModuleIds.length > 0 ||
    entitlements.some((e) => e.featureKey === 'question_bank' && e.status === 'active');

  const isProductActive = (p: Product) => {
    const planId = getProductPlanId(p);
    const modIds = getProductModuleIds(p);
    if (planId && modIds.length > 0) {
      return (
        unlockedPlanIds.includes(planId) &&
        modIds.every((m) => unlockedQBankModuleIds.includes(m))
      );
    }
    if (modIds.length > 0) {
      return modIds.every((m) => unlockedQBankModuleIds.includes(m));
    }
    if (planId) {
      return unlockedPlanIds.includes(planId);
    }
    if (p.code === 'question_bank') return hasActiveQBank;
    return unlockedPlanIds.length > 0 && hasActiveQBank;
  };

  const isProductPending = (p: Product) =>
    subscriptions.some((s) => s.productId === p.id && s.status === 'pending');

  const openCheckout = (product: Product) => {
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    setOrderError('');
    setSelectedProduct(product);
  };

  const handleOpenProduct = (product: Product) => {
    const planId = getProductPlanId(product);
    const modIds = getProductModuleIds(product);
    if (modIds.length > 0) {
      const targetYear = product.id.includes('_y1_') ? 1 : 2;
      if (onOpenQBankYear) {
        onOpenQBankYear(targetYear);
      } else {
        onNavigate('qbank');
      }
      return;
    }
    if (planId && onOpenPlan) {
      onOpenPlan(planId);
      return;
    }
    onNavigate(product.grantsQBank ? 'qbank' : 'planner');
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setOrderError('');
    if (externalRef.trim().length < 4) {
      setOrderError(
        isAr
          ? 'يرجى إدخال رقم مرجع التحويل بشكل صحيح (4 أحرف على الأقل).'
          : 'Please enter a valid transaction reference (at least 4 characters).',
      );
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitOrder({
        product: selectedProduct,
        provider,
        externalRef: externalRef.trim(),
        receiptNote: receiptNote.trim(),
      });
      setOrderMessage(
        isAr
          ? 'تم إرسال إثبات الدفع بنجاح. سيتم تفعيل اشتراكك فور مراجعة الإدارة.'
          : 'Payment proof submitted. Your subscription will activate once verified by billing staff.',
      );
      setExternalRef('');
      setReceiptNote('');
      setSelectedProduct(null);
    } catch (error) {
      const detail = getReadableFirestoreError(error);
      let reason: string;
      if (detail.includes('PRODUCT_NOT_CONFIGURED')) {
        reason = isAr
          ? 'هذه الباقة غير مهيأة في قاعدة البيانات بعد. تواصل مع الدعم الفني.'
          : 'This package is not set up in the database yet. Please contact support.';
      } else if (/permission|insufficient/i.test(detail)) {
        reason = isAr
          ? 'قاعدة البيانات رفضت الطلب (صلاحيات). حدّث الصفحة وحاول مجددًا، وإن استمرت المشكلة تواصل مع الدعم الفني.'
          : 'The database rejected the request (permissions). Refresh the page and try again, or contact support.';
      } else {
        reason = isAr
          ? `تعذر إرسال الطلب حاليًا. تأكد من الاتصال وحاول مجددًا. (${detail})`
          : `Could not submit payment proof right now. Check your connection and try again. (${detail})`;
      }
      setOrderError(reason);
    } finally {
      setSubmitting(false);
    }
  };

  // Real counts from OFFICIAL_QBANK_MODULES
  const moduleMetaByProductId = useMemo(() => {
    const map: Record<string, OfficialQBankModuleMeta> = {};
    for (const m of OFFICIAL_QBANK_MODULES) {
      if (m.standaloneProductId) map[m.standaloneProductId] = m;
    }
    return map;
  }, []);

  const y1Stats = useMemo(() => {
    const list = OFFICIAL_QBANK_MODULES.filter((m) => m.year === 1);
    return {
      total: list.reduce((s, m) => s + m.totalCount, 0),
      modules: list.filter((m) => m.kind !== 'subject').length,
      subjects: list.filter((m) => m.kind === 'subject').length,
    };
  }, []);

  const y2Stats = useMemo(() => {
    const list = OFFICIAL_QBANK_MODULES.filter((m) => m.year === 2);
    return {
      total: list.reduce((s, m) => s + m.totalCount, 0),
      modules: list.length,
    };
  }, []);

  // Personal study momentum for signed-in users with active access
  const studentMomentum = useMemo(() => {
    if (!isAuthenticated || (unlockedQBankModuleIds.length === 0 && unlockedPlanIds.length === 0)) {
      return null;
    }
    const srsMap = loadUserSrs(userUid);
    const unlockedMods = OFFICIAL_QBANK_MODULES.filter(
      (m) => m.isAvailable && unlockedQBankModuleIds.includes(m.id),
    );
    let dueCount = 0;
    let masteredCount = 0;
    let totalQ = 0;
    for (const m of unlockedMods) {
      const st = getModuleSrsStats(srsMap, m.id, m.totalCount);
      dueCount += st.due;
      masteredCount += st.mastered;
      totalQ += m.totalCount;
    }
    return {
      unlockedModulesCount: unlockedMods.length,
      unlockedPlansCount: unlockedPlanIds.length,
      dueCount,
      masteredCount,
      masteryPct: totalQ > 0 ? Math.round((masteredCount / totalQ) * 100) : 0,
    };
  }, [isAuthenticated, userUid, unlockedQBankModuleIds, unlockedPlanIds]);

  // Structured product buckets
  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const y2Bundle = activeProducts.find((p) => p.id === 'prod_bundle_y2_s1_finals') ?? null;
  const y2ModuleProducts = activeProducts.filter((p) =>
    ['prod_qbank_res', 'prod_qbank_bll', 'prod_qbank_cvs'].includes(p.id),
  );
  const y2PlanProduct = activeProducts.find((p) => p.id === 'prod_plan_y2_s1') ?? null;
  const y2ExtraProducts = activeProducts.filter(
    (p) =>
      !p.id.includes('_y1_') &&
      !p.id.includes('prep3') &&
      p.id !== 'prod_bundle_y2_s1_finals' &&
      !['prod_qbank_res', 'prod_qbank_bll', 'prod_qbank_cvs', 'prod_plan_y2_s1'].includes(p.id),
  );

  const y1Bundle = activeProducts.find((p) => p.id === 'prod_bundle_y1_s1_all') ?? null;
  const y1ModuleProducts = activeProducts.filter((p) =>
    ['prod_qbank_y1_bbs1', 'prod_qbank_y1_bbs2', 'prod_qbank_y1_pec', 'prod_qbank_y1_ic'].includes(
      p.id,
    ),
  );
  const y1SubjectProducts = activeProducts.filter((p) =>
    ['prod_qbank_y1_computer', 'prod_qbank_y1_project'].includes(p.id),
  );

  const prep3Products = activeProducts.filter((p) =>
    Boolean(p.id.includes('prep3') || getProductPlanId(p)?.includes('prep3')),
  );

  const formatModuleMetaLine = (meta: OfficialQBankModuleMeta) => {
    const parts: string[] = [];
    parts.push(`${meta.mcqCount.toLocaleString('en-US')} MCQ`);
    if (meta.meqCount > 0) parts.push(`${meta.meqCount.toLocaleString('en-US')} MEQ`);
    if (meta.ospeCount && meta.ospeCount > 0) {
      parts.push(
        isAr
          ? `${meta.ospeCount} شريحة OSPE/OSBE`
          : `${meta.ospeCount} OSPE/OSBE`,
      );
    }
    return parts.join(' · ');
  };

  const renderBundleBanner = (
    product: Product,
    opts: {
      eyebrow: string;
      includes: string[];
      tone: 'navy' | 'teal';
    },
  ) => {
    const active = isProductActive(product);
    const pending = isProductPending(product);
    const savings =
      product.compareAtEgp && product.compareAtEgp > product.priceEgp
        ? product.compareAtEgp - product.priceEgp
        : 0;
    const bgClass =
      opts.tone === 'navy'
        ? 'bg-[#0b2545] border-[#0b2545]'
        : 'bg-[#0f4c5c] border-[#0f4c5c]';

    return (
      <div
        className={`rounded-2xl border ${bgClass} text-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-7`}
      >
        <div className="space-y-3 max-w-2xl">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-bold text-[#f0c775]">{opts.eyebrow}</span>
            <span aria-hidden="true" className="text-white/30">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-200">
              {product.durationDays} {t.daysAccess}
            </span>
            {savings > 0 && (
              <>
                <span aria-hidden="true" className="text-white/30">
                  ·
                </span>
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  {t.saveLabel} {formatEgp(savings, locale)}
                </span>
              </>
            )}
          </div>

          <h4 className="text-xl sm:text-2xl font-extrabold text-white leading-snug">
            {isAr ? product.nameAr : product.nameEn}
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 pt-1 text-sm text-slate-100">
            {opts.includes.map((line) => (
              <div key={line} className="flex items-start gap-2">
                <Check className="h-4 w-4 text-[#f0c775] shrink-0 mt-0.5" />
                <span>{line}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-4 lg:min-w-[210px] shrink-0 border-t lg:border-t-0 lg:border-s border-white/15 pt-5 lg:pt-0 lg:ps-7">
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-4xl font-extrabold text-white tabular-nums tracking-tight">
              {formatEgp(product.priceEgp, locale)}
            </span>
            {product.compareAtEgp && product.compareAtEgp > product.priceEgp && (
              <span className="font-mono text-sm line-through text-slate-300 tabular-nums">
                {formatEgp(product.compareAtEgp, locale)}
              </span>
            )}
          </div>

          {active ? (
            <button
              type="button"
              onClick={() => handleOpenProduct(product)}
              className="w-full sm:w-auto lg:w-full rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-5 py-3 text-sm font-bold text-emerald-100 hover:bg-emerald-500/30 transition-colors whitespace-nowrap"
            >
              {isAr ? 'مفعّل — افتح المحتوى' : 'Active — Open Now'}
            </button>
          ) : pending ? (
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="w-full sm:w-auto lg:w-full rounded-xl border border-[#f0c775]/50 bg-[#c88a1e]/20 px-5 py-3 text-sm font-bold text-[#f8e1ad] whitespace-nowrap"
            >
              {t.pendingApproval}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openCheckout(product)}
              className="w-full sm:w-auto lg:w-full rounded-xl bg-[#c88a1e] hover:bg-[#b07716] px-6 py-3 text-sm font-bold text-white transition-colors whitespace-nowrap"
            >
              {isAr ? 'اشترك في الباقة الشاملة' : 'Get Full Bundle'}
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderActionBtn = (product: Product, compact = false) => {
    const active = isProductActive(product);
    const pending = isProductPending(product);
    const modIds = getProductModuleIds(product);
    const sizeCls = compact ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-sm';

    if (active) {
      return (
        <button
          type="button"
          onClick={() => handleOpenProduct(product)}
          className={`rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 font-bold transition-colors whitespace-nowrap shrink-0 ${sizeCls}`}
        >
          {modIds.length > 0
            ? isAr
              ? 'افتح البنك'
              : 'Open Bank'
            : isAr
              ? 'افتح الخطة'
              : 'Open Plan'}
        </button>
      );
    }
    if (pending) {
      return (
        <button
          type="button"
          onClick={() => onNavigate('account')}
          className={`rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-bold whitespace-nowrap shrink-0 ${sizeCls}`}
        >
          {t.pendingApproval}
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => openCheckout(product)}
        className={`rounded-xl border border-[#0b2545] dark:border-slate-600 text-[#0b2545] dark:text-slate-100 hover:bg-[#0b2545] hover:text-white dark:hover:bg-slate-800 font-bold transition-colors whitespace-nowrap shrink-0 ${sizeCls}`}
      >
        {t.buyNow}
      </button>
    );
  };

  const renderCompactProductRow = (product: Product) => {
    const meta = moduleMetaByProductId[product.id];
    const planId = getProductPlanId(product);
    const isPlan = !meta && Boolean(planId);

    const summaryLine = meta
      ? formatModuleMetaLine(meta)
      : planId === 'plan_y2_s1'
        ? isAr
          ? '52 يوم مذاكرة · 172 مهمة · RES و BLL و CVS والبحث 1.2'
          : '52 study days · 172 tasks · RES, BLL, CVS & Research 1.2'
        : isAr
          ? product.descriptionAr
          : product.descriptionEn;

    return (
      <div
        key={product.id}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 px-5 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            {meta ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-extrabold tracking-wider text-[#0b2545] dark:text-slate-200">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.accentColor }}
                />
                {meta.code}
              </span>
            ) : isPlan ? (
              <span className="text-[11px] font-bold text-[#c2841a] dark:text-[#e2ac49]">
                {t.plannerTag}
              </span>
            ) : null}
            <h5 className="text-sm sm:text-base font-bold text-[#0b2545] dark:text-white">
              {isAr ? product.nameAr : product.nameEn}
            </h5>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {summaryLine}
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
          <div className="text-end">
            <span className="font-mono text-lg font-extrabold text-[#0b2545] dark:text-white tabular-nums">
              {formatEgp(product.priceEgp, locale)}
            </span>
          </div>
          {renderActionBtn(product, true)}
        </div>
      </div>
    );
  };

  const quickTracks: Array<{
    num: string;
    filter: TrackFilter;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    meta: string;
  }> = [
    {
      num: '01',
      filter: 'med_y2',
      icon: GraduationCap,
      title: isAr ? 'طب العريش — سنة ثانية' : 'Arish Medicine — Year 2',
      meta: isAr
        ? `${y2Stats.total.toLocaleString('en-US')} سؤال · ${y2Stats.modules} موديولات + خطة`
        : `${y2Stats.total.toLocaleString('en-US')} Q · ${y2Stats.modules} Modules + Plan`,
    },
    {
      num: '02',
      filter: 'med_y1',
      icon: GraduationCap,
      title: isAr ? 'طب العريش — سنة أولى' : 'Arish Medicine — Year 1',
      meta: isAr
        ? `${y1Stats.total.toLocaleString('en-US')} سؤال · ${y1Stats.modules} موديولات + مادتين`
        : `${y1Stats.total.toLocaleString('en-US')} Q · ${y1Stats.modules} Modules + 2 Subjects`,
    },
    {
      num: '03',
      filter: 'prep3',
      icon: School,
      title: isAr ? 'تالتة إعدادي (عام ولغات)' : '3rd Prep (General & Lang)',
      meta: isAr ? 'خطتين إنقاذ · 25 يومًا لكل خطة' : '2 Rescue Plans · 25 Days each',
    },
  ];

  const faqs = [
    {
      q: isAr
        ? 'إيه الفرق بين شراء موديول واحد والباقة الشاملة؟'
        : 'What is the difference between a single module and the Complete Bundle?',
      a: isAr
        ? 'تقدر تشترك في أي موديول أو خطة لوحدها بسعرها الفردي (50 ج.م للموديول أو 20 ج.م للمادة الفرعية). أما الباقة الشاملة لسنتك (150 ج.م) فبتفتح لك كل موديولات الترم مرة واحدة مع توفير كبير.'
        : 'You can subscribe to any module or plan individually (50 EGP per module, 20 EGP per minor subject). The Complete Bundle for your year (150 EGP) unlocks everything for that term together at a discount.',
    },
    {
      q: isAr ? 'هل أسئلة الـ OSPE والـ OSBE لسه بصورها؟' : 'Do OSPE & OSBE questions include their original images?',
      a: isAr
        ? 'نعم، كل الشرائح المصوّرة مدمجة داخل المنصة مع إمكانية التكبير أثناء الحل أو المراجعة: 80 شريحة في سنة أولى (BBS1 و BBS2 و PEC) و 18 شريحة في سنة ثانية (13 RES + 5 CVS).'
        : 'Yes, all visual slides are built in with full zoom support during both quizzes and Study Mode: 80 slides in Year 1 (BBS1, BBS2, PEC) and 18 slides in Year 2 (13 RES + 5 CVS).',
    },
    {
      q: isAr ? 'إزاي بيتم الاشتراك وتفعيل الباقة؟' : 'How do subscriptions and activation work?',
      a: isAr
        ? 'اختار الباقة المناسبة لك، حوّل عبر فودافون كاش أو إنستاباي على 01032036303، وأرسل رقم المرجع أو تواصل معنا على @Sinai_QB ليتم التفعيل فور المراجعة.'
        : 'Select your package, transfer via Vodafone Cash or InstaPay to 01032036303, submit your reference number, or contact @Sinai_QB for quick verification.',
    },
  ];

  return (
    <div className="w-full overflow-x-clip">
      {/* Subscribed Student Daily Study Momentum Strip */}
      {studentMomentum && (
        <section className="border-b border-slate-200/80 dark:border-slate-800/80 bg-[#0b2545] text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#f0c775]">
                <Flame className="h-4 w-4 shrink-0" />
                {isAr
                  ? `لوحة يومك الدراسي${userDisplayName ? ` · ${userDisplayName.split(' ')[0]}` : ''}`
                  : `Today's Study Hub${userDisplayName ? ` · ${userDisplayName.split(' ')[0]}` : ''}`}
              </span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              {studentMomentum.unlockedModulesCount > 0 && (
                <span className="font-mono tabular-nums text-slate-200 text-xs">
                  {isAr
                    ? `${studentMomentum.unlockedModulesCount} موديول مفتوح · مستحق للمراجعة: ${studentMomentum.dueCount} · إتقان: ${studentMomentum.masteryPct}%`
                    : `${studentMomentum.unlockedModulesCount} unlocked modules · Due SRS: ${studentMomentum.dueCount} · Mastery: ${studentMomentum.masteryPct}%`}
                </span>
              )}
              {studentMomentum.unlockedPlansCount > 0 && (
                <span className="font-mono tabular-nums text-slate-300 text-xs">
                  {isAr
                    ? `${studentMomentum.unlockedPlansCount} خطة مفعلة`
                    : `${studentMomentum.unlockedPlansCount} active plan`}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {studentMomentum.unlockedModulesCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('qbank')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#c88a1e] hover:bg-[#b07716] px-3.5 py-1.5 text-xs font-bold text-white transition-colors whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{isAr ? 'كمّل في بنك الأسئلة' : 'Continue QBank'}</span>
                </button>
              )}
              {studentMomentum.unlockedPlansCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 hover:bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <span>{isAr ? 'افتح خطة النهارده' : "Open Today's Plan"}</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 1. Hero + Immediate 3-Track Orientation */}
      <section className="relative overflow-hidden bg-[#faf8f4] dark:bg-[#070d19] bg-architectural-grid border-b border-slate-200/80 dark:border-slate-800/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 end-0 h-[440px] w-[440px] rounded-full bg-[#c88a1e]/10 dark:bg-[#c88a1e]/8 blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-16 space-y-10 sm:space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Copy Column */}
            <div className="lg:col-span-6 space-y-5 sm:space-y-6">
              <div className="flex items-center gap-3">
                <span className="h-0.5 w-8 bg-[#c2841a] shrink-0" />
                <p className="text-xs sm:text-sm font-semibold text-[#c2841a] dark:text-[#e2ac49]">
                  {t.heroEyebrow}
                </p>
              </div>

              <h1 className="text-[clamp(1.75rem,4.4vw,3.5rem)] font-extrabold tracking-tight text-[#0b2545] dark:text-white leading-[1.18]">
                {isAr ? (
                  <>
                    منصة واحدة منظمة
                    <br />
                    <span className="text-[#c2841a] dark:text-[#e2ac49]">لبنوك الأسئلة</span> وخطط المذاكرة.
                  </>
                ) : (
                  <>
                    One clear home for{' '}
                    <span className="text-[#c2841a] dark:text-[#e2ac49]">Question Banks</span> &amp; study plans.
                  </>
                )}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {t.heroBody}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#catalog"
                  className="inline-flex items-center gap-2.5 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-7 py-3.5 text-sm font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] transition-colors whitespace-nowrap"
                >
                  {t.heroCtaPrimary}
                  <DirArrow className="h-4 w-4" />
                </a>
                {!isAuthenticated ? (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#fffdf9] dark:bg-slate-900 px-6 py-3.5 text-sm font-semibold text-[#0b2545] dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    {t.heroCtaSecondary}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('qbank')}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#fffdf9] dark:bg-slate-900 px-6 py-3.5 text-sm font-semibold text-[#0b2545] dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    {t.navQBank}
                    <DirArrow className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Hero Right Column: Interactive Live 3-Question Demo OR Campus Photo */}
            <div className="lg:col-span-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-slate-900 p-1">
                  <button
                    type="button"
                    onClick={() => setHeroVisualTab('demo')}
                    className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      heroVisualTab === 'demo'
                        ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-[#0b2545] dark:hover:text-white'
                    }`}
                  >
                    {isAr ? 'جرّب 3 أسئلة حقيقية الآن' : 'Try 3 Live Questions'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroVisualTab('photo')}
                    className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      heroVisualTab === 'photo'
                        ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-[#0b2545] dark:hover:text-white'
                    }`}
                  >
                    {isAr ? 'نظرة على المنصة' : 'Overview'}
                  </button>
                </div>
                {heroVisualTab === 'demo' && (
                  <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {demoIdx + 1} / {HERO_DEMO_QUESTIONS.length}
                  </span>
                )}
              </div>

              {heroVisualTab === 'demo' ? (() => {
                const dq = HERO_DEMO_QUESTIONS[demoIdx];
                const chosen = demoAnswers[demoIdx];
                const isCorrect = chosen === dq.correct;
                return (
                  <div
                    key={demoIdx}
                    className="study-card-enter rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-[#0d1729] p-5 sm:p-6 space-y-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="font-mono text-[11px] font-extrabold text-white px-2 py-0.5 rounded"
                          style={{ backgroundColor: dq.modColor }}
                        >
                          {dq.modCode}
                        </span>
                        <span className="font-semibold text-slate-600 dark:text-slate-300 truncate">
                          {isAr ? dq.sectionAr : dq.sectionEn}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c2841a] dark:text-[#e2ac49]">
                        <Brain className="h-3.5 w-3.5" />
                        {isAr ? 'تجربة مجانية' : 'Free Sample'}
                      </span>
                    </div>

                    <p
                      dir="ltr"
                      className="text-sm sm:text-base font-bold text-[#0b2545] dark:text-white leading-relaxed text-left"
                    >
                      {dq.stem}
                    </p>

                    <div dir="ltr" className="space-y-2">
                      {dq.options.map((opt) => {
                        const optCorrect = opt.l === dq.correct;
                        const optPicked = chosen === opt.l;
                        let cls =
                          'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 hover:border-[#0b2545] dark:hover:border-[#c88a1e] text-[#0b2545] dark:text-slate-100';
                        if (chosen) {
                          if (optCorrect) {
                            cls =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100';
                          } else if (optPicked) {
                            cls =
                              'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100';
                          } else {
                            cls =
                              'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/30 text-slate-400';
                          }
                        }
                        return (
                          <button
                            key={opt.l}
                            type="button"
                            disabled={Boolean(chosen)}
                            onClick={() =>
                              setDemoAnswers((prev) => ({ ...prev, [demoIdx]: opt.l }))
                            }
                            className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium transition-colors flex items-center gap-2.5 min-h-[42px] ${cls}`}
                          >
                            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-extrabold text-[#0b2545] dark:text-slate-200 shrink-0">
                              {opt.l}
                            </span>
                            <span className="flex-1 leading-snug">{opt.t}</span>
                            {chosen && optCorrect && (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                            {chosen && optPicked && !optCorrect && (
                              <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {chosen && (
                      <div
                        className={`rounded-xl border p-3.5 text-xs leading-relaxed space-y-1 ${
                          isCorrect
                            ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-100'
                            : 'border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 text-rose-950 dark:text-rose-100'
                        }`}
                      >
                        <p className="font-bold">
                          {isCorrect
                            ? isAr
                              ? 'إجابة صحيحة — ده أسلوب الشرح العربي داخل البنك:'
                              : 'Correct! Here is the built-in explanation:'
                            : isAr
                              ? `الإجابة الصحيحة هي (${dq.correct}) — الشرح:`
                              : `Correct option is (${dq.correct}):`}
                        </p>
                        <p className="text-slate-800 dark:text-slate-200">
                          {isAr ? dq.explanationAr : dq.explanationEn}
                        </p>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        {HERO_DEMO_QUESTIONS.map((item, idx) => (
                          <button
                            key={item.modCode}
                            type="button"
                            onClick={() => setDemoIdx(idx)}
                            className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                              demoIdx === idx
                                ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {item.modCode}
                          </button>
                        ))}
                      </div>
                      {demoIdx < HERO_DEMO_QUESTIONS.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setDemoIdx((i) => i + 1)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b2545] dark:text-[#e2ac49] hover:underline underline-offset-4"
                        >
                          <span>{isAr ? 'السؤال التالي' : 'Next Sample'}</span>
                          <DirArrow className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <a
                          href="#catalog"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c2841a] dark:text-[#e2ac49] hover:underline underline-offset-4"
                        >
                          <span>{isAr ? 'اشترك وافتح 3,475 سؤال' : 'Unlock all 3,475 Q'}</span>
                          <DirArrow className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })() : (
                <div className="aspect-[16/10] lg:aspect-[4/3] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0b2545] relative">
                  {!heroImgFailed ? (
                    <>
                      <img
                        src={HERO_IMG}
                        alt={
                          isAr
                            ? 'بيئة دراسة حديثة وهادئة لطلاب منصة Sinai QB'
                            : 'Sunlit modern academic campus atrium'
                        }
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="h-full w-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#07192f]/90 via-[#07192f]/40 to-transparent"
                      />
                      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white flex flex-wrap items-end justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold text-[#f0c775]">
                            {isAr ? 'متاح الآن بالكامل' : 'Available Right Now'}
                          </p>
                          <p className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums">
                            {isAr
                              ? '3,475 سؤالًا · 98 شريحة مصوّرة · 3 خطط مذاكرة'
                              : '3,475 Questions · 98 Visual Slides · 3 Study Plans'}
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center p-10 text-center text-white">
                      <GraduationCap className="h-12 w-12 text-[#e2ac49] mb-4" />
                      <p className="text-lg font-bold">Sinai QB</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Direct 3-Track Jump Strip — Instant Orientation */}
          <div className="space-y-3">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'ابدأ باختيار مسارك الدراسي:' : 'Start by choosing your track:'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {quickTracks.map((tr) => {
                const Icon = tr.icon;
                const isSelected = catalogFilter === tr.filter;
                return (
                  <button
                    key={tr.filter}
                    type="button"
                    onClick={() => selectTrack(tr.filter, true)}
                    className={`group rounded-2xl border p-5 text-start transition-colors flex items-center justify-between gap-4 ${
                      isSelected
                        ? 'border-[#0b2545] dark:border-[#c88a1e] bg-[#0b2545]/4 dark:bg-[#c88a1e]/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0b2545]/40 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0b2545]/6 dark:bg-white/6 text-[#0b2545] dark:text-[#e2ac49] shrink-0">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#c2841a] dark:text-[#e2ac49] tabular-nums">
                            {tr.num}.
                          </span>
                          <p className="text-sm font-extrabold text-[#0b2545] dark:text-white truncate">
                            {tr.title}
                          </p>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                          {tr.meta}
                        </p>
                      </div>
                    </div>
                    <DirArrow className="h-4 w-4 text-slate-400 group-hover:text-[#0b2545] dark:group-hover:text-[#e2ac49] shrink-0 transition-colors" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {orderMessage && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-5 py-4 text-sm text-emerald-800 dark:text-emerald-300">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>{orderMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="text-xs font-semibold underline underline-offset-4 whitespace-nowrap"
            >
              {t.subscriptionHistory}
            </button>
          </div>
        </div>
      )}

      {/* 2. Organized By-Track Catalog */}
      <section
        id="catalog"
        className="bg-[#f2efe7] dark:bg-[#0b1324] border-b border-slate-200/80 dark:border-slate-800/80 scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-10">
          {/* Header + Clean Track Switcher */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-200 dark:border-slate-800 pb-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold tracking-wide text-[#c2841a] dark:text-[#e2ac49]">
                {isAr ? 'الباقات والأسعار' : 'Packages & Pricing'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b2545] dark:text-white">
                {t.storeTitle}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.storeSubtitle}
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-slate-900 p-1 self-start">
              {(
                [
                  ['all', isAr ? 'عرض الكل' : 'All Tracks'],
                  ['med_y2', isAr ? 'طب · سنة ثانية' : 'Med Year 2'],
                  ['med_y1', isAr ? 'طب · سنة أولى' : 'Med Year 1'],
                  ['prep3', isAr ? 'تالتة إعدادي' : '3rd Prep'],
                ] as Array<[TrackFilter, string]>
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => selectTrack(tab, false)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                    catalogFilter === tab
                      ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#0b2545] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Crisp Single vs Complete Bundle Comparison Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-[#0d1729] p-5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {isAr ? 'الاشتراك الفردي' : 'Single Module / Plan'}
                </p>
                <p className="text-sm font-extrabold text-[#0b2545] dark:text-white">
                  {isAr
                    ? 'مثالي لو عايز تركز على مادة واحدة فقط'
                    : 'Ideal if you only need one subject'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isAr
                    ? 'يفتح الموديول أو الخطة المختارة فقط بالشرح والتكرار المتباعد.'
                    : 'Unlocks the selected module or plan only with full SRS & explanations.'}
                </p>
              </div>
              <span className="font-mono text-lg font-extrabold text-[#0b2545] dark:text-white tabular-nums shrink-0">
                {isAr ? '20–50 ج.م' : '20–50 EGP'}
              </span>
            </div>

            <div className="rounded-2xl border border-[#c88a1e]/40 dark:border-[#c88a1e]/40 bg-[#fffdf9] dark:bg-[#0d1729] p-5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#c2841a] dark:text-[#e2ac49]">
                  {isAr ? 'الباقة الشاملة للترم (الأوفر)' : 'Complete Term Bundle (Best Value)'}
                </p>
                <p className="text-sm font-extrabold text-[#0b2545] dark:text-white">
                  {isAr
                    ? 'كل موديولات فرقتك + الخطة + شرائح OSPE'
                    : 'All modules + Study Plan + OSPE slides'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isAr
                    ? 'توفير مباشر يصل لـ 90 ج.م بدل شراء كل موديول منفرد.'
                    : 'Save up to 90 EGP compared to buying single modules separately.'}
                </p>
              </div>
              <span className="font-mono text-lg font-extrabold text-[#c2841a] dark:text-[#e2ac49] tabular-nums shrink-0">
                {isAr ? '150 ج.م' : '150 EGP'}
              </span>
            </div>
          </div>

          {activeProducts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
              {isAr
                ? 'لا توجد باقات مفعلة حاليًا.'
                : 'No active packages are published right now.'}
            </div>
          ) : (
            <div className="space-y-14">
              {/* ── TRACK 01: Arish Medicine Year 2 ── */}
              {(catalogFilter === 'all' || catalogFilter === 'med_y2') && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="font-mono text-xs font-bold text-[#c2841a] dark:text-[#e2ac49] tabular-nums">
                        {isAr ? '01 · طب العريش · الترم الأول' : '01 · Arish Medicine · Term 1'}
                      </p>
                      <h3 className="text-xl sm:text-2xl font-extrabold text-[#0b2545] dark:text-white mt-0.5">
                        {isAr
                          ? 'الفرقة الثانية — 3 موديولات + خطة الامتياز'
                          : 'Year 2 — 3 Modules + Excellence Plan'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenQBankYear ? onOpenQBankYear(2) : onNavigate('qbank')
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b2545] dark:text-[#e2ac49] hover:underline underline-offset-4 whitespace-nowrap"
                    >
                      <span>{isAr ? 'تصفّح بنك سنة ثانية' : 'Open Year 2 QBank'}</span>
                      <DirArrow className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {y2Bundle &&
                    renderBundleBanner(y2Bundle, {
                      eyebrow: isAr ? 'الاختيار الأوفر · كل حاجة مع بعض' : 'Best Value · Everything Included',
                      tone: 'navy',
                      includes: isAr
                        ? [
                            'RES (975 سؤال + 13 OSPE + امتحان 2025/2026)',
                            'BLL (662 سؤال منها 115 مقالي MEQ)',
                            'CVS (267 سؤال + امتحان 80 سؤال + 5 OSPE)',
                            'خطة الامتياز 52 يومًا (172 مهمة)',
                          ]
                        : [
                            'RES (975 Q + 13 OSPE + 2025/2026 exam)',
                            'BLL (662 Q incl. 115 MEQ)',
                            'CVS (267 Q + 80-Q exam + 5 OSPE)',
                            '52-day Excellence Plan (172 tasks)',
                          ],
                    })}

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                    <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                      <span>
                        {isAr ? 'أو اختار موديول / خطة لوحدها' : 'Or pick a single module / plan'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {isAr ? '1,904 سؤال إجمالي' : '1,904 total Q'}
                      </span>
                    </div>
                    {[...y2ModuleProducts, ...(y2PlanProduct ? [y2PlanProduct] : []), ...y2ExtraProducts].map(
                      renderCompactProductRow,
                    )}
                  </div>
                </div>
              )}

              {/* ── TRACK 02: Arish Medicine Year 1 ── */}
              {(catalogFilter === 'all' || catalogFilter === 'med_y1') && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="font-mono text-xs font-bold text-[#0f4c5c] dark:text-[#5eead4] tabular-nums">
                        {isAr ? '02 · طب العريش · الترم الأول' : '02 · Arish Medicine · Term 1'}
                      </p>
                      <h3 className="text-xl sm:text-2xl font-extrabold text-[#0b2545] dark:text-white mt-0.5">
                        {isAr
                          ? 'الفرقة الأولى — 4 موديولات + مادتين فرعيتين'
                          : 'Year 1 — 4 Modules + 2 Minor Subjects'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenQBankYear ? onOpenQBankYear(1) : onNavigate('qbank')
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0f4c5c] dark:text-[#5eead4] hover:underline underline-offset-4 whitespace-nowrap"
                    >
                      <span>{isAr ? 'تصفّح بنك سنة أولى' : 'Open Year 1 QBank'}</span>
                      <DirArrow className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {y1Bundle &&
                    renderBundleBanner(y1Bundle, {
                      eyebrow: isAr ? 'الاختيار الأوفر · سنة أولى بالكامل' : 'Best Value · Complete Year 1',
                      tone: 'teal',
                      includes: isAr
                        ? [
                            'BBS1 (662 سؤال · 26 شريحة مصوّرة)',
                            'BBS2 (366 سؤال · 42 شريحة مصوّرة)',
                            'PEC (354 سؤال · 12 شريحة) + IC (159 سؤال)',
                            'مادة Computer (15) + مادة Project (15)',
                          ]
                        : [
                            'BBS1 (662 Q · 26 visual slides)',
                            'BBS2 (366 Q · 42 visual slides)',
                            'PEC (354 Q · 12 slides) + IC (159 Q)',
                            'Computer (15 Q) + Project (15 Q)',
                          ],
                    })}

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* 4 Core Modules */}
                    <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                      <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                        <span>{isAr ? 'الموديولات الأساسية (4)' : 'Core Modules (4)'}</span>
                        <span className="font-mono tabular-nums">
                          {isAr ? '50 ج.م للموديول' : '50 EGP each'}
                        </span>
                      </div>
                      {y1ModuleProducts.map(renderCompactProductRow)}
                    </div>

                    {/* 2 Minor Subjects */}
                    <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                      <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                        <span>{isAr ? 'المواد الفرعية (2)' : 'Minor Subjects (2)'}</span>
                        <span className="font-mono tabular-nums">
                          {isAr ? '20 ج.م للمادة' : '20 EGP each'}
                        </span>
                      </div>
                      {y1SubjectProducts.map(renderCompactProductRow)}
                    </div>
                  </div>
                </div>
              )}

              {/* ── TRACK 03: 3rd Preparatory ── */}
              {(catalogFilter === 'all' || catalogFilter === 'prep3') && prep3Products.length > 0 && (
                <div className="space-y-5">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#c2841a] dark:text-[#e2ac49] tabular-nums">
                      {isAr ? '03 · الصف الثالث الإعدادي · الترم الأول' : '03 · 3rd Preparatory · Term 1'}
                    </p>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-[#0b2545] dark:text-white mt-0.5">
                      {isAr ? 'خطط المذاكرة والإنقاذ (عام ولغات)' : 'Study & Rescue Plans (General & Languages)'}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
                    {prep3Products.map((product) => {
                      const isLang = product.id.includes('lang');
                      const planId = getProductPlanId(product) ?? '';
                      return (
                        <div
                          key={product.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-6"
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 text-xs pb-3 border-b border-slate-100 dark:border-slate-800">
                              <span className="font-bold text-[#c2841a] dark:text-[#e2ac49] inline-flex items-center gap-1.5">
                                <BookOpen className="h-3.5 w-3.5" />
                                {isLang
                                  ? isAr
                                    ? 'مسار اللغات'
                                    : 'Languages Track'
                                  : isAr
                                    ? 'المسار العام'
                                    : 'General Track'}
                              </span>
                              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                {isAr ? '25 يومًا · 140 مهمة' : '25 Days · 140 Tasks'}
                              </span>
                            </div>

                            <h4 className="text-lg font-extrabold text-[#0b2545] dark:text-white">
                              {isAr ? product.nameAr : product.nameEn}
                            </h4>
                            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                              {isAr ? product.descriptionAr : product.descriptionEn}
                            </p>
                          </div>

                          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                            <span className="font-mono text-2xl font-extrabold text-[#0b2545] dark:text-white tabular-nums">
                              {formatEgp(product.priceEgp, locale)}
                            </span>
                            <div className="flex items-center gap-2">
                              {planId && onOpenPlan && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPlan(planId)}
                                  className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-[#0b2545] dark:hover:text-white px-2"
                                >
                                  {isAr ? 'معاينة' : 'Preview'}
                                </button>
                              )}
                              {renderActionBtn(product)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 3. Simple 3-Step Workflow + Focus Portrait */}
      <section className="bg-[#faf8f4] dark:bg-[#070d19] border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-bold tracking-wide text-[#c2841a] dark:text-[#e2ac49]">
                  {isAr ? 'طريقة الشغل ببساطة' : 'Simple Workflow'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b2545] dark:text-white">
                  {t.securityBandTitle}
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  {t.securityBandBody}
                </p>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
                {[
                  {
                    num: '01',
                    title: isAr
                      ? 'اختار فرقتك ومحتواك (بنك أسئلة أو خطة)'
                      : 'Pick your exact track (QBank or Study Plan)',
                    body: isAr
                      ? 'سنة أولى طب، سنة ثانية طب، أو تالتة إعدادي — اشترك في الموديول اللي محتاجه فقط أو وفّر مع الباقة الشاملة.'
                      : 'Year 1 Medicine, Year 2 Medicine, or 3rd Prep — pick only the single module you need or save with the full bundle.',
                  },
                  {
                    num: '02',
                    title: isAr ? 'حوّل وأرسل رقم المرجع' : 'Transfer & submit your reference',
                    body: isAr
                      ? 'حوّل عبر فودافون كاش أو إنستاباي على رقم 01032036303 وأرسل رقم العملية ليتم التفعيل فور المراجعة.'
                      : 'Transfer via Vodafone Cash or InstaPay to 01032036303 and submit your reference number for quick activation.',
                  },
                  {
                    num: '03',
                    title: isAr ? 'حل وراجع بذكاء وتابع إنجازك' : 'Practice smart & track every milestone',
                    body: isAr
                      ? 'بنك الأسئلة يرتّب لك مراجعة الأخطاء بالتكرار المتباعد (SRS)، والخطة تحفظ كل مهمة تنجزها يوميًا تلقائيًا.'
                      : 'The Question Bank schedules missed items via SM-2 Spaced Repetition while the Study Plan saves every completed task.',
                  },
                ].map((step) => (
                  <div key={step.num} className="py-5 grid grid-cols-12 gap-4 items-start">
                    <span className="col-span-2 sm:col-span-1 font-mono tabular-nums text-sm font-bold text-[#c2841a] dark:text-[#e2ac49] pt-0.5">
                      {step.num}.
                    </span>
                    <div className="col-span-10 sm:col-span-11 space-y-1">
                      <h3 className="text-base font-bold text-[#0b2545] dark:text-white">
                        {step.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {step.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 aspect-[4/3] lg:aspect-auto lg:min-h-[360px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              {!focusImgFailed ? (
                <img
                  src={FOCUS_IMG}
                  alt={
                    isAr
                      ? 'طالبة تذاكر بتركيز في مكتبة هادئة'
                      : 'Focused student reviewing in a quiet modern library'
                  }
                  referrerPolicy="no-referrer"
                  onError={() => setFocusImgFailed(true)}
                  className="h-full w-full object-cover object-top"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center">
                  <GraduationCap className="h-10 w-10 text-[#0b2545] dark:text-[#e2ac49]" />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Concise FAQ + Final Call-to-Action Band */}
      <section className="bg-[#f2efe7] dark:bg-[#0b1324]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 space-y-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 space-y-2">
              <p className="text-xs font-bold tracking-wide text-[#c2841a] dark:text-[#e2ac49]">
                {isAr ? 'أسئلة شائعة' : 'FAQ'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b2545] dark:text-white">
                {isAr ? 'إجابات سريعة قبل ما تبدأ' : 'Common questions'}
              </h2>
            </div>

            <div className="lg:col-span-8 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {faqs.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      className="w-full py-5 flex items-center justify-between gap-4 text-start"
                    >
                      <span className="text-sm sm:text-base font-bold text-[#0b2545] dark:text-white">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                          open ? 'rotate-180 text-[#c2841a]' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quiet Closing Banner */}
          <div className="rounded-2xl bg-[#0b2545] bg-navy-dots text-white px-7 py-10 sm:px-12 sm:py-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {isAr
                  ? 'جاهز تبدأ مذاكرتك بنظام وهدوء من النهارده؟'
                  : 'Ready to start studying with clarity today?'}
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {isAr
                  ? 'اختار مسارك الدراسي من فوق وابدأ فورًا.'
                  : 'Pick your track above and get started right away.'}
              </p>
            </div>
            <a
              href="#catalog"
              className="inline-flex items-center gap-2.5 rounded-xl bg-[#c88a1e] px-7 py-3.5 text-sm font-bold text-white hover:bg-[#b07716] transition-colors whitespace-nowrap shrink-0"
            >
              {t.heroCtaPrimary}
              <DirArrow className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Manual Payment Verification Checkout Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-[#0b2545] dark:text-white">
                  {t.checkoutTitle}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {isAr ? selectedProduct.nameAr : selectedProduct.nameEn} ·{' '}
                  <span className="font-mono font-semibold text-[#0b2545] dark:text-[#e2ac49]">
                    {formatEgp(selectedProduct.priceEgp, locale)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.checkoutDesc}
            </p>

            <form onSubmit={handleCheckoutSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t.providerLabel}
                </label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as PaymentProvider)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="manual_vodafone_cash">Vodafone Cash</option>
                  <option value="manual_instapay">InstaPay</option>
                </select>
              </div>

              {/* Direct Transfer Details Box */}
              <div className="rounded-xl border border-[#0b2545]/15 dark:border-[#c88a1e]/30 bg-[#f6f7f9] dark:bg-[#0b1324] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>
                    {provider === 'manual_instapay'
                      ? isAr
                        ? 'رقم التحويل عبر إنستاباي (InstaPay)'
                        : 'InstaPay Transfer Number'
                      : isAr
                      ? 'رقم محفظة فودافون كاش (Vodafone Cash)'
                      : 'Vodafone Cash Wallet Number'}
                  </span>
                  <span className="font-mono font-bold text-[#0b2545] dark:text-[#e2ac49]">
                    {formatEgp(selectedProduct.priceEgp, locale)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span
                    dir="ltr"
                    className="font-mono text-lg font-extrabold tracking-wider text-[#0b2545] dark:text-white select-all"
                  >
                    {PAYMENT_ACCOUNT_NUMBER}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyAccount()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#0b2545] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
                  >
                    {copiedAccount ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{isAr ? 'نسخ الرقم' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr
                    ? 'حوّل المبلغ الموضح على الرقم أعلاه، ثم أدخل رقم مرجع العملية بالأسفل لتفعيل اشتراكك.'
                    : 'Transfer the amount above to this number, then enter your transaction reference below.'}
                </p>
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isAr ? 'التواصل وإرسال الإيصال' : 'Support & receipts'}{' '}
                    <span dir="ltr" className="font-mono font-bold text-[#0b2545] dark:text-[#e2ac49]">
                      {SUPPORT_HANDLE}
                    </span>
                  </span>
                  <div className="flex items-center gap-3 font-semibold">
                    <a
                      href={WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4"
                    >
                      {isAr ? 'واتساب' : 'WhatsApp'}
                    </a>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <a
                      href={TELEGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 dark:text-sky-400 hover:underline underline-offset-4"
                    >
                      {isAr ? 'تليجرام' : 'Telegram'}
                    </a>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t.refLabel}
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={90}
                  value={externalRef}
                  onChange={(e) => setExternalRef(e.target.value)}
                  placeholder="e.g. VFC-88412904"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {t.noteLabel}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={receiptNote}
                  onChange={(e) => setReceiptNote(e.target.value)}
                  placeholder={
                    isAr ? 'آخر 4 أرقام من رقم المحول منه' : 'Last 4 digits of sender number'
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <p className="rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                {isAr
                  ? 'تنبيه مهم: افتح المنصة دايمًا من نفس المتصفح (Chrome أو Safari) وبرّا متصفح واتساب/تليجرام عشان حسابك يفضل مربوط بجهازك بدون أي تعطيل.'
                  : 'Tip: Always open the platform in the same browser (Chrome or Safari), outside WhatsApp/Telegram in-app browsers, so your device stays recognized.'}
              </p>

              {orderError && <p className="text-xs text-rose-600 dark:text-rose-400">{orderError}</p>}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] disabled:opacity-50 transition-colors"
                >
                  {submitting ? '...' : t.submitProof}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.cancel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
