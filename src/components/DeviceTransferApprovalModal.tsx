import React from 'react';
import { ShieldCheck, Smartphone } from 'lucide-react';
import type { Locale } from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';

interface DeviceTransferApprovalModalProps {
  locale: Locale;
  requesterLabel: string;
  busy: boolean;
  error: string;
  onApprove: () => void;
  onDeny: () => void;
}

export const DeviceTransferApprovalModal: React.FC<DeviceTransferApprovalModalProps> = ({
  locale,
  requesterLabel,
  busy,
  error,
  onApprove,
  onDeny,
}) => {
  const t = getCopy(locale);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-center gap-3 text-[#c2841a] dark:text-[#e2ac49]">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-bold text-[#0b2545] dark:text-slate-100">
            {t.transferRequestTitle}
          </h2>
        </div>

        <div className="mt-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 text-sm text-slate-700 dark:text-slate-300 flex items-start gap-3">
          <Smartphone className="h-5 w-5 shrink-0 text-slate-500 mt-0.5" />
          <p className="leading-relaxed">
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{requesterLabel}</span>{' '}
            {t.transferRequestBody}
          </p>
        </div>

        {error && <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onApprove}
            disabled={busy}
            className="inline-flex flex-1 items-center justify-center rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] disabled:opacity-50 transition-colors"
          >
            {t.transferApprove}
          </button>
          <button
            type="button"
            onClick={onDeny}
            disabled={busy}
            className="inline-flex flex-1 items-center justify-center rounded-xl border border-rose-300 dark:border-rose-900/70 px-4 py-2.5 text-sm font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 transition-colors"
          >
            {t.transferDeny}
          </button>
        </div>
      </div>
    </div>
  );
};
