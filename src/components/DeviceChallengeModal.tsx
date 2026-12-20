import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, Smartphone, RefreshCw, LogOut, CheckCircle2 } from 'lucide-react';
import type { Locale } from '../types/domain.ts';
import type { DeviceTransferInfo, DeviceTransferStatus } from '../services/platformService.ts';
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
  onVerifyAndRequest: () => Promise<DeviceTransferInfo>;
  onWatchTransfer: (requestId: string, onChange: (status: DeviceTransferStatus) => void) => () => void;
  onCompleteSwitch: (requestId: string) => Promise<void>;
  onSignOut: () => void;
}

export const DeviceChallengeModal: React.FC<DeviceChallengeModalProps> = ({
  locale,
  status,
  activeDeviceLabel,
  remainingCooldownDays,
  onVerifyAndRequest,
  onWatchTransfer,
  onCompleteSwitch,
  onSignOut,
}) => {
  const t = getCopy(locale);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [transfer, setTransfer] = useState<DeviceTransferInfo | null>(null);
  const [step, setStep] = useState<'idle' | 'waiting' | 'denied' | 'expired'>('idle');
  const completingRef = useRef(false);

  const startVerification = async () => {
    setError('');
    setTransfer(null);
    setStep('idle');
    setSubmitting(true);
    try {
      const info = await onVerifyAndRequest();
      setTransfer(info);
      setStep('waiting');
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'NO_ACTIVE_OTHER_DEVICE') {
        setError(t.switchNoOtherDevice);
      } else if (code.includes('Replacement limit reached') || code.includes('Support Staff approval')) {
        setError(t.switchCooldownBlocked);
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/user-cancelled'
      ) {
        setError(t.switchCancelled);
      } else {
        setError(t.switchVerifyBlocked);
      }
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (step !== 'waiting' || !transfer) return;
    completingRef.current = false;
    const unsub = onWatchTransfer(transfer.id, (nextStatus) => {
      if (nextStatus === 'approved') {
        if (completingRef.current) return;
        completingRef.current = true;
        setSubmitting(true);
        void onCompleteSwitch(transfer.id)
          .catch((err) => {
            const code = err instanceof Error ? err.message : '';
            setError(code.includes('Replacement limit reached') ? t.switchCooldownBlocked : t.switchExpired);
            setStep('expired');
          })
          .finally(() => setSubmitting(false));
      } else if (nextStatus === 'denied') {
        setStep('denied');
      } else if (nextStatus === 'expired' || nextStatus === 'cancelled') {
        setStep('expired');
      }
    });
    const timer = window.setTimeout(
      () => setStep((prev) => (prev === 'waiting' ? 'expired' : prev)),
      Math.max(0, transfer.expiresAtMs - Date.now()) + 1000,
    );
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, [step, transfer, onWatchTransfer, onCompleteSwitch, t]);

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
                  : step === 'waiting'
                    ? t.switchWaitingTitle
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
        ) : step === 'waiting' && transfer ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4">
              <RefreshCw className={`h-5 w-5 shrink-0 text-[#c2841a] dark:text-[#e2ac49] mt-0.5 ${submitting ? 'animate-spin' : ''}`} />
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {submitting ? (locale === 'ar' ? 'جاري نقل الجلسة...' : 'Moving the session...') : t.switchWaitingDesc}
              </p>
            </div>
            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onSignOut}
                disabled={submitting}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                {t.signOut}
              </button>
            </div>
          </div>
        ) : step === 'denied' || step === 'expired' ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {step === 'denied' ? t.switchDenied : t.switchExpired}
            </p>
            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void startVerification()}
                disabled={submitting}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`h-4 w-4 ${submitting ? 'animate-spin' : ''}`} />
                {t.switchRetry}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {t.signOut}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void startVerification();
            }}
            className="mt-5 space-y-4"
          >
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.switchDesc}
            </p>

            <div className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-600 dark:text-slate-400">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
              <span>
                {locale === 'ar'
                  ? 'الخطوة 1: تأكيد الهوية عبر Google. الخطوة 2: الموافقة من الجهاز القديم.'
                  : 'Step 1: verify identity with Google. Step 2: approve from the old device.'}
              </span>
            </div>

            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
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
