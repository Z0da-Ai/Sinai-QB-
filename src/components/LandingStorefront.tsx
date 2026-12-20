import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  GraduationCap,
  School,
  X,
} from 'lucide-react';
import type {
  EntitlementDoc,
  Locale,
  PaymentProvider,
  Product,
  SubscriptionDoc,
} from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';
import { formatEgp } from '../lib/securityLogic.ts';
import { getReadableFirestoreError } from '../lib/firebase.ts';
import { getProductModuleIds, getProductPlanId } from '../services/platformService.ts';
import {
  PAYMENT_ACCOUNT_NUMBER,
  SUPPORT_HANDLE,
  TELEGRAM_URL,
  WHATSAPP_URL,
} from '../lib/contactConfig.ts';

const HERO_IMG = '/src/assets/images/hero_sinai_qb_campus_1797688421124.jpg';
const FOCUS_IMG = '/src/assets/images/sinai_qb_exam_focus_1797688419603.jpg';

interface LandingStorefrontProps {
  locale: Locale;
  isAuthenticated: boolean;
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
}

export const LandingStorefront: React.FC<LandingStorefrontProps> = ({
  locale,
  isAuthenticated,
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

  // Image resilience
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [focusImgFailed, setFocusImgFailed] = useState(false);

  // Interactive track directory & catalog filter state
  const [activeTrackIdx, setActiveTrackIdx] = useState(0);
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'med_y2' | 'prep3'>('all');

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

  const activeProducts = products.filter((p) => p.isActive);
  const filteredProducts = activeProducts.filter((p) => {
    if (catalogFilter === 'all') return true;
    const isPrep3 = p.id.includes('prep3') || getProductPlanId(p)?.includes('prep3');
    return catalogFilter === 'prep3' ? Boolean(isPrep3) : !isPrep3;
  });

  const getProductBadge = (p: Product) => {
    if (p.id === 'prod_bundle_y2_s1_finals') {
      return isAr ? 'الباقة الشاملة · كل الموديولات + الخطة' : 'Full Finals Bundle · Best Value';
    }
    if (p.id === 'prod_qbank_res') {
      return isAr ? 'بنك أسئلة · موديول RES' : 'QBank · RES Module';
    }
    if (p.id === 'prod_qbank_bll') {
      return isAr ? 'بنك أسئلة · موديول BLL' : 'QBank · BLL Module';
    }
    const planId = getProductPlanId(p);
    if (planId === 'plan_y2_s1') {
      return isAr ? 'خطة مذاكرة · طب العريش' : 'Study Plan · Arish Medicine';
    }
    if (planId === 'plan_prep3_t1') {
      return isAr ? 'تالتة إعدادي · عام' : '3rd Prep · General';
    }
    if (planId === 'plan_prep3_lang_t1') {
      return isAr ? 'تالتة إعدادي · لغات' : '3rd Prep · Languages';
    }
    return t.plannerTag;
  };

  const getProductHighlights = (p: Product) => {
    if (p.id === 'prod_bundle_y2_s1_finals') {
      return isAr
        ? [
            'بنك RES (861 سؤال) + بنك BLL (587 سؤال) مفتوحان فورًا (MCQ ومقالي MEQ)',
            'بنك CVS يُفتح لك تلقائيًا فور إضافته بدون أي رسوم إضافية',
            'شامل خطة الامتياز ولم المتراكم لطب العريش الفرقة الثانية (172 مهمة)',
            'تكرار متباعد (SRS)، استرجاع نشط، شرح عربي، ووضع المراجعة',
          ]
        : [
            'Instant access to RES (861 Q) + BLL (587 Q) MCQ & MEQ banks',
            'CVS module unlocks automatically upon release at no extra cost',
            'Includes the Arish Medicine Y2 Term 1 Excellence & Catch-Up Plan',
            'Spaced Repetition (SRS), Active Recall, Arabic rationales & Study Mode',
          ];
    }
    if (p.id === 'prod_qbank_res') {
      return isAr
        ? [
            '861 سؤالًا حقيقيًا (815 MCQ + 46 مقالي MEQ) بالشرح العربي',
            'مقسّم لكل المواد: أناتومي، ميكرو، بيو، باثولوجي، هستولوجي، طفيليات، وأجنة',
            'تكرار متباعد (SRS) + فلتر ⭐ الأهم + استرجاع نشط + وضع المراجعة',
          ]
        : [
            '861 real questions (815 MCQ + 46 MEQ) with Arabic explanations',
            'Organized by subject: Anatomy, Micro, Biochem, Pathology, Histology & more',
            'Spaced Repetition, ⭐ High-Yield filter, Active Recall & Study Mode',
          ];
    }
    if (p.id === 'prod_qbank_bll') {
      return isAr
        ? [
            '587 سؤالًا حقيقيًا (539 MCQ + 48 مقالي MEQ) بالشرح العربي',
            'مقسّم لكل المواد: جينات، فارما، فسيولوجيا، بيو، الهيموجلوبين، وطفيليات',
            'تكرار متباعد (SRS) + فلتر ⭐ الأهم + استرجاع نشط + وضع المراجعة',
          ]
        : [
            '587 real questions (539 MCQ + 48 MEQ) with Arabic explanations',
            'Organized by subject: Genetics, Pharma, Physiology, Biochem, Hemoglobin & more',
            'Spaced Repetition, ⭐ High-Yield filter, Active Recall & Study Mode',
          ];
    }
    const planId = getProductPlanId(p);
    if (planId === 'plan_y2_s1') {
      return isAr
        ? [
            '52 يوم مذاكرة ومراجعة منظمة (172 مهمة كاملة)',
            'تشمل موديولات RES و BLL و CVS ومشروع البحث 1.2',
            'حفظ تلقائي لنسبة الإنجاز والمهام المكتملة',
          ]
        : [
            '52 structured study days (172 complete tasks)',
            'Covers RES, BLL, CVS & Research 1.2 modules',
            'Automatic progress tracking preserved across updates',
          ];
    }
    if (planId === 'plan_prep3_t1') {
      return isAr
        ? [
            'خطة إنقاذ 25 يومًا مقسمة على 140 مهمة يومية واضحة',
            'تغطي جميع مواد الترم الأول مع مراجعة نهائية وحل نماذج',
            'حفظ تلقائي لكل درس ومهمة يتم إنجازها',
          ]
        : [
            '25-day rescue plan divided into 140 clear daily tasks',
            'Covers all Term 1 subjects with structured reviews',
            'Automatic saved progress for every completed task',
          ];
    }
    if (planId === 'plan_prep3_lang_t1') {
      return isAr
        ? [
            'خطة إنقاذ 25 يومًا (140 مهمة) مخصصة لمسار اللغات',
            'تغطي Science و Math (Algebra & Geometry) و English وباقي المواد',
            'حفظ تلقائي لنسبة الإنجاز ومتابعة يومية سهلة',
          ]
        : [
            '25-day rescue plan (140 tasks) tailored for Languages',
            'Covers Science, Math (Algebra & Geometry), English & core subjects',
            'Automatic saved progress and clear daily tracking',
          ];
    }
    return isAr
      ? [
          'خطة مذاكرة وإنقاذ يومية منظمة لكل المواد',
          'باقة مستقلة خاصة بهذه الخطة فقط',
          'حفظ تلقائي للتقدم ونسبة الإنجاز',
        ]
      : [
          'Structured daily study and rescue checklist',
          'Dedicated package exclusively for this study plan',
          'Automatic progress tracking saved to your account',
        ];
  };

  const tracks = [
    {
      num: '01',
      planId: 'plan_y2_s1',
      targetView: 'qbank' as const,
      icon: GraduationCap,
      title: isAr
        ? 'طب العريش — الفرقة الثانية (بنوك أسئلة + خطة الامتياز)'
        : 'Arish Medicine — Year 2 (QBank + Excellence Plan)',
      tag: isAr ? '1,448 سؤال + خطة 52 يومًا' : '1,448 Q + 52-Day Plan',
      desc: isAr
        ? 'بنوك أسئلة تفاعلية لموديولات الترم الأول (RES بـ 861 سؤال + BLL بـ 587 سؤال + CVS قريبًا) بنظام MCQ ومقالي MEQ والتكرار المتباعد والاسترجاع النشط، إلى جانب خطة الامتياز ولم المتراكم.'
        : 'Interactive Term 1 Question Banks (RES 861 Q + BLL 587 Q + CVS coming soon) featuring MCQ & MEQ, Arabic rationales, Spaced Repetition & Active Recall — paired with the 52-day study plan.',
      highlights: isAr
        ? [
            'كل موديول أو الخطة لوحدها بـ 50 ج.م · أو الباقة الشاملة لكل حاجة بـ 150 ج.م',
            'أسئلة MCQ + مقالي MEQ مع شرح عربي واضح ونظام مراجعة يومي (SRS)',
            'خطة الامتياز 52 يومًا (172 مهمة) لتنظيم RES و BLL و CVS والبحث 1.2',
          ]
        : [
            '50 EGP per individual module or study plan · or 150 EGP All-Inclusive Finals Bundle',
            'MCQ + MEQ with Arabic explanations, High-Yield priority & SM-2 Daily Review',
            '52-day Excellence Plan (172 tasks) covering RES, BLL, CVS & Research 1.2',
          ],
      cta: isAr ? 'افتح بنك أسئلة طب العريش' : 'Open Arish Medicine QBank',
    },
    {
      num: '02',
      planId: 'plan_prep3_t1',
      targetView: 'planner' as const,
      icon: School,
      title: isAr ? 'تالتة إعدادي — عام (ترم أول)' : '3rd Prep — General (Term 1)',
      tag: isAr ? '25 يومًا · 140 مهمة' : '25 Days · 140 Tasks',
      desc: isAr
        ? 'خطة المذاكرة والإنقاذ لطلاب الصف الثالث الإعدادي (عام) للترم الأول، تقسّم المنهج والمراجعة النهائية إلى مهام يومية قصيرة وواضحة تمنع التراكم.'
        : 'A 25-day study and rescue plan for 3rd Preparatory (General track, Term 1), breaking every subject and revision sprint into clear daily tasks.',
      highlights: isAr
        ? [
            '25 يومًا من المذاكرة والمراجعة (140 مهمة يومية)',
            'تشمل العربي، الإنجليزي، الرياضيات، العلوم، الدراسات والتربية الدينية',
            'متابعة نسبة الإنجاز وحفظ كل مهمة مكتملة تلقائيًا',
          ]
        : [
            '25 days of guided study and revision (140 tasks)',
            'Covers Arabic, English, Math, Science, Social Studies & Religion',
            'Automatic progress tracking for every completed unit',
          ],
      cta: isAr ? 'استعرض خطة تالتة إعدادي عام' : 'View 3rd Prep General Plan',
    },
    {
      num: '03',
      planId: 'plan_prep3_lang_t1',
      targetView: 'planner' as const,
      icon: BookOpen,
      title: isAr ? 'تالتة إعدادي — لغات (ترم أول)' : '3rd Prep — Languages (Term 1)',
      tag: isAr ? '25 يومًا · 140 مهمة' : '25 Days · 140 Tasks',
      desc: isAr
        ? 'خطة المذاكرة والإنقاذ المخصصة لطلاب الصف الثالث الإعدادي (مدارس اللغات) للترم الأول، مصممة لتغطية Science و Math (Algebra & Geometry) وباقي المواد بأسلوب عملي مريح.'
        : 'A dedicated 25-day rescue plan for 3rd Preparatory Languages schools (Term 1), paced for Science, Math (Algebra & Geometry), English, and all core subjects.',
      highlights: isAr
        ? [
            '25 يومًا من المذاكرة والمراجعة (140 مهمة مخصصة للغات)',
            'تغطية كاملة لـ Science و Algebra & Geometry و English وباقي المواد',
            'متابعة دقيقة لكل مهمة وحفظ تلقائي داخل حسابك',
          ]
        : [
            '25-day Languages track sprint (140 structured tasks)',
            'Full coverage of Science, Algebra & Geometry, English & core subjects',
            'Accurate daily checklist with automatic cloud progress saving',
          ],
      cta: isAr ? 'استعرض خطة تالتة إعدادي لغات' : 'View 3rd Prep Languages Plan',
    },
  ];

  const activeTrack = tracks[activeTrackIdx] ?? tracks[0];
  const ActiveTrackIcon = activeTrack.icon;

  const faqs = [
    {
      q: isAr
        ? 'إيه الفرق بين الباقة الفردية (50 ج.م) والباقة الشاملة (150 ج.م)؟'
        : 'What is the difference between Individual Packages (50 EGP) and the Full Finals Bundle (150 EGP)?',
      a: isAr
        ? 'الباقة الفردية (50 ج.م) تفتح لك موديول واحد لوحده (RES أو BLL) أو خطة المذاكرة لوحدها. أما الباقة الشاملة (150 ج.م بدل 200 ج.م) فتفتح لك كل موديولات الترم الأول الثلاثة (RES + BLL فورًا ومعاهم CVS تلقائيًا فور رفعه) بالإضافة لخطة الامتياز ولم المتراكم كاملة.'
        : 'An individual package (50 EGP) unlocks one module (RES or BLL) or the study plan alone. The Full Finals Bundle (150 EGP instead of 200 EGP) unlocks all 3 Term 1 modules (RES + BLL immediately, plus CVS automatically on release) together with the complete Study Plan.',
    },
    {
      q: isAr ? 'إزاي بيتم الاشتراك وتفعيل الباقة؟' : 'How do subscriptions and activation work?',
      a: isAr
        ? 'اختر الباقة المناسبة لك، حوّل قيمتها عبر فودافون كاش أو إنستاباي على رقم 01032036303، وأرسل رقم مرجع التحويل، أو تواصل معنا على @Sinai_QB (واتساب وتليجرام) ليتم التفعيل فور المراجعة.'
        : 'Pick your package, transfer via Vodafone Cash or InstaPay to 01032036303, submit your transaction reference, or message @Sinai_QB on WhatsApp/Telegram for quick verification.',
    },
    {
      q: isAr ? 'هل موديول CVS متاح ضمن الباقة الشاملة (150 ج.م)؟' : 'Is the CVS module included in the 150 EGP Full Bundle?',
      a: isAr
        ? 'نعم. حاليًا متاح فورًا 1,448 سؤالًا في RES و BLL، وبمجرد رفع أسئلة موديول CVS على المنصة سيُفتح تلقائيًا لكل مشتركي الباقة الشاملة (150 ج.م) بدون أي دفع إضافي.'
        : 'Yes. 1,448 questions across RES and BLL are live right now, and as soon as CVS is uploaded it will automatically unlock for every 150 EGP Full Bundle subscriber.',
    },
  ];

  const handleTrackCta = (planId: string, targetView: 'planner' | 'qbank') => {
    if (targetView === 'qbank') {
      onNavigate('qbank');
      return;
    }
    if (onOpenPlan) {
      onOpenPlan(planId);
    } else {
      onNavigate('planner');
    }
  };

  return (
    <div className="w-full">
      {/* 1. Full-Bleed Architectural Hero Band */}
      <section className="relative overflow-hidden bg-white dark:bg-[#070d19] bg-architectural-grid border-b border-slate-200/80 dark:border-slate-800/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 end-0 h-[460px] w-[460px] rounded-full bg-[#c88a1e]/10 dark:bg-[#c88a1e]/8 blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            {/* Hero Copy Column */}
            <div className="lg:col-span-6 space-y-7">
              <div className="flex items-center gap-3">
                <span className="h-0.5 w-8 bg-[#c2841a] shrink-0" />
                <p className="text-xs sm:text-sm font-semibold text-[#c2841a] dark:text-[#e2ac49]">
                  {t.heroEyebrow}
                </p>
              </div>

              <h1 className="text-[clamp(2.25rem,4.6vw,3.75rem)] font-extrabold tracking-tight text-[#0b2545] dark:text-white leading-[1.15]">
                {isAr ? (
                  <>
                    بنوك أسئلة تفاعلية
                    <br />
                    <span className="text-[#c2841a] dark:text-[#e2ac49]">وخطط مذاكرة يومية</span> لامتياز مضمون.
                  </>
                ) : (
                  <>
                    Interactive <span className="text-[#c2841a] dark:text-[#e2ac49]">Question Banks</span>{' '}
                    &amp; daily study plans.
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
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-3.5 text-sm font-semibold text-[#0b2545] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    {t.heroCtaSecondary}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('qbank')}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-3.5 text-sm font-semibold text-[#0b2545] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    {t.navQBank}
                    <DirArrow className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-[#0b2545] dark:text-slate-200">
                  {isAr ? 'دفع سهل ومعتمد:' : 'Payments:'}
                </span>
                <span>Vodafone Cash</span>
                <span aria-hidden="true">·</span>
                <span>InstaPay</span>
              </div>
            </div>

            {/* Hero Visual Composition */}
            <div className="lg:col-span-6 relative">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0b2545] relative">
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
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#07192f]/90 via-[#07192f]/40 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white">
                      <p className="text-[11px] font-semibold text-[#f0c775]">
                        {isAr
                          ? 'طب العريش · تالتة إعدادي (عام ولغات)'
                          : 'Arish Medicine · 3rd Prep (General & Languages)'}
                      </p>
                      <p className="mt-1 text-sm sm:text-base font-semibold">
                        {isAr
                          ? 'كل خطة بباقة مستقلة ومتابعة يومية هادئة لإنجازك'
                          : 'Dedicated per-plan packages with calm daily progress tracking'}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center p-10 text-center text-white">
                    <GraduationCap className="h-12 w-12 text-[#e2ac49] mb-4" />
                    <p className="text-lg font-bold">Sinai QB</p>
                  </div>
                )}
              </div>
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

      {/* 2. Real Published Study Plans Overview (Warm Soft Canvas) */}
      <section className="bg-[#f6f7f9] dark:bg-[#0b1324] border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 space-y-10">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-bold tracking-wide text-[#c2841a] dark:text-[#e2ac49]">
              {isAr ? 'الخطط المتوفرة حاليًا' : 'Currently Available Plans'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b2545] dark:text-white">
              {isAr
                ? 'خطط مذاكرة وإنقاذ جاهزة للتشغيل الفوري'
                : 'Published study & rescue plans ready right now'}
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Track Selector Rail */}
            <div className="lg:col-span-5 divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
              {tracks.map((track, idx) => {
                const selected = idx === activeTrackIdx;
                return (
                  <button
                    key={track.planId}
                    type="button"
                    onClick={() => setActiveTrackIdx(idx)}
                    className={`w-full px-5 py-5 text-start transition-colors flex items-center justify-between gap-4 ${
                      selected
                        ? 'bg-[#0b2545] text-white'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`font-mono tabular-nums text-xs font-semibold ${
                          selected ? 'text-[#f0c775]' : 'text-[#c2841a]'
                        }`}
                      >
                        {track.num}.
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{track.title}</p>
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            selected ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {track.tag}
                        </p>
                      </div>
                    </div>
                    <DirArrow
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        selected ? 'text-[#f0c775]' : 'text-slate-400'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Right Active Track Detail Card */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0b2545]/6 dark:bg-[#c88a1e]/15 text-[#0b2545] dark:text-[#e2ac49]">
                    <ActiveTrackIcon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                    {activeTrack.tag}
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-[#0b2545] dark:text-white">
                  {activeTrack.title}
                </h3>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeTrack.desc}
                </p>
                <div className="pt-2 space-y-2.5">
                  {activeTrack.highlights.map((h) => (
                    <div
                      key={h}
                      className="flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      <Check className="h-4 w-4 text-[#c2841a] shrink-0" />
                      <span>{h}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleTrackCta(activeTrack.planId, activeTrack.targetView)}
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#0b2545] dark:text-[#e2ac49] hover:opacity-80 transition-opacity"
                >
                  <span>{activeTrack.cta}</span>
                  <DirArrow className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Real Published Packages Catalog (Clean White) */}
      <section
        id="catalog"
        className="bg-white dark:bg-[#070d19] border-b border-slate-200/80 dark:border-slate-800/80 scroll-mt-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-bold tracking-wide text-[#c2841a] dark:text-[#e2ac49]">
                {isAr ? 'الباقات المتوفرة حاليًا' : 'Available Packages'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b2545] dark:text-white">
                {t.storeTitle}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.storeSubtitle}
              </p>
            </div>

            {/* Crisp Category Filter Tabs */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-1 self-start">
              {(
                [
                  ['all', isAr ? `الكل (${activeProducts.length})` : `All (${activeProducts.length})`],
                  ['med_y2', isAr ? 'طب العريش · الفرقة الثانية' : 'Arish Medicine Y2'],
                  ['prep3', isAr ? 'تالتة إعدادي' : '3rd Prep'],
                ] as Array<['all' | 'med_y2' | 'prep3', string]>
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCatalogFilter(tab)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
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

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
              {isAr
                ? 'لا توجد باقات مفعلة حاليًا.'
                : 'No active packages are published right now.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {filteredProducts.map((product) => {
                const planId = getProductPlanId(product);
                const modIds = getProductModuleIds(product);
                const isFeatured = product.id === 'prod_bundle_y2_s1_finals';
                const isGoldHighlight = product.id === 'prod_qbank_y2_s1_all';
                const active = isProductActive(product);
                const pending = isProductPending(product);
                const savings =
                  product.compareAtEgp && product.compareAtEgp > product.priceEgp
                    ? product.compareAtEgp - product.priceEgp
                    : 0;
                const highlights = getProductHighlights(product);

                return (
                  <div
                    key={product.id}
                    className={`flex flex-col justify-between rounded-2xl border p-7 transition-colors ${
                      isFeatured
                        ? 'border-[#0b2545] bg-[#0b2545] text-white'
                        : isGoldHighlight
                          ? 'border-2 border-[#c88a1e]/60 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <div>
                      <div
                        className={`flex items-center justify-between gap-2 pb-4 border-b text-xs ${
                          isFeatured
                            ? 'border-white/15 text-[#f0c775]'
                            : isGoldHighlight
                              ? 'border-amber-200/70 dark:border-amber-900/50 text-[#c2841a] dark:text-[#e2ac49]'
                              : 'border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <span className="font-bold">{getProductBadge(product)}</span>
                        <span className="font-mono tabular-nums opacity-90">
                          {product.durationDays} {t.daysAccess}
                        </span>
                      </div>

                      <h3
                        className={`mt-5 text-lg sm:text-xl font-extrabold leading-snug ${
                          isFeatured ? 'text-white' : 'text-[#0b2545] dark:text-white'
                        }`}
                      >
                        {isAr ? product.nameAr : product.nameEn}
                      </h3>

                      <div className="mt-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <span
                          className={`text-4xl font-bold font-mono tabular-nums tracking-tight ${
                            isFeatured ? 'text-white' : 'text-[#0b2545] dark:text-white'
                          }`}
                        >
                          {formatEgp(product.priceEgp, locale)}
                        </span>
                        {product.compareAtEgp && product.compareAtEgp > product.priceEgp && (
                          <span
                            className={`text-sm line-through font-mono tabular-nums ${
                              isFeatured ? 'text-slate-300' : 'text-slate-400'
                            }`}
                          >
                            {formatEgp(product.compareAtEgp, locale)}
                          </span>
                        )}
                        {savings > 0 && (
                          <span
                            className={`text-xs font-bold font-mono tabular-nums ${
                              isFeatured
                                ? 'text-[#f0c775]'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {t.saveLabel} {formatEgp(savings, locale)}
                          </span>
                        )}
                      </div>

                      <p
                        className={`mt-4 text-sm leading-relaxed ${
                          isFeatured ? 'text-slate-200' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {isAr ? product.descriptionAr : product.descriptionEn}
                      </p>

                      <div
                        className={`mt-6 pt-5 border-t space-y-2.5 text-sm ${
                          isFeatured
                            ? 'border-white/15 text-slate-100'
                            : 'border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {highlights.map((item) => (
                          <div key={item} className="flex items-start gap-2.5">
                            <Check
                              className={`h-4 w-4 shrink-0 mt-0.5 ${
                                isFeatured ? 'text-[#f0c775]' : 'text-[#c2841a] dark:text-[#e2ac49]'
                              }`}
                            />
                            <span>{item}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-8">
                      {active ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (modIds.length > 0) {
                              onNavigate('qbank');
                            } else if (planId && onOpenPlan) {
                              onOpenPlan(planId);
                            } else {
                              onNavigate(product.grantsQBank ? 'qbank' : 'planner');
                            }
                          }}
                          className={`w-full rounded-xl border px-4 py-3 text-sm font-bold transition-colors ${
                            isFeatured
                              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                              : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50'
                          }`}
                        >
                          {modIds.length > 0
                            ? isAr
                              ? 'مفعّل — افتح بنك الأسئلة'
                              : 'Active — Open Question Bank'
                            : isAr
                              ? 'مفعّل — افتح الخطة الآن'
                              : t.activeAccess}
                        </button>
                      ) : pending ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('account')}
                          className={`w-full rounded-xl border px-4 py-3 text-sm font-bold ${
                            isFeatured
                              ? 'border-[#f0c775]/50 bg-[#c88a1e]/20 text-[#f8e1ad]'
                              : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {t.pendingApproval}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAuthenticated) {
                              onSignIn();
                              return;
                            }
                            setOrderError('');
                            setSelectedProduct(product);
                          }}
                          className={`w-full rounded-xl px-4 py-3 text-sm font-bold transition-colors ${
                            isFeatured
                              ? 'bg-[#c88a1e] text-white hover:bg-[#b07716]'
                              : isGoldHighlight
                                ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white hover:bg-[#081c36] dark:hover:bg-[#b07716]'
                                : 'border border-[#0b2545] dark:border-slate-600 text-[#0b2545] dark:text-slate-100 hover:bg-[#0b2545] hover:text-white dark:hover:bg-slate-800'
                          }`}
                        >
                          {t.buyNow}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 4. 3-Step Workflow + Editorial Portrait (Warm Soft Canvas) */}
      <section className="bg-[#f6f7f9] dark:bg-[#0b1324] border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-2.5">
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
                    title: isAr ? 'اختار خطتك الدراسية المناسبة' : 'Pick your exact study plan',
                    body: isAr
                      ? 'كل خطة لها باقتها المستقلة بسعرها الواضح—تختار فقط الخطة التي تخص سنتك ومسارك الدراسي.'
                      : 'Each study plan comes with its own standalone package and price—subscribe only to what you need.',
                  },
                  {
                    num: '02',
                    title: isAr ? 'أكّد اشتراكك بسهولة' : 'Activate with quick manual verification',
                    body: isAr
                      ? 'حوّل عبر فودافون كاش أو إنستاباي على رقم 01032036303 وأرسل رقم المرجع ليتم التفعيل.'
                      : 'Transfer via Vodafone Cash or InstaPay to 01032036303 and submit your reference for activation.',
                  },
                  {
                    num: '03',
                    title: isAr ? 'تابع مهامك اليومية ونسبة إنجازك' : 'Track daily tasks and progress',
                    body: isAr
                      ? 'علّم على كل مهمة تنجزها يوميًا ليُحفظ تقدمك تلقائيًا في حسابك على مدار الترم.'
                      : 'Check off each daily task and watch your completion progress stay saved automatically.',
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

            <div className="lg:col-span-5 aspect-[4/3] lg:aspect-auto lg:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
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

      {/* 5. Concise FAQ + Final Call-to-Action Band */}
      <section className="bg-white dark:bg-[#070d19]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4 space-y-2.5">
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

          {/* Quiet Closing Conversion Banner */}
          <div className="rounded-2xl bg-[#0b2545] bg-navy-dots text-white px-7 py-10 sm:px-12 sm:py-14 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="max-w-2xl space-y-2.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {isAr
                  ? 'جاهز تبدأ خطتك وتنظّم مذاكرتك من النهارده؟'
                  : 'Ready to organize your study plan starting today?'}
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {isAr
                  ? 'سجّل بحساب Google واختر الباقة الخاصة بخطتك الدراسية.'
                  : 'Sign in with Google and choose the dedicated package for your study plan.'}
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
