import type { Locale, PaymentProvider } from '../types/domain.ts';

const SOUND_PREF_KEY = 'sinai_qb_notify_sound';

export function getPaymentSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = window.localStorage.getItem(SOUND_PREF_KEY);
    return val !== '0';
  } catch {
    return true;
  }
}

export function setPaymentSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota / privacy mode failures.
  }
}

/**
 * Plays a gentle two-tone chime via Web Audio API without requiring external audio assets.
 */
export function playPaymentChime(force = false): void {
  if (typeof window === 'undefined') return;
  if (!force && !getPaymentSoundEnabled()) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 587.33, start: 0, dur: 0.16, peak: 0.11 }, // D5
      { freq: 880.0, start: 0.13, dur: 0.28, peak: 0.13 }, // A5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 650);
  } catch {
    // Browser autoplay policy may block audio before first user gesture.
  }
}

export function getBrowserNotifyPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotifyPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showBrowserPaymentNotification(params: {
  title: string;
  body: string;
  tag: string;
  onClick?: () => void;
}): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification(params.title, {
      body: params.body,
      tag: params.tag,
      renotify: true,
    } as NotificationOptions);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus restriction in iframes.
      }
      params.onClick?.();
      n.close();
    };
  } catch {
    // Notifications may be blocked inside certain iframe sandboxes.
  }
}

export function formatProviderLabel(provider: PaymentProvider, locale: Locale): string {
  switch (provider) {
    case 'manual_vodafone_cash':
      return locale === 'ar' ? 'فودافون كاش' : 'Vodafone Cash';
    case 'manual_instapay':
      return locale === 'ar' ? 'إنستاباي' : 'InstaPay';
    case 'bank_transfer':
      return locale === 'ar' ? 'تحويل بنكي' : 'Bank Transfer';
    case 'paymob_gateway':
      return locale === 'ar' ? 'بوابة الدفع' : 'Paymob';
    default:
      return String(provider);
  }
}

export function formatPaymentDateTime(
  ms: number | null,
  locale: Locale,
): { relative: string; full: string } {
  if (!ms) {
    return {
      relative: locale === 'ar' ? '—' : '—',
      full: '',
    };
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  let relative: string;
  if (diffSec < 60) {
    relative = locale === 'ar' ? 'الآن' : 'Just now';
  } else if (diffSec < 3600) {
    const mins = Math.floor(diffSec / 60);
    relative = locale === 'ar' ? `منذ ${mins} د` : `${mins}m ago`;
  } else if (diffSec < 86400) {
    const hrs = Math.floor(diffSec / 3600);
    relative = locale === 'ar' ? `منذ ${hrs} س` : `${hrs}h ago`;
  } else {
    const days = Math.floor(diffSec / 86400);
    relative = locale === 'ar' ? `منذ ${days} ي` : `${days}d ago`;
  }
  const full = new Date(ms).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return { relative, full };
}

/**
 * Extracts an Egyptian mobile number (010/011/012/015...) from a transfer note if provided.
 */
export function extractEgyptPhone(note?: string): string | null {
  if (!note) return null;
  const cleaned = note.replace(/[\s\-()]/g, '');
  const match = cleaned.match(/(?:\+?20|0020)?(1[0125]\d{8})/);
  if (!match) return null;
  return `20${match[1]}`;
}
