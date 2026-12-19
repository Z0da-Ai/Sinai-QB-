import React, { useState } from 'react';
import { ShieldAlert, Smartphone, RefreshCw, LogOut } from 'lucide-react';
import type { Locale } from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';
import {
  SUPPORT_HANDLE,
  SUPPORT_PHONE_DISPLAY,
  TELEGRAM_URL,
  WHATSAPP_URL,
} from '../lib/contactConfig.ts';

interface DeviceChallengeModalProps {
  locale: Locale;
  status: 'challenge_required' | 'cooldown_blocked' | 'session_replaced';
  activeDeviceLabel?: string;
  remainingCooldownDays?: number;
  verificationPreviewCode?: string;
  onConfirmSwitch: () => Promise<void>;
  onSignOut: () => void;
}

export const DeviceChallengeModal: React.FC<DeviceChallengeModalProps> = ({
  locale,
  status,
  activeDeviceLabel,
  remainingCooldownDays,
  verificationPreviewCode,
  onConfirmSwitch,
  onSignOut,
}) => {
  const t = getCopy(locale);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (verificationPreviewCode && code.trim() !== verificationPreviewCode) {
      setError(
        locale === 'ar'
          ? 'رمز التحقق غير صحيح. يرجى التحقق والمحاولة مرة أخرى.'
          : 'Verification code does not match. Please double-check and try again.',
      );
      return;
    }
    setSubmitting(true);
    try {
      await onConfirmSwitch();
    } catch {
      setError(
        locale === 'ar'
          ? 'تعذر نقل الجلسة حاليًا. حاول مجددًا.'
          : 'Unable to authorize this device right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isSupportOnlyLock = status === 'cooldown_blocked' && (!remainingCooldownDays || remainingCooldownDays <= 0);
  const isReplaced = status === 'session_replaced';

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
        <div className="flex items-center gap-3 text-[#c2841a] dark:text-[#e2ac49]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-bold text-[#0b2545] dark:text-slate-100">
            {isReplaced
              ? locale === 'ar'
                ? 'تم إنهاء الجلسة على هذا الجهاز'
                : 'Session Ended on This Device'
              : isSupportOnlyLock
                ? locale === 'ar'
                  ? 'نقل الجهاز بموافقة الدعم فقط'
                  : 'Support Approval Required to Switch Devices'
                : status === 'cooldown_blocked'
                  ? locale === 'ar'
                    ? 'تم الوصول لحد تغيير الجهاز'
                    : 'Device Replacement Cooldown Active'
                  : t.switchTitle}
          </h2>
        </div>

        {!isReplaced && (
          <div className="mt-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 text-sm text-slate-700 dark:text-slate-300 flex items-start gap-3">
            <Smartphone className="h-5 w-5 shrink-0 text-slate-500 mt-0.5" />
            <div>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                {locale === 'ar' ? 'الجهاز النشط حاليًا' : 'Currently Authorized Device'}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 font-mono">
                {activeDeviceLabel || 'Primary device'}
              </p>
            </div>
          </div>
        )}

        {isReplaced ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {locale === 'ar'
                ? 'تم تسجيل الدخول إلى هذا الحساب من جهاز آخر أو تم إنهاء الجلسة بواسطة الإدارة. لحماية حسابك واشتراكك لا يمكن فتح نفس الحساب على أكثر من جهاز في نفس الوقت.'
                : 'This account was just opened on another device or revoked by an administrator. Only one active device is permitted at a time.'}
            </p>
            <button
              type="button"
              onClick={onSignOut}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] transition-colors"
            >
              <LogOut className="h-4 w-4" />
              {t.signOut}
            </button>
          </div>
        ) : status === 'cooldown_blocked' ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {isSupportOnlyLock
                ? locale === 'ar'
                  ? 'هذا الحساب مربوط بجهاز أساسي واحد فقط. لو غيرت تليفونك أو جهازك فعليًا، تواصل مع الدعم الفني لإعادة تعيين الجهاز بعد التحقق.'
                  : 'This account is locked to one primary device. To move your subscription to a new device, please contact Support Staff for verification.'
                : t.switchCooldownBlocked}
            </p>
            {!isSupportOnlyLock && typeof remainingCooldownDays === 'number' && remainingCooldownDays > 0 && (
              <p className="text-sm font-medium text-[#c2841a] dark:text-[#e2ac49] font-mono tabular-nums">
                {locale === 'ar'
                  ? `المدة المتبقية: ${remainingCooldownDays} يوم`
                  : `Cooldown resets in ${remainingCooldownDays} day${remainingCooldownDays === 1 ? '' : 's'}`}
              </p>
            )}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {locale === 'ar' ? 'تواصل مع الدعم الفني' : 'Contact Support'}
                </span>
                <span dir="ltr" className="font-mono font-bold text-[#0b2545] dark:text-[#e2ac49]">
                  {SUPPORT_HANDLE} · {SUPPORT_PHONE_DISPLAY}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 transition-colors"
                >
                  {locale === 'ar' ? 'واتساب' : 'WhatsApp'}
                </a>
                <a
                  href={TELEGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-lg bg-[#0b2545] dark:bg-sky-700 px-3 py-2 text-xs font-bold text-white hover:bg-[#081c36] dark:hover:bg-sky-600 transition-colors"
                >
                  {locale === 'ar' ? 'تليجرام' : 'Telegram'}
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              {t.signOut}
            </button>
          </div>
        ) : (
          <form onSubmit={handleVerify} className="mt-5 space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.switchDesc}
            </p>

            {verificationPreviewCode && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between">
                <span>{locale === 'ar' ? 'رمز المعاينة المؤقت:' : 'Verification code (preview):'}</span>
                <span className="font-mono text-sm font-semibold tracking-widest text-slate-900 dark:text-slate-100">
                  {verificationPreviewCode}
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {t.switchCodeLabel}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-center font-mono text-lg tracking-widest text-slate-900 dark:text-slate-100 focus:border-[#0b2545] dark:focus:border-[#c88a1e] focus:outline-none focus:ring-2 focus:ring-[#c88a1e]/25"
              />
            </div>

            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting || code.length < 6}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`h-4 w-4 ${submitting ? 'animate-spin' : ''}`} />
                {t.switchConfirm}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
