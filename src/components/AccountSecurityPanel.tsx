import React from 'react';
import { Laptop, CheckCircle2, Smartphone, Tablet } from 'lucide-react';
import type {
  ActiveSession,
  EntitlementDoc,
  Locale,
  LoginEvent,
  Product,
  RegisteredDevice,
  SecurityPolicy,
  SubscriptionDoc,
  UserRoleCode,
} from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';
import { formatEgp } from '../lib/securityLogic.ts';

interface AccountSecurityPanelProps {
  locale: Locale;
  email: string;
  displayName: string;
  role: UserRoleCode;
  products?: Product[];
  entitlements: EntitlementDoc[];
  subscriptions: SubscriptionDoc[];
  devices: RegisteredDevice[];
  activeSession: ActiveSession | null;
  loginEvents: LoginEvent[];
  policy: SecurityPolicy;
}

export const AccountSecurityPanel: React.FC<AccountSecurityPanelProps> = ({
  locale,
  email,
  displayName,
  role,
  products = [],
  entitlements,
  subscriptions,
  devices,
  activeSession,
  loginEvents,
}) => {
  const t = getCopy(locale);
  const isAr = locale === 'ar';

  const getSubscriptionLabel = (sub: SubscriptionDoc) => {
    const matched = products.find((p) => p.id === sub.productId);
    if (matched) {
      return isAr ? matched.nameAr : matched.nameEn;
    }
    return sub.productCode.replace('_', ' ');
  };

  const DeviceIcon = ({ type }: { type: RegisteredDevice['deviceType'] }) => {
    if (type === 'mobile') return <Smartphone className="h-4 w-4 text-[#0b2545] dark:text-[#e2ac49]" />;
    if (type === 'tablet') return <Tablet className="h-4 w-4 text-[#0b2545] dark:text-[#e2ac49]" />;
    return <Laptop className="h-4 w-4 text-[#0b2545] dark:text-[#e2ac49]" />;
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b2545] dark:text-white">
            {isAr ? 'حسابي والاشتراكات' : 'Account & Subscriptions'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {displayName} · <span className="font-mono text-xs">{email}</span>
            {role !== 'student' && (
              <>
                {' '}
                · <span className="uppercase font-mono text-xs text-[#c2841a] dark:text-[#e2ac49]">{role.replace('_', ' ')}</span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Entitlements & Devices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-sm font-bold text-[#0b2545] dark:text-white">
            {t.entitlementsTitle}
          </h2>
          {entitlements.length === 0 ? (
            <p className="text-sm text-slate-500">
              {isAr
                ? 'لا توجد صلاحيات نشطة بعد. اختر باقة من الصفحة الرئيسية للبدء.'
                : 'No active subscriptions yet. Visit the Catalog to get started.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {entitlements.map((ent) => (
                <div key={ent.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {ent.featureKey === 'planner'
                        ? isAr
                          ? 'الخطة الدراسية ولم المتراكم'
                          : 'Academic & Catch-Up Planner'
                        : isAr
                          ? 'بنك الأسئلة والامتحانات'
                          : 'Question Bank & Exams'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {ent.status === 'active'
                        ? isAr
                          ? 'وصول فعّال'
                          : 'Active access'
                        : isAr
                          ? 'غير نشط'
                          : 'Inactive'}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold ${
                      ent.status === 'active'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {ent.status === 'active'
                      ? isAr
                        ? 'نشط'
                        : 'Active'
                      : isAr
                        ? 'متوقف'
                        : 'Inactive'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0b2545] dark:text-white">
              {t.registeredDevices}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {activeSession?.status === 'active'
                ? isAr
                  ? 'الجلسة متصلة'
                  : 'Connected'
                : isAr
                  ? 'غير متصل'
                  : 'Signed out'}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {devices.map((dev) => {
              const isPrimary =
                activeSession?.activeDeviceId === dev.id && dev.status === 'authorized';
              return (
                <div key={dev.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <DeviceIcon type={dev.deviceType} />
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {dev.deviceLabel}
                      </p>
                      <p className="text-xs text-slate-500 capitalize">{dev.deviceType}</p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      isPrimary
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {isPrimary
                      ? isAr
                        ? 'الحالي'
                        : 'Current'
                      : isAr
                        ? 'سابق'
                        : 'Previous'}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            {isAr
              ? 'ملحوظة: استخدم دايمًا نفس المتصفح (Chrome أو Safari) وبرّا متصفح واتساب أو تليجرام؛ لأن فتح الموقع من متصفح مختلف يُعتبر جهازًا جديدًا.'
              : 'Note: Always use the same browser (Chrome or Safari) outside WhatsApp/Telegram in-app browsers, as each browser is treated as a separate device.'}
          </p>
        </section>
      </div>

      {/* Purchase History */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-sm font-bold text-[#0b2545] dark:text-white">
          {t.subscriptionHistory}
        </h2>
        {subscriptions.length === 0 ? (
          <p className="text-sm text-slate-500">
            {isAr ? 'لا توجد طلبات اشتراك مسجلة.' : 'No subscription orders recorded yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-2.5 pe-4 text-start font-medium">
                    {isAr ? 'المرجع' : 'Reference'}
                  </th>
                  <th className="py-2.5 px-4 text-start font-medium">
                    {isAr ? 'الباقة' : 'Product'}
                  </th>
                  <th className="py-2.5 px-4 text-end font-medium">
                    {isAr ? 'المبلغ' : 'Amount'}
                  </th>
                  <th className="py-2.5 ps-4 text-end font-medium">
                    {isAr ? 'الحالة' : 'Status'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {subscriptions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-3 pe-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {sub.transactionRef}
                    </td>
                    <td className="py-3 px-4 text-slate-900 dark:text-slate-100 font-medium">
                      {getSubscriptionLabel(sub)}
                    </td>
                    <td className="py-3 px-4 text-end font-mono tabular-nums">
                      {formatEgp(sub.priceEgp, locale)}
                    </td>
                    <td className="py-3 ps-4 text-end text-xs font-bold uppercase">
                      <span
                        className={
                          sub.status === 'active'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : sub.status === 'pending'
                              ? 'text-[#c2841a] dark:text-[#e2ac49]'
                              : 'text-rose-700 dark:text-rose-400'
                        }
                      >
                        {sub.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Sign-In Activity (Calm Student-Friendly Summary) */}
      {loginEvents.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-sm font-bold text-[#0b2545] dark:text-white">
            {isAr ? 'آخر عمليات الدخول' : 'Recent Sign-Ins'}
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {loginEvents.slice(0, 6).map((ev) => (
              <div
                key={ev.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {ev.outcome === 'success' || ev.outcome === 'device_switched'
                    ? isAr
                      ? 'تسجيل دخول ناجح'
                      : 'Successful sign-in'
                    : isAr
                      ? 'طلب تأكيد دخول'
                      : 'Sign-in verification requested'}
                </span>
                <span className="text-slate-500 font-mono">
                  {ev.outcome === 'success' || ev.outcome === 'device_switched'
                    ? isAr
                      ? 'مكتمل'
                      : 'OK'
                    : isAr
                      ? 'تحقق'
                      : 'Verified'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
