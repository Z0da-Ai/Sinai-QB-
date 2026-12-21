import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Gift,
  MessageCircle,
  Search,
  Tag,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  Locale,
  PaymentDoc,
  Product,
  SubscriptionDoc,
  UserProfile,
} from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';
import { formatEgp } from '../lib/securityLogic.ts';
import { getTimestampMs } from '../services/platformService.ts';
import {
  extractEgyptPhone,
  formatPaymentDateTime,
  formatProviderLabel,
} from '../lib/paymentNotifications.ts';

type PaymentFilter = 'pending' | 'active_subs' | 'all' | 'verified' | 'rejected' | 'refunded';

interface AdminBillingPanelProps {
  locale: Locale;
  isSuper: boolean;
  canBilling: boolean;
  busy: boolean;
  products: Product[];
  users: UserProfile[];
  subscriptions: SubscriptionDoc[];
  payments: PaymentDoc[];
  browserNotifyPermission: NotificationPermission | 'unsupported';
  soundEnabled: boolean;
  onRequestBrowserNotify: () => Promise<void>;
  onToggleSound: () => void;
  onRunAction: (fn: () => Promise<string | void>, successText: string) => Promise<void>;
  onApprovePayment: (payment: PaymentDoc, sub: SubscriptionDoc) => Promise<void>;
  onApprovePendingAsComplimentary: (
    payment: PaymentDoc,
    sub: SubscriptionDoc,
  ) => Promise<{ subscriptionId: string; refundedAmountEgp: number }>;
  onRejectPayment: (payment: PaymentDoc, sub: SubscriptionDoc) => Promise<void>;
  onRevokeSub: (sub: SubscriptionDoc, reason: string) => Promise<void>;
  onGrantComplimentarySub: (params: {
    targetUser: { uid: string; email: string; displayName: string };
    product?: Product;
    products?: Product[];
    durationDays: number;
    note?: string;
    refundPriorPayments?: boolean;
  }) => Promise<{ subscriptionIds: string[]; refundedAmountEgp: number }>;
  onUpdateProduct: (params: {
    product: Product;
    priceEgp: number;
    compareAtEgp?: number;
    durationDays: number;
    isActive: boolean;
  }) => Promise<void>;
}

export const AdminBillingPanel: React.FC<AdminBillingPanelProps> = ({
  locale,
  isSuper,
  canBilling,
  busy,
  products,
  users,
  subscriptions,
  payments,
  browserNotifyPermission,
  soundEnabled,
  onRequestBrowserNotify,
  onToggleSound,
  onRunAction,
  onApprovePayment,
  onApprovePendingAsComplimentary,
  onRejectPayment,
  onRevokeSub,
  onGrantComplimentarySub,
  onUpdateProduct,
}) => {
  const t = getCopy(locale);
  const isAr = locale === 'ar';

  const pendingTotalCount = useMemo(
    () => payments.filter((p) => p.status === 'pending').length,
    [payments],
  );

  // Default to pending queue when items need review, otherwise show all orders.
  const [filter, setFilter] = useState<PaymentFilter>(() =>
    payments.some((p) => p.status === 'pending') ? 'pending' : 'all',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'reject' | 'revoke' | 'free_pending';
    id: string;
  } | null>(null);

  // Collapsible secondary owner tools so the verification queue always leads cleanly.
  const [showCompGrant, setShowCompGrant] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [pricingSearch, setPricingSearch] = useState('');

  // Complimentary grant state (explicit selective items — nothing pre-checked)
  const [compUserUid, setCompUserUid] = useState('');
  const [compProductIds, setCompProductIds] = useState<string[]>([]);
  const [compDurationDays, setCompDurationDays] = useState(180);
  const [compNote, setCompNote] = useState('');
  const [compRefundPrior, setCompRefundPrior] = useState(true);

  // Pricing draft map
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

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const subById = useMemo(() => {
    const map = new Map<string, SubscriptionDoc>();
    for (const s of subscriptions) map.set(s.id, s);
    return map;
  }, [subscriptions]);

  const userByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const verifiedPaidByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of payments) {
      if (p.status === 'verified') {
        map.set(p.userId, (map.get(p.userId) ?? 0) + (Number(p.amountEgp) || 0));
      }
    }
    return map;
  }, [payments]);

  const metrics = useMemo(() => {
    const pendingList = payments.filter((p) => p.status === 'pending');
    const verifiedList = payments.filter((p) => p.status === 'verified');
    const rejectedList = payments.filter((p) => p.status === 'rejected');
    const refundedList = payments.filter((p) => p.status === 'refunded');
    const activeSubs = subscriptions.filter((s) => s.status === 'active');
    const freeActiveSubsCount = activeSubs.filter((s) => Number(s.priceEgp) === 0).length;
    const paidActiveSubsCount = activeSubs.length - freeActiveSubsCount;
    return {
      pendingCount: pendingList.length,
      pendingSum: pendingList.reduce((sum, p) => sum + (Number(p.amountEgp) || 0), 0),
      verifiedCount: verifiedList.length,
      verifiedSum: verifiedList.reduce((sum, p) => sum + (Number(p.amountEgp) || 0), 0),
      rejectedCount: rejectedList.length,
      refundedCount: refundedList.length,
      activeSubsCount: activeSubs.length,
      freeActiveSubsCount,
      paidActiveSubsCount,
    };
  }, [payments, subscriptions]);

  const enrichedActiveSubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subscriptions
      .filter((s) => s.status === 'active')
      .map((sub) => {
        const prod = productById.get(sub.productId);
        const user = userByUid.get(sub.userId);
        const studentName = sub.userName || user?.displayName || sub.userEmail.split('@')[0] || '—';
        const isFree = Number(sub.priceEgp) === 0;
        const productName = prod
          ? isAr
            ? prod.nameAr
            : prod.nameEn
          : sub.productCode.replace(/_/g, ' ');
        const activatedMs = getTimestampMs(sub.activatedAt) ?? getTimestampMs(sub.createdAt);
        const expiresMs = getTimestampMs(sub.expiresAt);
        return { sub, prod, studentName, isFree, productName, activatedMs, expiresMs };
      })
      .filter(({ sub, studentName, productName }) => {
        if (!q) return true;
        return (
          sub.transactionRef.toLowerCase().includes(q) ||
          sub.userEmail.toLowerCase().includes(q) ||
          studentName.toLowerCase().includes(q) ||
          productName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.activatedMs ?? 0) - (a.activatedMs ?? 0));
  }, [subscriptions, productById, userByUid, searchQuery, isAr]);

  const enrichedPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments
      .map((pay) => {
        const sub = subById.get(pay.subscriptionId);
        const prod = sub ? productById.get(sub.productId) : undefined;
        const user = userByUid.get(pay.userId);
        const studentName = sub?.userName || user?.displayName || pay.userEmail.split('@')[0] || '—';
        const isUserSuspended = user?.accountStatus === 'suspended';
        const productName = prod
          ? isAr
            ? prod.nameAr
            : prod.nameEn
          : sub?.productCode
            ? sub.productCode.replace(/_/g, ' ')
            : '—';
        const createdMs = getTimestampMs(pay.createdAt);
        const verifiedMs = getTimestampMs(pay.verifiedAt);
        const senderPhone = extractEgyptPhone(pay.receiptNote);
        return { pay, sub, prod, studentName, isUserSuspended, productName, createdMs, verifiedMs, senderPhone };
      })
      .filter(({ pay, sub, studentName, productName }) => {
        if (filter !== 'all' && filter !== 'active_subs') {
          if (filter === 'refunded') {
            if (pay.status !== 'refunded' && sub?.status !== 'refunded') return false;
          } else if (pay.status !== filter) {
            return false;
          }
        }
        if (!q) return true;
        return (
          pay.externalRef.toLowerCase().includes(q) ||
          pay.userEmail.toLowerCase().includes(q) ||
          studentName.toLowerCase().includes(q) ||
          productName.toLowerCase().includes(q) ||
          (pay.receiptNote || '').toLowerCase().includes(q) ||
          formatProviderLabel(pay.provider, locale).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Pending always bubbles up when viewing 'all'
        if (filter === 'all') {
          const ap = a.pay.status === 'pending' ? 0 : 1;
          const bp = b.pay.status === 'pending' ? 0 : 1;
          if (ap !== bp) return ap - bp;
        }
        return (b.createdMs ?? 0) - (a.createdMs ?? 0);
      });
  }, [payments, subById, productById, userByUid, filter, searchQuery, isAr, locale]);

  const filteredProducts = useMemo(() => {
    const q = pricingSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.nameAr.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q),
    );
  }, [products, pricingSearch]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  const statusLabel = (payStatus: PaymentDoc['status'], subStatus?: SubscriptionDoc['status']) => {
    if (subStatus === 'refunded' || payStatus === 'refunded') {
      return {
        text: isAr ? 'مسترد / موقوف' : 'Refunded',
        className: 'text-slate-600 dark:text-slate-400',
      };
    }
    if (payStatus === 'verified') {
      return {
        text: isAr ? 'معتمد ومفعّل' : 'Verified',
        className: 'text-emerald-700 dark:text-emerald-400',
      };
    }
    if (payStatus === 'pending') {
      return {
        text: isAr ? 'بانتظار المراجعة' : 'Pending',
        className: 'text-amber-700 dark:text-amber-400',
      };
    }
    return {
      text: isAr ? 'مرفوض' : 'Rejected',
      className: 'text-rose-700 dark:text-rose-400',
    };
  };

  const notifyStatusText =
    browserNotifyPermission === 'granted'
      ? isAr
        ? 'إشعارات المتصفح مفعّلة'
        : 'Browser alerts on'
      : browserNotifyPermission === 'denied'
        ? isAr
          ? 'الإشعارات محظورة'
          : 'Alerts blocked'
        : browserNotifyPermission === 'unsupported'
          ? isAr
            ? 'إشعارات داخلية فقط'
            : 'In-app only'
          : isAr
            ? 'تفعيل إشعارات المتصفح'
            : 'Enable browser alerts';

  return (
    <div className="space-y-6">

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setFilter('pending')}
          className={`text-start rounded-xl border p-5 transition-colors bg-white dark:bg-slate-900 ${
            filter === 'pending'
              ? 'border-amber-400 dark:border-amber-500/70'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'بانتظار المراجعة' : 'Pending Review'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {metrics.pendingCount}
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {formatEgp(metrics.pendingSum, locale)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('verified')}
          className={`text-start rounded-xl border p-5 transition-colors bg-white dark:bg-slate-900 ${
            filter === 'verified'
              ? 'border-emerald-400 dark:border-emerald-500/70'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'مدفوعات معتمدة' : 'Verified Revenue'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatEgp(metrics.verifiedSum, locale)}
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {metrics.verifiedCount} {isAr ? 'عملية' : 'payments'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('active_subs')}
          className={`text-start rounded-xl border p-5 transition-colors bg-white dark:bg-slate-900 ${
            filter === 'active_subs'
              ? 'border-[#0b2545] dark:border-[#c88a1e]'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'اشتراكات نشطة' : 'Active Subscriptions'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.activeSubsCount}
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {isAr
              ? `${metrics.paidActiveSubsCount} مدفوع · ${metrics.freeActiveSubsCount} مجاني (0 ج.م)`
              : `${metrics.paidActiveSubsCount} paid · ${metrics.freeActiveSubsCount} free (0 EGP)`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('rejected')}
          className={`text-start rounded-xl border p-5 transition-colors bg-white dark:bg-slate-900 ${
            filter === 'rejected'
              ? 'border-rose-400 dark:border-rose-500/70'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr ? 'مرفوضة / مستردة' : 'Rejected / Refunded'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {metrics.rejectedCount + metrics.refundedCount}
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {metrics.rejectedCount} {isAr ? 'مرفوض' : 'rejected'} · {metrics.refundedCount}{' '}
            {isAr ? 'مسترد' : 'refunded'}
          </p>
        </button>
      </div>

      {/* Primary Verification Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Toolbar: title, status filter tabs, search */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isAr ? 'سجل ومراجعة طلبات الدفع' : 'Payment Verification Queue'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'الإشعارات تصلك فقط عند تأكيد طالب للدفع لتراجعه وتفعّل له الاشتراك بضغطة واحدة.'
                  : 'Alerts fire strictly when a customer confirms payment so you can verify and activate immediately.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (browserNotifyPermission === 'default') {
                    void onRequestBrowserNotify();
                  }
                }}
                disabled={
                  browserNotifyPermission === 'granted' ||
                  browserNotifyPermission === 'denied' ||
                  browserNotifyPermission === 'unsupported'
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 disabled:opacity-75 whitespace-nowrap shrink-0"
              >
                {browserNotifyPermission === 'denied' || browserNotifyPermission === 'unsupported' ? (
                  <BellOff className="h-3 w-3 shrink-0" />
                ) : (
                  <Bell className="h-3 w-3 text-[#c2841a] dark:text-[#e2ac49] shrink-0" />
                )}
                <span>{notifyStatusText}</span>
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {soundEnabled ? (
                  <Volume2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <VolumeX className="h-3 w-3 text-slate-400 shrink-0" />
                )}
                <span>{soundEnabled ? (isAr ? 'الصوت مفعّل' : 'Sound on') : isAr ? 'الصوت مكتوم' : 'Muted'}</span>
              </button>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {enrichedPayments.length} / {payments.length} {isAr ? 'طلب' : 'orders'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Segmented filter tabs */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
              {(
                [
                  ['pending', isAr ? `قيد المراجعة (${pendingTotalCount})` : `Pending (${pendingTotalCount})`],
                  ['active_subs', isAr ? `الاشتراكات النشطة (${metrics.activeSubsCount})` : `Active Access (${metrics.activeSubsCount})`],
                  ['all', isAr ? 'كل الطلبات' : 'All Orders'],
                  ['verified', isAr ? 'معتمد' : 'Verified'],
                  ['rejected', isAr ? 'مرفوض' : 'Rejected'],
                  ['refunded', isAr ? 'مسترد' : 'Refunded'],
                ] as Array<[PaymentFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filter === key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Search input */}
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="h-4 w-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isAr
                    ? 'بحث برقم المرجع أو الإيميل أو الاسم أو الباقة...'
                    : 'Search reference, student, email, or package...'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0b2545]/20 dark:focus:ring-[#c88a1e]/30"
              />
            </div>
          </div>
        </div>

        {/* Queue Rows OR Active Subscriptions Table */}
        {filter === 'active_subs' ? (
          enrichedActiveSubs.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {isAr
                  ? 'لا توجد اشتراكات نشطة مطابقة حالياً.'
                  : 'No active subscriptions match the current search.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 text-start font-medium">
                      {isAr ? 'الطالب' : 'Student'}
                    </th>
                    <th className="py-3 px-3 text-start font-medium">
                      {isAr ? 'الباقة والمرجع' : 'Package & Ref'}
                    </th>
                    <th className="py-3 px-3 text-start font-medium">
                      {isAr ? 'النوع والقيمة' : 'Type & Value'}
                    </th>
                    <th className="py-3 px-3 text-start font-medium">
                      {isAr ? 'الانتهاء' : 'Expires'}
                    </th>
                    <th className="py-3 px-4 text-end font-medium">
                      {isAr ? 'إدارة الاشتراك' : 'Manage'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {enrichedActiveSubs.map(({ sub, studentName, isFree, productName, expiresMs }) => {
                    const isConfirmingRevoke =
                      confirmAction?.kind === 'revoke' && confirmAction.id === sub.id;
                    const expFmt = formatPaymentDateTime(expiresMs, locale);
                    return (
                      <tr
                        key={sub.id}
                        className="align-top transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3.5 px-4 min-w-[200px]">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {studentName}
                          </p>
                          <p dir="ltr" className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                            {sub.userEmail}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 min-w-[200px]">
                          <p className="text-xs font-semibold text-[#0b2545] dark:text-[#e2ac49]">
                            {productName}
                          </p>
                          <p dir="ltr" className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {sub.transactionRef}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {isFree ? (
                            <div>
                              <span className="text-xs font-semibold text-sky-700 dark:text-sky-400 font-mono">
                                {isAr ? 'تفعيل مجاني · 0 ج.م' : 'Complimentary · 0 EGP'}
                              </span>
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {isAr ? 'لا يُحتسب في الإيرادات' : 'Excluded from revenue'}
                              </p>
                            </div>
                          ) : (
                            <span className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatEgp(sub.priceEgp, locale)}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                          {expFmt.full || expFmt.relative || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-end whitespace-nowrap">
                          {canBilling ? (
                            isConfirmingRevoke ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setConfirmAction(null);
                                    void onRunAction(
                                      () => onRevokeSub(sub, 'Revoked by admin'),
                                      isAr
                                        ? `تم إلغاء الاشتراك ${sub.transactionRef} فورًا.`
                                        : `Subscription ${sub.transactionRef} revoked immediately.`,
                                    );
                                  }}
                                  className="rounded-md bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                                >
                                  {isAr ? 'تأكيد الإلغاء' : 'Confirm revoke'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction(null)}
                                  className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                                >
                                  {t.cancel}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmAction({ kind: 'revoke', id: sub.id })}
                                className="rounded-md border border-rose-300 dark:border-rose-800 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 transition-colors"
                              >
                                {isAr ? 'إلغاء الاشتراك' : 'Revoke Access'}
                              </button>
                            )
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : enrichedPayments.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {payments.length === 0
                ? isAr
                  ? 'لا توجد طلبات دفع مسجلة حتى الآن.'
                  : 'No payment records submitted yet.'
                : filter === 'pending' && !searchQuery
                  ? isAr
                    ? 'مفيش طلبات دفع بانتظار المراجعة حالياً.'
                    : 'No pending payments waiting for review right now.'
                  : isAr
                    ? 'لا توجد طلبات مطابقة للبحث أو التصفية الحالية.'
                    : 'No payments match the current filter or search.'}
            </p>
            {(filter !== 'all' || searchQuery) && payments.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSearchQuery('');
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {isAr ? 'عرض كل الطلبات' : 'Show all payments'}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 text-start font-medium">
                    {isAr ? 'الطالب والباقة' : 'Student & Package'}
                  </th>
                  <th className="py-3 px-3 text-start font-medium">
                    {isAr ? 'التحويل والمرجع' : 'Transfer & Reference'}
                  </th>
                  <th className="py-3 px-3 text-end font-medium">
                    {isAr ? 'المبلغ' : 'Amount'}
                  </th>
                  <th className="py-3 px-3 text-start font-medium">
                    {isAr ? 'التوقيت' : 'Submitted'}
                  </th>
                  <th className="py-3 px-3 text-start font-medium">
                    {isAr ? 'الحالة' : 'Status'}
                  </th>
                  <th className="py-3 px-4 text-end font-medium">
                    {isAr ? 'إجراء' : 'Action'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {enrichedPayments.map(
                  ({ pay, sub, studentName, isUserSuspended, productName, createdMs, senderPhone }) => {
                    const st = statusLabel(pay.status, sub?.status);
                    const dt = formatPaymentDateTime(createdMs, locale);
                    const isConfirmingReject =
                      confirmAction?.kind === 'reject' && confirmAction.id === pay.id;
                    const isConfirmingRevoke =
                      confirmAction?.kind === 'revoke' && confirmAction.id === sub?.id;

                    return (
                      <tr
                        key={pay.id}
                        className={`align-top transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                          pay.status === 'pending'
                            ? 'bg-amber-50/35 dark:bg-amber-950/10'
                            : ''
                        }`}
                      >
                        {/* Student & Package */}
                        <td className="py-3.5 px-4 min-w-[200px]">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {studentName}
                            {isUserSuspended && (
                              <span className="ms-2 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                · {isAr ? 'حساب موقوف' : 'Deactivated'}
                              </span>
                            )}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <span dir="ltr" className="font-mono truncate max-w-[190px]">
                              {pay.userEmail}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`email_${pay.id}`, pay.userEmail)}
                              title={isAr ? 'نسخ الإيميل' : 'Copy email'}
                              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors shrink-0"
                            >
                              {copiedKey === `email_${pay.id}` ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                          <p className="mt-1 text-xs font-medium text-[#0b2545] dark:text-[#e2ac49]">
                            {productName}
                          </p>
                        </td>

                        {/* Provider, Ref, Receipt Note */}
                        <td className="py-3.5 px-3 min-w-[210px]">
                          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {formatProviderLabel(pay.provider, locale)}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span
                              dir="ltr"
                              className="font-mono text-xs font-semibold text-slate-900 dark:text-white select-all"
                            >
                              {pay.externalRef}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`ref_${pay.id}`, pay.externalRef)}
                              title={isAr ? 'نسخ المرجع' : 'Copy reference'}
                              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors shrink-0"
                            >
                              {copiedKey === `ref_${pay.id}` ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                          {pay.receiptNote && (
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 break-words max-w-[260px]">
                              {pay.receiptNote}
                            </p>
                          )}
                          {senderPhone && (
                            <a
                              href={`https://wa.me/${senderPhone}?text=${encodeURIComponent(
                                isAr
                                  ? `أهلاً بك في Sinai QB، بخصوص طلب الدفع رقم ${pay.externalRef} لباقة ${productName}`
                                  : `Hello from Sinai QB regarding payment ref ${pay.externalRef} for ${productName}`,
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4"
                            >
                              <MessageCircle className="h-3 w-3 shrink-0" />
                              <span>{isAr ? 'واتساب المحوّل' : 'WhatsApp sender'}</span>
                            </a>
                          )}
                        </td>

                        {/* Amount */}
                        <td className="py-3.5 px-3 text-end font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                          {formatEgp(pay.amountEgp, locale)}
                        </td>

                        {/* Time */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {dt.relative}
                          </p>
                          {dt.full && (
                            <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {dt.full}
                            </p>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className={`text-xs font-semibold ${st.className}`}>
                            {st.text}
                          </span>
                          {!sub && (
                            <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400">
                              {isAr ? 'الاشتراك غير مرتبط' : 'Subscription missing'}
                            </p>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-end whitespace-nowrap">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            {pay.status === 'pending' && sub && canBilling && (
                              <>
                                {isConfirmingReject ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setConfirmAction(null);
                                        void onRunAction(
                                          () => onRejectPayment(pay, sub),
                                          isAr
                                            ? `تم رفض الطلب ${pay.externalRef}.`
                                            : `Payment ${pay.externalRef} rejected.`,
                                        );
                                      }}
                                      className="rounded-md bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                                    >
                                      {isAr ? 'تأكيد الرفض' : 'Confirm reject'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmAction(null)}
                                      className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                                    >
                                      {t.cancel}
                                    </button>
                                  </>
                                ) : confirmAction?.kind === 'free_pending' && confirmAction.id === pay.id ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setConfirmAction(null);
                                        void onRunAction(
                                          async () => {
                                            const res = await onApprovePendingAsComplimentary(pay, sub);
                                            if (isAr) {
                                              return res.refundedAmountEgp > 0
                                                ? `تم تفعيل ${productName} مجانًا (0 ج.م) لـ ${studentName} وتم استرداد وخصم ${formatEgp(res.refundedAmountEgp, 'ar')} مدفوعة سابقًا من الإيرادات.`
                                                : `تم تفعيل ${productName} مجانًا (0 ج.م) لـ ${studentName} بدون احتساب أي ربح في الإيرادات.`;
                                            }
                                            return res.refundedAmountEgp > 0
                                              ? `Activated ${productName} complimentary (0 EGP) for ${studentName} and refunded ${formatEgp(res.refundedAmountEgp, 'en')} prior paid.`
                                              : `Activated ${productName} complimentary (0 EGP) for ${studentName} with zero revenue counted.`;
                                          },
                                          isAr
                                            ? `تم تفعيل ${productName} مجانًا (0 ج.م) لـ ${studentName}.`
                                            : `Activated ${productName} complimentary (0 EGP) for ${studentName}.`,
                                        );
                                      }}
                                      className="rounded-md bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                                    >
                                      {isAr ? 'تأكيد مجاني · 0 ج.م' : 'Confirm free · 0 EGP'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmAction(null)}
                                      className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                                    >
                                      {t.cancel}
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void onRunAction(
                                          () => onApprovePayment(pay, sub),
                                          isAr
                                            ? `تم اعتماد ${pay.externalRef} وتفعيل الاشتراك لـ ${studentName}.`
                                            : `Payment ${pay.externalRef} verified and subscription activated.`,
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                      <span>{t.approvePayment}</span>
                                    </button>
                                    {isSuper && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          setConfirmAction({ kind: 'free_pending', id: pay.id })
                                        }
                                        className="inline-flex items-center gap-1 rounded-md border border-sky-300 dark:border-sky-800 px-2.5 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 disabled:opacity-50 transition-colors"
                                      >
                                        <Gift className="h-3.5 w-3.5 shrink-0" />
                                        <span>{isAr ? 'تفعيل مجاني (0 ج.م)' : 'Free (0 EGP)'}</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        setConfirmAction({ kind: 'reject', id: pay.id })
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                                    >
                                      <XCircle className="h-3.5 w-3.5 shrink-0" />
                                      <span>{t.rejectPayment}</span>
                                    </button>
                                  </>
                                )}
                              </>
                            )}

                            {sub && sub.status === 'active' && canBilling && (
                              <>
                                {isConfirmingRevoke ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setConfirmAction(null);
                                        void onRunAction(
                                          () =>
                                            onRevokeSub(sub, 'Refunded / suspended by admin'),
                                          isAr
                                            ? `تم إيقاف الاشتراك ${sub.transactionRef} فورًا.`
                                            : `Subscription ${sub.transactionRef} revoked immediately.`,
                                        );
                                      }}
                                      className="rounded-md bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                                    >
                                      {isAr ? 'تأكيد الإيقاف' : 'Confirm revoke'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmAction(null)}
                                      className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                                    >
                                      {t.cancel}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      setConfirmAction({ kind: 'revoke', id: sub.id })
                                    }
                                    className="rounded-md border border-rose-300 dark:border-rose-800 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 transition-colors"
                                  >
                                    {t.refundSub}
                                  </button>
                                )}
                              </>
                            )}

                            {(!canBilling || (pay.status !== 'pending' && sub?.status !== 'active')) && (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  },
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Owner-only Secondary Tools (Collapsible to keep focus on payments) */}
      {isSuper && products.length > 0 && (
        <div className="space-y-4">
          {/* Grant Complimentary Subscription */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCompGrant((v) => !v)}
              className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Gift className="h-4 w-4 text-[#c2841a] dark:text-[#e2ac49] shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isAr
                      ? 'تفعيل مجاني لصديق أو ضيف (0 ج.م بدون أرباح وهمية)'
                      : 'Grant Free Friend / Complimentary Access (0 EGP)'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'صلاحية المالك فقط · تفعيل فوري لأي حساب بـ 0 ج.م ولا يُحتسب في الإيرادات أو الأرباح نهائيًا'
                      : 'Owner only · Instant 0 EGP activation — never counted in Verified Revenue'}
                  </p>
                </div>
              </div>
              {showCompGrant ? (
                <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
              )}
            </button>

            {showCompGrant && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const target = users.find((u) => u.uid === (compUserUid || users[0]?.uid));
                  const selectedProds = products.filter((p) => compProductIds.includes(p.id));
                  if (!target || selectedProds.length === 0) return;
                  const names = selectedProds
                    .map((p) => (isAr ? p.nameAr : p.nameEn))
                    .join(' + ');
                  void onRunAction(
                    async () => {
                      const res = await onGrantComplimentarySub({
                        targetUser: {
                          uid: target.uid,
                          email: target.email,
                          displayName: target.displayName,
                        },
                        products: selectedProds,
                        durationDays: compDurationDays,
                        refundPriorPayments: compRefundPrior,
                        note: compNote,
                      });
                      setCompNote('');
                      setCompProductIds([]);
                      if (isAr) {
                        return res.refundedAmountEgp > 0
                          ? `تم التفعيل المجاني (${names}) لـ ${target.email} وتم استرداد وخصم ${formatEgp(res.refundedAmountEgp, 'ar')} مدفوعة سابقًا من الإيرادات.`
                          : `تم تفعيل (${names}) مجانًا للحساب ${target.email} بدون احتساب أي ربح.`;
                      }
                      return res.refundedAmountEgp > 0
                        ? `Granted free access (${names}) to ${target.email} and refunded ${formatEgp(res.refundedAmountEgp, 'en')} prior paid revenue.`
                        : `Complimentary (${names}) granted to ${target.email} at 0 EGP.`;
                    },
                    isAr
                      ? `تم تفعيل الاشتراك مجانًا للحساب ${target.email}.`
                      : `Complimentary access granted to ${target.email}.`,
                  );
                }}
                className="px-5 pb-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4"
              >
                {users.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {isAr
                      ? 'لا توجد حسابات مسجلة بعد — بمجرد تسجيل دخول أي حساب بـ Google سيظهر هنا.'
                      : 'No registered accounts yet — any Google account will appear here after signing in.'}
                  </p>
                ) : (() => {
                  const targetUid = compUserUid || users[0]?.uid || '';
                  const targetPaidTotal = verifiedPaidByUid.get(targetUid) ?? 0;
                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                        <label className="md:col-span-2 block space-y-1 text-xs">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {isAr ? 'الحساب المستهدف' : 'Target Account'}
                          </span>
                          <select
                            value={targetUid}
                            onChange={(e) => setCompUserUid(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                          >
                            {users.map((u) => {
                              const paid = verifiedPaidByUid.get(u.uid) ?? 0;
                              return (
                                <option key={u.uid} value={u.uid}>
                                  {u.email} ({u.displayName})
                                  {paid > 0
                                    ? isAr
                                      ? ` — مدفوع سابقًا ${paid} ج.م`
                                      : ` — paid ${paid} EGP`
                                    : ''}
                                </option>
                              );
                            })}
                          </select>
                        </label>
                        <label className="block space-y-1 text-xs">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {isAr ? 'المدة (بالأيام)' : 'Duration (Days)'}
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            value={compDurationDays}
                            onChange={(e) => setCompDurationDays(Number(e.target.value))}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        </label>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {isAr
                            ? 'حدد الحاجات المعينة اللي عايز تفعلها مجانًا لهذا الحساب فقط:'
                            : 'Select the specific module(s) / plan(s) to unlock for free:'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {products
                            .filter((p) => p.isActive)
                            .map((p) => {
                              const checked = compProductIds.includes(p.id);
                              const scopeHint =
                                p.code === 'academic_bundle'
                                  ? isAr
                                    ? 'خطة + بنك الأسئلة'
                                    : 'Plan + QBanks'
                                  : p.code === 'academic_planner'
                                    ? isAr
                                      ? 'خطة المذاكرة فقط'
                                      : 'Study Plan only'
                                    : isAr
                                      ? 'بنك أسئلة فقط'
                                      : 'QBank only';
                              return (
                                <label
                                  key={p.id}
                                  className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${
                                    checked
                                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      setCompProductIds((prev) =>
                                        e.target.checked
                                          ? [...prev, p.id]
                                          : prev.filter((id) => id !== p.id),
                                      );
                                    }}
                                    className="mt-0.5 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                      {isAr ? p.nameAr : p.nameEn}
                                    </span>
                                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                      {scopeHint} · {isAr ? 'مجاني 0 ج.م' : '0 EGP'}
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                        </div>
                      </div>

                      {targetPaidTotal > 0 && (
                        <label className="flex items-start gap-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/30 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={compRefundPrior}
                            onChange={(e) => setCompRefundPrior(e.target.checked)}
                            className="mt-0.5 rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                          />
                          <span>
                            {isAr
                              ? `استرداد وخصم المبلغ المدفوع سابقًا (${formatEgp(targetPaidTotal, 'ar')}) من الإيرادات — لأن الحساب يتحوّل لتفعيل مجاني وفلوسه هترجعله.`
                              : `Refund & deduct previously paid ${formatEgp(targetPaidTotal, 'en')} from verified revenue on free conversion.`}
                          </span>
                        </label>
                      )}

                      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                        <input
                          type="text"
                          maxLength={140}
                          value={compNote}
                          onChange={(e) => setCompNote(e.target.value)}
                          placeholder={
                            isAr
                              ? 'ملاحظة اختيارية في سجل التدقيق (مثل: حساب اختبار / صديق)'
                              : 'Optional audit note (e.g. test account / friend)'
                          }
                          className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          disabled={busy || compProductIds.length === 0}
                          className="rounded-lg bg-[#0b2545] dark:bg-[#c88a1e] px-5 py-2 text-xs font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          {isAr
                            ? `تفعيل المحدد مجانًا (${compProductIds.length})`
                            : `Grant selected free (${compProductIds.length})`}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </form>
            )}
          </div>

          {/* Product Pricing & Duration */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPricing((v) => !v)}
              className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Tag className="h-4 w-4 text-[#c2841a] dark:text-[#e2ac49] shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isAr
                      ? `إدارة الأسعار ومدة الاشتراك (${products.length} باقة)`
                      : `Product Pricing & Duration (${products.length} packages)`}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'صلاحية المالك فقط · تُطبَّق الأسعار الجديدة على الطلبات الجديدة فقط'
                      : 'Owner only · Updated prices apply strictly to new orders'}
                  </p>
                </div>
              </div>
              {showPricing ? (
                <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
              )}
            </button>

            {showPricing && (
              <div className="border-t border-slate-100 dark:border-slate-800">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="relative max-w-sm">
                    <Search className="h-4 w-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="search"
                      value={pricingSearch}
                      onChange={(e) => setPricingSearch(e.target.value)}
                      placeholder={isAr ? 'ابحث عن باقة...' : 'Filter packages...'}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProducts.map((prod) => {
                    const draft = getProductDraft(prod);
                    return (
                      <div
                        key={prod.id}
                        className="px-5 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                      >
                        <div className="lg:col-span-5 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {isAr ? prod.nameAr : prod.nameEn}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {prod.id}
                          </p>
                        </div>
                        <div className="lg:col-span-2">
                          <label className="block lg:hidden text-[11px] text-slate-500 mb-0.5">
                            {isAr ? 'السعر (ج.م)' : 'Price (EGP)'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={draft.priceEgp}
                            aria-label={isAr ? 'السعر' : 'Price'}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [prod.id]: { ...draft, priceEgp: Number(e.target.value) },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="lg:col-span-2">
                          <label className="block lg:hidden text-[11px] text-slate-500 mb-0.5">
                            {isAr ? 'قبل الخصم' : 'Compare At'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            placeholder={isAr ? 'قبل الخصم' : 'Compare at'}
                            value={draft.compareAtEgp}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [prod.id]: { ...draft, compareAtEgp: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="lg:col-span-1">
                          <label className="block lg:hidden text-[11px] text-slate-500 mb-0.5">
                            {isAr ? 'أيام' : 'Days'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            value={draft.durationDays}
                            aria-label={isAr ? 'المدة بالأيام' : 'Days'}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [prod.id]: { ...draft, durationDays: Number(e.target.value) },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-3">
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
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
                            <span>{isAr ? 'مفعّل' : 'Active'}</span>
                          </label>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void onRunAction(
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
                                isAr
                                  ? `تم تحديث سعر ${prod.nameAr} إلى ${draft.priceEgp} ج.م.`
                                  : `Updated ${prod.nameEn} price to ${draft.priceEgp} EGP.`,
                              )
                            }
                            className="rounded-md bg-[#0b2545] dark:bg-[#c88a1e] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            {isAr ? 'حفظ' : 'Save'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
