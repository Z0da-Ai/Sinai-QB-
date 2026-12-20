import type { FeatureKey, ProductCode, RiskLevel } from '../types/domain.ts';

export interface RiskInput {
  isKnownDevice: boolean;
  hasActiveOtherDevice: boolean;
  switchesInWindow: number;
  failedAttemptsRecent: number;
  ipChanged: boolean;
  rapidApiBurst: boolean;
}

export interface RiskEvaluation {
  riskScore: number;
  riskLevel: RiskLevel;
  reasons: string[];
}

/**
 * Risk-based login evaluation.
 * IMPORTANT: IP changes alone NEVER cause blocking or high-risk penalties
 * because university students routinely switch between campus Wi-Fi, 4G/5G, and VPNs.
 */
export function evaluateLoginRisk(input: RiskInput): RiskEvaluation {
  let score = 0;
  const reasons: string[] = [];

  if (!input.isKnownDevice && input.hasActiveOtherDevice) {
    score += 35;
    reasons.push('Unrecognized device while another primary device is active');
  } else if (!input.isKnownDevice) {
    score += 15;
    reasons.push('New device registration');
  }

  if (input.switchesInWindow >= 3) {
    score += 30;
    reasons.push(`Repeated device switching (${input.switchesInWindow} in active window)`);
  } else if (input.switchesInWindow >= 1 && !input.isKnownDevice) {
    score += 10;
    reasons.push('Prior device switch recorded in current window');
  }

  if (input.failedAttemptsRecent >= 4) {
    score += 20;
    reasons.push('Multiple recent failed verification attempts');
  } else if (input.failedAttemptsRecent >= 2) {
    score += 10;
    reasons.push('Repeated verification attempts');
  }

  if (input.rapidApiBurst) {
    score += 30;
    reasons.push('Abnormal content retrieval velocity detected');
  }

  // IP changes alone do not trigger penalties; only correlate slightly when paired with unknown device switching.
  if (input.ipChanged && !input.isKnownDevice && input.switchesInWindow >= 2) {
    score += 5;
    reasons.push('Correlated network shift during repeated device switching');
  }

  const clamped = Math.min(100, Math.max(0, score));
  let riskLevel: RiskLevel = 'low';
  if (clamped >= 85) riskLevel = 'critical';
  else if (clamped >= 60) riskLevel = 'high';
  else if (clamped >= 30) riskLevel = 'medium';

  if (reasons.length === 0) {
    reasons.push('Recognized trusted device with nominal activity');
  }

  return { riskScore: clamped, riskLevel, reasons };
}

/**
 * Strictly separates entitlements across independently purchasable products.
 */
export function computeEntitlementGrants(productCode: ProductCode): FeatureKey[] {
  switch (productCode) {
    case 'academic_planner':
      return ['planner'];
    case 'question_bank':
      return ['question_bank'];
    case 'academic_bundle':
      return ['planner', 'question_bank'];
  }
}

export function buildEntitlementId(userId: string, featureKey: FeatureKey): string {
  return `${userId}_${featureKey}`;
}

export interface CooldownCheck {
  allowed: boolean;
  remainingDays: number;
  reason: string;
}

export function canSwitchDevice(
  switchesInWindow: number,
  maxSwitchesPerWindow: number,
  lastSwitchAtMs: number | null,
  cooldownWindowDays: number,
  nowMs: number = Date.now(),
): CooldownCheck {
  if (maxSwitchesPerWindow <= 0) {
    return {
      allowed: false,
      remainingDays: 0,
      reason: 'Device transfer requires Support Staff approval. Please contact support to move your account.',
    };
  }
  if (switchesInWindow < maxSwitchesPerWindow) {
    return {
      allowed: true,
      remainingDays: 0,
      reason: 'Within configured self-service device replacement allowance.',
    };
  }
  if (!lastSwitchAtMs) {
    return { allowed: true, remainingDays: 0, reason: 'No prior device switch recorded.' };
  }
  const windowMs = cooldownWindowDays * 86_400_000;
  const elapsed = nowMs - lastSwitchAtMs;
  if (elapsed >= windowMs) {
    return {
      allowed: true,
      remainingDays: 0,
      reason: 'Replacement cooldown window has reset.',
    };
  }
  const remainingDays = Math.ceil((windowMs - elapsed) / 86_400_000);
  return {
    allowed: false,
    remainingDays,
    reason: `Replacement limit reached (${maxSwitchesPerWindow} per ${cooldownWindowDays} days). Please contact Support Staff for an identity-verified reset.`,
  };
}

export function maskAccountRef(uid: string, email: string): string {
  const shortUid = uid.slice(-4).toUpperCase();
  const [local, domain] = email.split('@');
  const maskedLocal = local ? `${local.slice(0, 2)}***` : 'st***';
  const maskedDomain = domain ? `${domain.slice(0, 2)}…` : '';
  return `${maskedLocal}@${maskedDomain} · #${shortUid}`;
}

export interface DeviceMetadata {
  deviceType: 'desktop' | 'mobile' | 'tablet';
  osFamily: string;
  browserFamily: string;
  deviceLabel: string;
}

/**
 * Lightweight, privacy-respecting device metadata (no canvas/audio fingerprinting).
 */
export function detectDeviceMetadata(): DeviceMetadata {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  let osFamily = 'Unknown OS';
  if (/Windows/i.test(ua)) osFamily = 'Windows';
  else if (/Android/i.test(ua)) osFamily = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) osFamily = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) osFamily = 'macOS';
  else if (/Linux/i.test(ua)) osFamily = 'Linux';

  let browserFamily = 'Browser';
  if (/Edg\//i.test(ua)) browserFamily = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browserFamily = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browserFamily = 'Safari';
  else if (/Firefox\//i.test(ua)) browserFamily = 'Firefox';

  let deviceType: 'desktop' | 'mobile' | 'tablet' = 'desktop';
  if (/iPad|Tablet/i.test(ua)) deviceType = 'tablet';
  else if (/Mobi|Android|iPhone/i.test(ua)) deviceType = 'mobile';

  return {
    deviceType,
    osFamily,
    browserFamily,
    deviceLabel: `${browserFamily} on ${osFamily}`,
  };
}

/**
 * Computes a SHA-256 hex digest using Web Crypto in browsers.
 */
export async function hashDeviceToken(rawToken: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(rawToken);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 2166136261;
  for (let i = 0; i < rawToken.length; i += 1) {
    hash ^= rawToken.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function generateOpaqueId(prefix: string): string {
  const randomBytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i += 1) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}`;
}

export function getOrCreateLocalDeviceToken(): string {
  const storageKey = 'sinaimed_device_id_v1';
  if (typeof window === 'undefined') return generateOpaqueId('dev');
  const existing = window.localStorage.getItem(storageKey);
  if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
    return existing;
  }
  const created = generateOpaqueId('dev');
  window.localStorage.setItem(storageKey, created);
  return created;
}

/**
 * Reads an expiry value from a Firestore Timestamp, Date, epoch ms, or {seconds}.
 * Returns null when no expiry value is present.
 */
export function readExpiryMillis(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'object') {
    const candidate = value as { toMillis?: unknown; seconds?: unknown };
    if (typeof candidate.toMillis === 'function') {
      return (candidate.toMillis as () => number)();
    }
    if (typeof candidate.seconds === 'number') {
      return candidate.seconds * 1000;
    }
  }
  return null;
}

/**
 * True when an access window has no known expiry or still has time left.
 * Expired subscriptions and entitlements must never unlock content in the UI.
 */
export function isAccessWindowOpen(expiresAt: unknown, nowMs: number = Date.now()): boolean {
  const expiryMs = readExpiryMillis(expiresAt);
  return expiryMs === null || expiryMs > nowMs;
}

export function formatEgp(amount: number, locale: 'en' | 'ar'): string {
  return locale === 'ar'
    ? `${amount.toLocaleString('en-US')} ج.م`
    : `${amount.toLocaleString('en-US')} EGP`;
}
