import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
  orderBy,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import {
  buildEntitlementId,
  canSwitchDevice,
  computeEntitlementGrants,
  detectDeviceMetadata,
  evaluateLoginRisk,
  generateOpaqueId,
  getOrCreateLocalDeviceToken,
  hashDeviceToken,
  isAccessWindowOpen,
} from '../lib/securityLogic.ts';
import {
  EXTRA_PLAN_DAYS,
  EXTRA_PLAN_TASKS,
  EXTRA_STUDY_PLANS,
  FAKE_LEGACY_COHORT_IDS,
  FAKE_LEGACY_EXAM_IDS,
  FAKE_LEGACY_FACULTY_IDS,
  FAKE_LEGACY_MODULE_IDS,
  FAKE_LEGACY_PLAN_IDS,
  FAKE_LEGACY_QUESTION_IDS,
  LEGACY_DEACTIVATED_PRODUCTS,
  SEED_COHORTS,
  SEED_FACULTIES,
  SEED_MODULES,
  SEED_PLAN_DAYS,
  SEED_PLAN_TASKS,
  SEED_PRODUCTS,
} from '../data/seedData.ts';
import {
  ARISH_MED_Y2_S1_DAYS,
  ARISH_MED_Y2_S1_MODULES,
  ARISH_MED_Y2_S1_PLAN_META,
  ARISH_MED_Y2_S1_TASKS,
} from '../data/arishMedY2S1Plan.ts';
import {
  GRADE9_ALL_BUNDLES,
  GRADE9_AR_BUNDLE,
  GRADE9_LANG_BUNDLE,
  getGrade9PlanBundle,
} from '../data/grade9Plans.ts';
import type {
  AcademicPlan,
  ActiveSession,
  AuditLog,
  Cohort,
  DeviceTransferRequest,
  EntitlementDoc,
  ExamConfig,
  Faculty,
  FeatureKey,
  LoginEvent,
  ModuleItem,
  PaymentDoc,
  PaymentProvider,
  PlanDay,
  PlanTask,
  PlanVersion,
  Product,
  QuestionExplanation,
  QuestionItem,
  RegisteredDevice,
  SecurityEvent,
  SecurityPolicy,
  StudentAttempt,
  StudentPlanProgress,
  SubscriptionDoc,
  UserProfile,
  UserRoleCode,
  UserRoleDoc,
} from '../types/domain.ts';

function toMillis(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && 'seconds' in value && typeof value.seconds === 'number') {
    return value.seconds * 1000;
  }
  return null;
}

export const getTimestampMs = toMillis;

type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;

async function commitBatchOps(ops: BatchOp[], chunkSize = 350): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + chunkSize)) {
      op(batch);
    }
    await batch.commit();
  }
}

export async function ensureUserProfileAndRole(
  fbUser: FirebaseUser,
  preferredLocale: 'en' | 'ar',
): Promise<{ profile: UserProfile; role: UserRoleCode }> {
  const uid = fbUser.uid;
  const email = (fbUser.email ?? 'student@arish.edu.eg').slice(0, 160);
  const displayName = (fbUser.displayName || email.split('@')[0] || 'Medical Student').slice(0, 120);

  let profile: UserProfile;
  const userPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      profile = snap.data() as UserProfile;
    } else {
      const fresh: UserProfile = {
        uid,
        email,
        displayName,
        facultyId: 'arish_medicine',
        cohortId: 'med_y2_s1',
        academicYear: 2,
        preferredLocale,
        accountStatus: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', uid), fresh);
      profile = { ...fresh, createdAt: new Date(), updatedAt: new Date() };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // Never self-assign privileged roles on the client; bootstrap check matches firestore.rules.
  let role: UserRoleCode = 'student';
  if (fbUser.emailVerified && email === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
    role = 'super_admin';
  } else {
    try {
      const roleSnap = await getDoc(doc(db, 'userRoles', uid));
      if (roleSnap.exists()) {
        role = (roleSnap.data() as UserRoleDoc).role;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `userRoles/${uid}`);
    }
  }

  return { profile, role };
}

export async function updateUserLocale(uid: string, locale: 'en' | 'ar'): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredLocale: locale,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function getSecurityPolicy(): Promise<SecurityPolicy> {
  try {
    const snap = await getDoc(doc(db, 'securityPolicy', 'default'));
    if (snap.exists()) {
      return snap.data() as SecurityPolicy;
    }
  } catch {
    // Fallback to safe defaults if policy doc hasn't been initialized yet
  }
  return {
    maxActiveDevices: 1,
    maxSwitchesPerWindow: 1,
    cooldownWindowDays: 30,
    idleTimeoutMinutes: 60,
    absoluteLifetimeDays: 14,
    updatedBy: 'default',
  };
}

export interface DeviceSessionCheckResult {
  status: 'authorized' | 'challenge_required' | 'cooldown_blocked' | 'session_replaced';
  deviceId: string;
  sessionShortId: string;
  activeDeviceLabel?: string;
  remainingCooldownDays?: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export interface DeviceTransferInfo {
  id: string;
  requesterDeviceId: string;
  requesterLabel: string;
  activeDeviceId: string;
  activeDeviceLabel: string;
  expiresAtMs: number;
}

export type DeviceTransferStatus = DeviceTransferRequest['status'] | 'expired';

const TRANSFER_TTL_MS = 10 * 60 * 1000;
const TRANSFER_APPROVAL_TTL_MS = 10 * 60 * 1000;

async function getLocalDeviceIdentity(uid: string): Promise<{
  deviceTokenHash: string;
  deviceId: string;
  meta: ReturnType<typeof detectDeviceMetadata>;
}> {
  const rawToken = getOrCreateLocalDeviceToken();
  const deviceTokenHash = await hashDeviceToken(rawToken);
  return {
    deviceTokenHash,
    deviceId: `${uid.slice(0, 12)}_${deviceTokenHash.slice(0, 16)}`,
    meta: detectDeviceMetadata(),
  };
}

/**
 * Real-time listener on activeSessions/{uid}. Immediately fires if the session
 * is revoked by an administrator or taken over by another device.
 */
export function subscribeToActiveSession(
  uid: string,
  currentDeviceId: string,
  onInvalidated: () => void,
): () => void {
  return onSnapshot(
    doc(db, 'activeSessions', uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as ActiveSession;
      if (data.status === 'revoked' || data.activeDeviceId !== currentDeviceId) {
        onInvalidated();
      }
    },
    () => {
      // Transient disconnect — rules still enforce entitlement checks.
    },
  );
}

export async function verifyAndRegisterDeviceSession(
  fbUser: FirebaseUser,
  isOwnerRole = false,
): Promise<DeviceSessionCheckResult> {
  const uid = fbUser.uid;
  const email = fbUser.email ?? '';
  const isOwnerAccount =
    isOwnerRole ||
    (fbUser.emailVerified && email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase());
  const rawToken = getOrCreateLocalDeviceToken();
  const deviceTokenHash = await hashDeviceToken(rawToken);
  const meta = detectDeviceMetadata();
  const currentDeviceId = `${uid.slice(0, 12)}_${deviceTokenHash.slice(0, 16)}`;
  const policy = await getSecurityPolicy();

  let activeSession: ActiveSession | null = null;
  try {
    const sessSnap = await getDoc(doc(db, 'activeSessions', uid));
    if (sessSnap.exists()) {
      activeSession = sessSnap.data() as ActiveSession;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `activeSessions/${uid}`);
  }

  // Case 1: First-ever device or revoked session -> authorize seamlessly
  if (!activeSession || activeSession.status === 'revoked') {
    const sessionShortId = generateOpaqueId('s').slice(0, 10);
    const batch = writeBatch(db);
    const deviceRef = doc(db, 'registeredDevices', currentDeviceId);
    let existingDeviceExists = false;
    try {
      const existingDeviceSnap = await getDoc(deviceRef);
      existingDeviceExists = existingDeviceSnap.exists();
    } catch {
      existingDeviceExists = false;
    }
    if (existingDeviceExists) {
      batch.update(deviceRef, {
        status: 'authorized',
        lastActivityAt: serverTimestamp(),
      });
    } else {
      batch.set(deviceRef, {
        userId: uid,
        deviceTokenHash,
        deviceLabel: meta.deviceLabel,
        deviceType: meta.deviceType,
        osFamily: meta.osFamily,
        browserFamily: meta.browserFamily,
        status: 'authorized',
        firstAuthorizedAt: serverTimestamp(),
        lastActivityAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'activeSessions', uid), {
      userId: uid,
      activeDeviceId: currentDeviceId,
      sessionShortId,
      switchCountWindow: activeSession?.switchCountWindow ?? 0,
      lastActivityAt: serverTimestamp(),
      status: 'active',
    });
    const loginId = generateOpaqueId('lgn');
    batch.set(doc(db, 'loginEvents', loginId), {
      userId: uid,
      userEmail: email,
      deviceId: currentDeviceId,
      outcome: 'success',
      riskScore: 10,
      riskLevel: 'low',
      reason: 'Primary device registered or re-authorized after reset',
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `activeSessions/${uid}`);
    }
    return {
      status: 'authorized',
      deviceId: currentDeviceId,
      sessionShortId,
      riskLevel: 'low',
    };
  }

  // Case 2: Matches the single active device (same browser, multiple tabs allowed!)
  if (activeSession.activeDeviceId === currentDeviceId) {
    try {
      const deviceRef = doc(db, 'registeredDevices', currentDeviceId);
      const deviceSnap = await getDoc(deviceRef);
      const batch = writeBatch(db);
      batch.update(doc(db, 'activeSessions', uid), {
        lastActivityAt: serverTimestamp(),
      });
      if (deviceSnap.exists()) {
        batch.update(deviceRef, { lastActivityAt: serverTimestamp() });
      } else {
        // Self-heal a missing device record so a stale session never locks the owner out.
        batch.set(deviceRef, {
          userId: uid,
          deviceTokenHash,
          deviceLabel: meta.deviceLabel,
          deviceType: meta.deviceType,
          osFamily: meta.osFamily,
          browserFamily: meta.browserFamily,
          status: 'authorized',
          firstAuthorizedAt: serverTimestamp(),
          lastActivityAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `activeSessions/${uid}`);
    }
    return {
      status: 'authorized',
      deviceId: currentDeviceId,
      sessionShortId: activeSession.sessionShortId,
      riskLevel: 'low',
    };
  }

  // Case 3: Owner account is the ONLY account allowed to use multiple devices simultaneously.
  // Register this device and log success WITHOUT overwriting activeSessions/{uid} so other owner devices stay active.
  if (isOwnerAccount) {
    const deviceRef = doc(db, 'registeredDevices', currentDeviceId);
    let existingDeviceExists = false;
    try {
      const existingDeviceSnap = await getDoc(deviceRef);
      existingDeviceExists = existingDeviceSnap.exists();
    } catch {
      existingDeviceExists = false;
    }
    const batch = writeBatch(db);
    if (existingDeviceExists) {
      batch.update(deviceRef, {
        status: 'authorized',
        lastActivityAt: serverTimestamp(),
      });
    } else {
      batch.set(deviceRef, {
        userId: uid,
        deviceTokenHash,
        deviceLabel: meta.deviceLabel,
        deviceType: meta.deviceType,
        osFamily: meta.osFamily,
        browserFamily: meta.browserFamily,
        status: 'authorized',
        firstAuthorizedAt: serverTimestamp(),
        lastActivityAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'loginEvents', generateOpaqueId('lgn')), {
      userId: uid,
      userEmail: email,
      deviceId: currentDeviceId,
      outcome: 'success',
      riskScore: 5,
      riskLevel: 'low',
      reason: 'Owner multi-device access authorized',
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `registeredDevices/${currentDeviceId}`);
    }
    return {
      status: 'authorized',
      deviceId: currentDeviceId,
      sessionShortId: activeSession.sessionShortId,
      riskLevel: 'low',
    };
  }

  // Case 4: Different device while another primary device is active! (All non-owner accounts)
  let activeDeviceLabel = 'Another registered device';
  try {
    const oldDevSnap = await getDoc(doc(db, 'registeredDevices', activeSession.activeDeviceId));
    if (oldDevSnap.exists()) {
      activeDeviceLabel = (oldDevSnap.data() as RegisteredDevice).deviceLabel;
    }
  } catch {
    // Non-fatal label lookup
  }

  const cooldown = canSwitchDevice(
    activeSession.switchCountWindow,
    policy.maxSwitchesPerWindow,
    toMillis(activeSession.lastSwitchAt),
    policy.cooldownWindowDays,
  );
  const risk = evaluateLoginRisk({
    isKnownDevice: false,
    hasActiveOtherDevice: true,
    switchesInWindow: activeSession.switchCountWindow,
    failedAttemptsRecent: 0,
    ipChanged: false,
    rapidApiBurst: false,
  });

  // Record login challenge + security alert
  const batch = writeBatch(db);
  batch.set(doc(db, 'loginEvents', generateOpaqueId('lgn')), {
    userId: uid,
    userEmail: email,
    deviceId: currentDeviceId,
    outcome: cooldown.allowed ? 'device_challenge' : 'blocked',
    riskScore: risk.riskScore,
    riskLevel: cooldown.allowed ? risk.riskLevel : 'high',
    reason: cooldown.allowed
      ? 'Second device detected while primary device active'
      : cooldown.reason.slice(0, 195),
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'securityEvents', generateOpaqueId('sec')), {
    userId: uid,
    userEmail: email,
    eventType: cooldown.allowed ? 'concurrent_device_attempt' : 'rapid_device_switch',
    severity: cooldown.allowed ? risk.riskLevel : 'high',
    summary: cooldown.allowed
      ? `Device challenge triggered for ${meta.deviceLabel} (active: ${activeDeviceLabel})`
      : `Cooldown blocked switch to ${meta.deviceLabel} (${cooldown.remainingDays}d left)`,
    resolved: false,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'securityEvents');
  }

  if (!cooldown.allowed) {
    return {
      status: 'cooldown_blocked',
      deviceId: currentDeviceId,
      sessionShortId: activeSession.sessionShortId,
      activeDeviceLabel,
      remainingCooldownDays: cooldown.remainingDays,
      riskLevel: 'high',
    };
  }

  return {
    status: 'challenge_required',
    deviceId: currentDeviceId,
    sessionShortId: activeSession.sessionShortId,
    activeDeviceLabel,
    riskLevel: risk.riskLevel,
  };
}

/**
 * Creates a pending transfer request from this (new) device. The request must be
 * approved on the currently active device, and the caller must have completed a
 * fresh Google re-authentication (Firestore rules check auth_time).
 */
export async function requestDeviceTransfer(fbUser: FirebaseUser): Promise<DeviceTransferInfo> {
  const uid = fbUser.uid;
  const email = fbUser.email ?? '';
  const { deviceId, meta } = await getLocalDeviceIdentity(uid);

  let activeSession: ActiveSession | null = null;
  try {
    const sessSnap = await getDoc(doc(db, 'activeSessions', uid));
    if (sessSnap.exists()) {
      activeSession = sessSnap.data() as ActiveSession;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `activeSessions/${uid}`);
  }

  if (
    !activeSession ||
    activeSession.status !== 'active' ||
    !activeSession.activeDeviceId ||
    activeSession.activeDeviceId === deviceId
  ) {
    throw new Error('NO_ACTIVE_OTHER_DEVICE');
  }

  const policy = await getSecurityPolicy();
  const cooldown = canSwitchDevice(
    activeSession.switchCountWindow,
    policy.maxSwitchesPerWindow,
    toMillis(activeSession.lastSwitchAt),
    policy.cooldownWindowDays,
  );
  if (!cooldown.allowed) {
    throw new Error(cooldown.reason);
  }

  let activeDeviceLabel = 'Primary device';
  try {
    const oldDevSnap = await getDoc(doc(db, 'registeredDevices', activeSession.activeDeviceId));
    if (oldDevSnap.exists()) {
      activeDeviceLabel = (oldDevSnap.data() as RegisteredDevice).deviceLabel;
    }
  } catch {
    // Non-fatal label lookup.
  }

  // Cancel older pending requests from this same device so only one stays open.
  try {
    const pendingSnap = await getDocs(
      query(
        collection(db, 'deviceTransferRequests'),
        where('userId', '==', uid),
        where('status', '==', 'pending'),
        limit(10),
      ),
    );
    await Promise.all(
      pendingSnap.docs
        .filter((d) => (d.data() as DeviceTransferRequest).requesterDeviceId === deviceId)
        .map((d) => updateDoc(d.ref, { status: 'cancelled' })),
    );
  } catch {
    // Cleanup is best effort.
  }

  const requestId = generateOpaqueId('dtr');
  const expiresAtMs = Date.now() + TRANSFER_TTL_MS;
  try {
    await setDoc(doc(db, 'deviceTransferRequests', requestId), {
      userId: uid,
      userEmail: email,
      requesterDeviceId: deviceId,
      requesterLabel: meta.deviceLabel,
      activeDeviceId: activeSession.activeDeviceId,
      activeDeviceLabel,
      status: 'pending',
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(expiresAtMs),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `deviceTransferRequests/${requestId}`);
  }

  return {
    id: requestId,
    requesterDeviceId: deviceId,
    requesterLabel: meta.deviceLabel,
    activeDeviceId: activeSession.activeDeviceId,
    activeDeviceLabel,
    expiresAtMs,
  };
}

/**
 * Active device listener: reports the newest pending transfer request from
 * another device so the owner can approve or deny it on the old device.
 */
export function subscribePendingDeviceTransfers(
  uid: string,
  activeDeviceId: string,
  onChange: (request: DeviceTransferRequest | null) => void,
): () => void {
  const q = query(
    collection(db, 'deviceTransferRequests'),
    where('userId', '==', uid),
    where('status', '==', 'pending'),
    limit(10),
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const valid = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<DeviceTransferRequest, 'id'>) }))
        .filter((r) => {
          if (r.requesterDeviceId === activeDeviceId) return false;
          if (r.activeDeviceId !== activeDeviceId) return false;
          const expiresMs = toMillis(r.expiresAt);
          return expiresMs === null || expiresMs > now;
        })
        .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0));
      onChange(valid[0] ?? null);
    },
    () => {
      // Transient listener failure: rules still enforce the session.
    },
  );
}

/** Watches the transfer request status from the requesting (new) device. */
export function subscribeDeviceTransferStatus(
  requestId: string,
  onChange: (status: DeviceTransferStatus) => void,
): () => void {
  return onSnapshot(
    doc(db, 'deviceTransferRequests', requestId),
    (snap) => {
      if (!snap.exists()) {
        onChange('expired');
        return;
      }
      const data = snap.data() as DeviceTransferRequest;
      const expiresMs = toMillis(data.expiresAt);
      if ((data.status === 'pending' || data.status === 'approved') && expiresMs !== null && expiresMs <= Date.now()) {
        onChange('expired');
        return;
      }
      onChange(data.status);
    },
    () => {
      // Ignore transient listener errors; the request will expire on its own.
    },
  );
}

/** Approve or deny a pending transfer request from the currently active device. */
export async function respondToDeviceTransfer(
  fbUser: FirebaseUser,
  requestId: string,
  approve: boolean,
): Promise<void> {
  const uid = fbUser.uid;
  const { deviceId } = await getLocalDeviceIdentity(uid);
  const requestRef = doc(db, 'deviceTransferRequests', requestId);
  const requestSnap = await getDoc(requestRef);
  if (!requestSnap.exists()) {
    throw new Error('TRANSFER_REQUEST_NOT_FOUND');
  }
  const request = requestSnap.data() as DeviceTransferRequest;
  if (request.userId !== uid || request.status !== 'pending') {
    throw new Error('TRANSFER_REQUEST_NOT_PENDING');
  }
  const expiresMs = toMillis(request.expiresAt);
  if (expiresMs !== null && expiresMs <= Date.now()) {
    throw new Error('TRANSFER_REQUEST_EXPIRED');
  }
  if (request.activeDeviceId !== deviceId || request.requesterDeviceId === deviceId) {
    throw new Error('NOT_ACTIVE_DEVICE');
  }
  const sessSnap = await getDoc(doc(db, 'activeSessions', uid));
  const session = sessSnap.exists() ? (sessSnap.data() as ActiveSession) : null;
  if (!session || session.status !== 'active' || session.activeDeviceId !== deviceId) {
    throw new Error('NOT_ACTIVE_DEVICE');
  }
  try {
    await updateDoc(requestRef, {
      status: approve ? 'approved' : 'denied',
      approvedByDeviceId: deviceId,
      approvedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `deviceTransferRequests/${requestId}`);
  }
}

/**
 * Completes the session move only after the active device approved the request
 * and the caller re-authenticated freshly with Google. Approved by rules too.
 */
export async function completeDeviceSwitch(
  fbUser: FirebaseUser,
  transferRequestId: string,
): Promise<string> {
  const uid = fbUser.uid;
  const email = fbUser.email ?? '';
  const { deviceTokenHash, meta, deviceId: newDeviceId } = await getLocalDeviceIdentity(uid);
  const sessionShortId = generateOpaqueId('s').slice(0, 10);

  if (!transferRequestId) {
    throw new Error('TRANSFER_VERIFICATION_REQUIRED');
  }
  const reqSnap = await getDoc(doc(db, 'deviceTransferRequests', transferRequestId));
  if (!reqSnap.exists()) {
    throw new Error('TRANSFER_REQUEST_NOT_FOUND');
  }
  const transfer = reqSnap.data() as DeviceTransferRequest;
  if (
    transfer.userId !== uid ||
    transfer.status !== 'approved' ||
    transfer.requesterDeviceId !== newDeviceId
  ) {
    throw new Error('TRANSFER_NOT_APPROVED');
  }
  const approvedAtMs = toMillis(transfer.approvedAt);
  if (approvedAtMs === null || Date.now() - approvedAtMs > TRANSFER_APPROVAL_TTL_MS) {
    throw new Error('TRANSFER_APPROVAL_EXPIRED');
  }

  const sessSnap = await getDoc(doc(db, 'activeSessions', uid));
  const prev = sessSnap.exists() ? (sessSnap.data() as ActiveSession) : null;
  if (!prev || prev.status !== 'active' || prev.activeDeviceId !== transfer.activeDeviceId) {
    throw new Error('ACTIVE_SESSION_CHANGED');
  }
  if (prev.activeDeviceId === newDeviceId) {
    return prev.sessionShortId;
  }

  const policy = await getSecurityPolicy();
  const cooldown = canSwitchDevice(
    prev.switchCountWindow,
    policy.maxSwitchesPerWindow,
    toMillis(prev.lastSwitchAt),
    policy.cooldownWindowDays,
  );
  if (!cooldown.allowed) {
    throw new Error(cooldown.reason);
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'registeredDevices', prev.activeDeviceId), {
    status: 'revoked',
    revokedReason: 'Replaced by verified device transfer',
    lastActivityAt: serverTimestamp(),
  });
  let newDevExists = false;
  try {
    const newDevSnap = await getDoc(doc(db, 'registeredDevices', newDeviceId));
    newDevExists = newDevSnap.exists();
  } catch {
    newDevExists = false;
  }
  if (newDevExists) {
    batch.update(doc(db, 'registeredDevices', newDeviceId), {
      status: 'authorized',
      lastActivityAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'registeredDevices', newDeviceId), {
      userId: uid,
      deviceTokenHash,
      deviceLabel: meta.deviceLabel,
      deviceType: meta.deviceType,
      osFamily: meta.osFamily,
      browserFamily: meta.browserFamily,
      status: 'authorized',
      firstAuthorizedAt: serverTimestamp(),
      lastActivityAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'activeSessions', uid), {
    userId: uid,
    activeDeviceId: newDeviceId,
    sessionShortId,
    switchCountWindow: prev.switchCountWindow + 1,
    lastSwitchAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
    status: 'active',
    approvedTransferId: transferRequestId,
  });
  batch.update(doc(db, 'deviceTransferRequests', transferRequestId), { status: 'completed' });
  batch.set(doc(db, 'loginEvents', generateOpaqueId('lgn')), {
    userId: uid,
    userEmail: email,
    deviceId: newDeviceId,
    outcome: 'device_switched',
    riskScore: 30,
    riskLevel: 'medium',
    reason: 'Owner re-authenticated and active device approved the transfer; previous session revoked',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return sessionShortId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `activeSessions/${uid}`);
  }
}

// -----------------------------------------------------------------------------
// Public Catalog & One-Time Seeding (Super Admin Explicit Action Only)
// -----------------------------------------------------------------------------

const FAKE_PLAN_SET = new Set(FAKE_LEGACY_PLAN_IDS);
const FAKE_FACULTY_SET = new Set(FAKE_LEGACY_FACULTY_IDS);
const FAKE_COHORT_SET = new Set(FAKE_LEGACY_COHORT_IDS);
const FAKE_MODULE_SET = new Set(FAKE_LEGACY_MODULE_IDS);
const FAKE_QUESTION_SET = new Set(FAKE_LEGACY_QUESTION_IDS);
const FAKE_EXAM_SET = new Set(FAKE_LEGACY_EXAM_IDS);
const LEGACY_GENERIC_PRODUCT_IDS = new Set(LEGACY_DEACTIVATED_PRODUCTS.map((p) => p.id));

const PRODUCT_SORT_ORDER: Record<string, number> = {
  prod_bundle_y2_s1_finals: 1,
  prod_qbank_res: 2,
  prod_qbank_bll: 3,
  prod_qbank_cvs: 4,
  prod_plan_y2_s1: 5,
  prod_bundle_y1_s1_all: 6,
  prod_qbank_y1_bbs1: 7,
  prod_qbank_y1_bbs2: 8,
  prod_qbank_y1_pec: 9,
  prod_qbank_y1_ic: 10,
  prod_qbank_y1_computer: 11,
  prod_qbank_y1_project: 12,
  prod_plan_prep3_t1: 13,
  prod_plan_prep3_lang_t1: 14,
};

export function getProductPlanId(product: { id: string; planId?: string }): string | null {
  if (product.planId && product.planId.trim().length > 0) {
    return product.planId.trim();
  }
  if (product.id === 'prod_bundle_y2_s1_finals') {
    return 'plan_y2_s1';
  }
  if (product.id.startsWith('prod_plan_')) {
    return product.id.slice('prod_'.length);
  }
  return null;
}

export function getProductModuleIds(product: { id: string; moduleIds?: string[] }): string[] {
  if (Array.isArray(product.moduleIds) && product.moduleIds.length > 0) {
    return product.moduleIds;
  }
  if (product.id === 'prod_qbank_res') return ['mod_res'];
  if (product.id === 'prod_qbank_bll') return ['mod_bll'];
  if (product.id === 'prod_qbank_cvs') return ['mod_cvs'];
  if (product.id === 'prod_qbank_y1_bbs1') return ['mod_y1_bbs1'];
  if (product.id === 'prod_qbank_y1_bbs2') return ['mod_y1_bbs2'];
  if (product.id === 'prod_qbank_y1_pec') return ['mod_y1_pec'];
  if (product.id === 'prod_qbank_y1_ic') return ['mod_y1_ic'];
  if (product.id === 'prod_qbank_y1_computer') return ['mod_y1_computer'];
  if (product.id === 'prod_qbank_y1_project') return ['mod_y1_project'];
  if (product.id === 'prod_bundle_y1_s1_all') {
    return [
      'mod_y1_bbs1',
      'mod_y1_bbs2',
      'mod_y1_pec',
      'mod_y1_ic',
      'mod_y1_computer',
      'mod_y1_project',
    ];
  }
  if (
    product.id === 'prod_qbank_y2_s1_all' ||
    product.id === 'prod_bundle_y2_s1_finals' ||
    product.id === 'prod_qbank' ||
    product.id === 'prod_bundle'
  ) {
    return ['mod_res', 'mod_bll', 'mod_cvs'];
  }
  return [];
}

export async function isCatalogSeeded(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'seed_v1'));
    return snap.exists() && snap.data()?.seeded === true;
  } catch {
    return false;
  }
}

export async function needsRealCatalogCleanup(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'clean_real_v1'));
    return !(snap.exists() && snap.data()?.cleaned === true);
  } catch {
    return false;
  }
}

export async function needsMedY2QBankProductsSync(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'qbank_y2_s1_v5'));
    return !(snap.exists() && snap.data()?.synced === true);
  } catch {
    return false;
  }
}

export async function needsMedY1QBankProductsSync(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'qbank_y1_s1_v1'));
    return !(snap.exists() && snap.data()?.synced === true);
  } catch {
    return false;
  }
}

function buildProductWritePayload(p: Product): Record<string, unknown> {
  return {
    code: p.code,
    ...(p.planId ? { planId: p.planId } : {}),
    ...(p.moduleIds && p.moduleIds.length > 0 ? { moduleIds: p.moduleIds } : {}),
    nameEn: p.nameEn,
    nameAr: p.nameAr,
    descriptionEn: p.descriptionEn,
    descriptionAr: p.descriptionAr,
    priceEgp: p.priceEgp,
    ...(p.compareAtEgp ? { compareAtEgp: p.compareAtEgp } : {}),
    durationDays: p.durationDays,
    grantsPlanner: p.grantsPlanner,
    grantsQBank: p.grantsQBank,
    isActive: p.isActive,
  };
}

export async function seedInitialCatalog(actorUid: string, actorEmail: string): Promise<void> {
  const already = await isCatalogSeeded();
  if (already) return;

  const ops: BatchOp[] = [];
  for (const f of SEED_FACULTIES) {
    ops.push((batch) =>
      batch.set(doc(db, 'faculties', f.id), {
        code: f.code,
        universityName: f.universityName,
        nameEn: f.nameEn,
        nameAr: f.nameAr,
        isActive: f.isActive,
      }),
    );
  }
  for (const c of SEED_COHORTS) {
    ops.push((batch) =>
      batch.set(doc(db, 'cohorts', c.id), {
        facultyId: c.facultyId,
        yearNumber: c.yearNumber,
        labelEn: c.labelEn,
        labelAr: c.labelAr,
        semesterLabelEn: c.semesterLabelEn,
        semesterLabelAr: c.semesterLabelAr,
        isActive: c.isActive,
      }),
    );
  }
  for (const m of SEED_MODULES) {
    ops.push((batch) =>
      batch.set(doc(db, 'modules', m.id), {
        facultyId: m.facultyId,
        cohortId: m.cohortId,
        code: m.code,
        nameEn: m.nameEn,
        nameAr: m.nameAr,
        accentColor: m.accentColor,
        examDate: m.examDate,
        sortOrder: m.sortOrder,
      }),
    );
  }
  for (const p of SEED_PRODUCTS) {
    ops.push((batch) => batch.set(doc(db, 'products', p.id), buildProductWritePayload(p)));
  }
  ops.push((batch) =>
    batch.set(doc(db, 'academicPlans', ARISH_MED_Y2_S1_PLAN_META.id), {
      facultyId: ARISH_MED_Y2_S1_PLAN_META.facultyId,
      cohortId: ARISH_MED_Y2_S1_PLAN_META.cohortId,
      titleEn: ARISH_MED_Y2_S1_PLAN_META.titleEn,
      titleAr: ARISH_MED_Y2_S1_PLAN_META.titleAr,
      versionNumber: 1,
      status: 'published',
      publishedBy: actorUid,
      updatedAt: serverTimestamp(),
    }),
  );
  ops.push((batch) =>
    batch.set(doc(db, 'planVersions', `${ARISH_MED_Y2_S1_PLAN_META.id}_v1`), {
      planId: ARISH_MED_Y2_S1_PLAN_META.id,
      versionNumber: 1,
      changelogNote: ARISH_MED_Y2_S1_PLAN_META.changelogNote,
      publishedBy: actorUid,
      taskCount: SEED_PLAN_TASKS.length,
      publishedAt: serverTimestamp(),
    }),
  );
  for (const d of SEED_PLAN_DAYS) {
    ops.push((batch) => batch.set(doc(db, 'planDays', d.id), d));
  }
  for (const t of SEED_PLAN_TASKS) {
    ops.push((batch) => batch.set(doc(db, 'planTasks', t.id), t));
  }
  for (const p of EXTRA_STUDY_PLANS) {
    const taskCount = EXTRA_PLAN_TASKS.filter((t) => t.planId === p.id).length;
    ops.push((batch) => {
      batch.set(doc(db, 'academicPlans', p.id), {
        facultyId: p.facultyId,
        cohortId: p.cohortId,
        titleEn: p.titleEn,
        titleAr: p.titleAr,
        versionNumber: 1,
        status: 'published',
        publishedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'planVersions', `${p.id}_v1`), {
        planId: p.id,
        versionNumber: 1,
        changelogNote: p.changelogNote,
        publishedBy: actorUid,
        taskCount,
        publishedAt: serverTimestamp(),
      });
    });
  }
  for (const d of EXTRA_PLAN_DAYS) {
    ops.push((batch) => batch.set(doc(db, 'planDays', d.id), d));
  }
  for (const t of EXTRA_PLAN_TASKS) {
    ops.push((batch) => batch.set(doc(db, 'planTasks', t.id), t));
  }
  ops.push((batch) =>
    batch.set(doc(db, 'securityPolicy', 'default'), {
      maxActiveDevices: 1,
      maxSwitchesPerWindow: 1,
      cooldownWindowDays: 30,
      idleTimeoutMinutes: 60,
      absoluteLifetimeDays: 14,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    }),
  );
  ops.push((batch) =>
    batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
      actorUid,
      actorEmail,
      action: 'catalog.seed_real_only',
      targetCollection: 'meta',
      targetId: 'seed_v1',
      note: 'Initialized real Sinai QB catalog (Arish Med Y2 T1 + Grade 9 General & Languages T1) with 1 package per plan.',
      createdAt: serverTimestamp(),
    }),
  );
  ops.push((batch) =>
    batch.set(doc(db, 'meta', 'seed_v1'), {
      seeded: true,
      seededBy: actorUid,
      seededAt: serverTimestamp(),
    }),
  );
  ops.push((batch) =>
    batch.set(doc(db, 'meta', 'clean_real_v1'), {
      cleaned: true,
      cleanedBy: actorUid,
      cleanedAt: serverTimestamp(),
    }),
  );
  ops.push((batch) =>
    batch.set(doc(db, 'meta', 'qbank_y2_s1_v3'), {
      synced: true,
      syncedBy: actorUid,
      syncedAt: serverTimestamp(),
    }),
  );

  try {
    await commitBatchOps(ops, 250);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/seed_v1');
  }
}

/**
 * Purges all legacy fake/dummy faculties, cohorts, modules, plans, questions,
 * and exams from live Firestore, deactivates retired generic products, and
 * ensures the 3 real official study plans & 3 independent packages are synced.
 */
export async function syncRealCatalogOnly(
  actorUid: string,
  actorEmail: string,
): Promise<void> {
  try {
    const ops: BatchOp[] = [];

    // 1. Delete days, tasks, and headers of all fake legacy plans
    for (const fakePlanId of FAKE_LEGACY_PLAN_IDS) {
      const [fakeDaysSnap, fakeTasksSnap] = await Promise.all([
        getDocs(query(collection(db, 'planDays'), where('planId', '==', fakePlanId), limit(120))),
        getDocs(query(collection(db, 'planTasks'), where('planId', '==', fakePlanId), limit(400))),
      ]);
      for (const d of fakeDaysSnap.docs) {
        ops.push((batch) => batch.delete(d.ref));
      }
      for (const t of fakeTasksSnap.docs) {
        ops.push((batch) => batch.delete(t.ref));
      }
      ops.push((batch) => batch.delete(doc(db, 'academicPlans', fakePlanId)));
    }

    // 2. Delete fake faculties, cohorts, modules, demo questions, explanations & exams
    for (const id of FAKE_LEGACY_FACULTY_IDS) {
      ops.push((batch) => batch.delete(doc(db, 'faculties', id)));
    }
    for (const id of FAKE_LEGACY_COHORT_IDS) {
      ops.push((batch) => batch.delete(doc(db, 'cohorts', id)));
    }
    for (const id of FAKE_LEGACY_MODULE_IDS) {
      ops.push((batch) => batch.delete(doc(db, 'modules', id)));
    }
    for (const id of FAKE_LEGACY_QUESTION_IDS) {
      ops.push((batch) => batch.delete(doc(db, 'questions', id)));
      ops.push((batch) => batch.delete(doc(db, 'questionExplanations', id)));
    }
    for (const id of FAKE_LEGACY_EXAM_IDS) {
      ops.push((batch) => batch.delete(doc(db, 'exams', id)));
    }

    // 3. Deactivate retired generic products (products rules disallow delete)
    for (const retired of LEGACY_DEACTIVATED_PRODUCTS) {
      ops.push((batch) =>
        batch.set(doc(db, 'products', retired.id), buildProductWritePayload(retired)),
      );
    }

    // 4. Upsert the 3 real independent plan packages (50 EGP each)
    for (const p of SEED_PRODUCTS) {
      ops.push((batch) => batch.set(doc(db, 'products', p.id), buildProductWritePayload(p)));
    }

    // 5. Upsert the 3 real faculties, 3 real cohorts, and real modules
    for (const f of SEED_FACULTIES) {
      ops.push((batch) =>
        batch.set(doc(db, 'faculties', f.id), {
          code: f.code,
          universityName: f.universityName,
          nameEn: f.nameEn,
          nameAr: f.nameAr,
          isActive: f.isActive,
        }),
      );
    }
    for (const c of SEED_COHORTS) {
      ops.push((batch) =>
        batch.set(doc(db, 'cohorts', c.id), {
          facultyId: c.facultyId,
          yearNumber: c.yearNumber,
          labelEn: c.labelEn,
          labelAr: c.labelAr,
          semesterLabelEn: c.semesterLabelEn,
          semesterLabelAr: c.semesterLabelAr,
          isActive: c.isActive,
        }),
      );
    }
    for (const m of SEED_MODULES) {
      ops.push((batch) =>
        batch.set(doc(db, 'modules', m.id), {
          facultyId: m.facultyId,
          cohortId: m.cohortId,
          code: m.code,
          nameEn: m.nameEn,
          nameAr: m.nameAr,
          accentColor: m.accentColor,
          examDate: m.examDate,
          sortOrder: m.sortOrder,
        }),
      );
    }

    // 6. Mark cleanup & QBank sentinels + audit log
    ops.push((batch) =>
      batch.set(doc(db, 'meta', 'clean_real_v1'), {
        cleaned: true,
        cleanedBy: actorUid,
        cleanedAt: serverTimestamp(),
      }),
    );
    ops.push((batch) =>
      batch.set(doc(db, 'meta', 'qbank_y2_s1_v3'), {
        synced: true,
        syncedBy: actorUid,
        syncedAt: serverTimestamp(),
      }),
    );
    ops.push((batch) =>
      batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
        actorUid,
        actorEmail,
        action: 'catalog.purge_fake_and_sync_real',
        targetCollection: 'meta',
        targetId: 'clean_real_v1',
        note: 'Purged legacy fake data and synced real study plans + Arish Med Y2 S1 QBank & Finals Bundle packages.',
        createdAt: serverTimestamp(),
      }),
    );

    await commitBatchOps(ops, 250);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/clean_real_v1');
  }
}

/**
 * Upserts the Arish Medicine Y2 S1 single QBank modules (RES 50, BLL 50, CVS 50) &
 * Full Finals Bundle (150 EGP) and deactivates the retired 120 EGP package.
 */
export async function syncMedY2QBankProducts(
  actorUid: string,
  actorEmail: string,
): Promise<void> {
  const targetIds = new Set([
    'prod_bundle_y2_s1_finals',
    'prod_qbank_res',
    'prod_qbank_bll',
    'prod_qbank_cvs',
  ]);
  const ops: BatchOp[] = [];
  for (const p of SEED_PRODUCTS) {
    if (targetIds.has(p.id)) {
      ops.push((batch) => batch.set(doc(db, 'products', p.id), buildProductWritePayload(p)));
    }
  }
  const retiredAll = LEGACY_DEACTIVATED_PRODUCTS.find((p) => p.id === 'prod_qbank_y2_s1_all');
  if (retiredAll) {
    ops.push((batch) =>
      batch.set(doc(db, 'products', retiredAll.id), buildProductWritePayload(retiredAll)),
    );
  }
  ops.push((batch) =>
    batch.set(doc(db, 'meta', 'qbank_y2_s1_v5'), {
      synced: true,
      syncedBy: actorUid,
      syncedAt: serverTimestamp(),
    }),
  );
  ops.push((batch) =>
    batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
      actorUid,
      actorEmail,
      action: 'catalog.sync_med_y2_qbank_products',
      targetCollection: 'meta',
      targetId: 'qbank_y2_s1_v5',
      note: 'Synced Arish Medicine Y2 S1 (RES 975 Q incl. 13 OSPE & 2025/2026 solved exam, BLL 662 Q incl. 115 MEQ, CVS 267 Q incl. 80-Q exam — 1,904 Q total).',
      createdAt: serverTimestamp(),
    }),
  );
  try {
    await commitBatchOps(ops, 100);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/qbank_y2_s1_v5');
  }
}

/**
 * Upserts Arish Medicine Y1 Term 1 cohort and 7 QBank products (Full Bundle + 4 modules + 2 subjects).
 */
export async function syncMedY1QBankProducts(
  actorUid: string,
  actorEmail: string,
): Promise<void> {
  const targetIds = new Set([
    'prod_bundle_y1_s1_all',
    'prod_qbank_y1_bbs1',
    'prod_qbank_y1_bbs2',
    'prod_qbank_y1_pec',
    'prod_qbank_y1_ic',
    'prod_qbank_y1_computer',
    'prod_qbank_y1_project',
  ]);
  const ops: BatchOp[] = [];
  const y1Cohort = SEED_COHORTS.find((c) => c.id === 'med_y1_s1');
  if (y1Cohort) {
    ops.push((batch) =>
      batch.set(doc(db, 'cohorts', y1Cohort.id), {
        facultyId: y1Cohort.facultyId,
        yearNumber: y1Cohort.yearNumber,
        labelEn: y1Cohort.labelEn,
        labelAr: y1Cohort.labelAr,
        semesterLabelEn: y1Cohort.semesterLabelEn,
        semesterLabelAr: y1Cohort.semesterLabelAr,
        isActive: y1Cohort.isActive,
      }),
    );
  }
  for (const p of SEED_PRODUCTS) {
    if (targetIds.has(p.id)) {
      ops.push((batch) => batch.set(doc(db, 'products', p.id), buildProductWritePayload(p)));
    }
  }
  ops.push((batch) =>
    batch.set(doc(db, 'meta', 'qbank_y1_s1_v1'), {
      synced: true,
      syncedBy: actorUid,
      syncedAt: serverTimestamp(),
    }),
  );
  ops.push((batch) =>
    batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
      actorUid,
      actorEmail,
      action: 'catalog.sync_med_y1_qbank_products',
      targetCollection: 'meta',
      targetId: 'qbank_y1_s1_v1',
      note: 'Synced Arish Medicine Y1 Term 1 QBank (4 modules: BBS1, BBS2, PEC, IC + 2 subjects: Computer, Project — 1,571 Q).',
      createdAt: serverTimestamp(),
    }),
  );
  try {
    await commitBatchOps(ops, 100);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/qbank_y1_s1_v1');
  }
}

function getBuiltInAcademicPlans(): AcademicPlan[] {
  return [
    {
      id: ARISH_MED_Y2_S1_PLAN_META.id,
      facultyId: ARISH_MED_Y2_S1_PLAN_META.facultyId,
      cohortId: ARISH_MED_Y2_S1_PLAN_META.cohortId,
      titleEn: ARISH_MED_Y2_S1_PLAN_META.titleEn,
      titleAr: ARISH_MED_Y2_S1_PLAN_META.titleAr,
      versionNumber: 1,
      status: 'published',
      publishedBy: 'system',
    },
    ...EXTRA_STUDY_PLANS.map((p) => ({
      id: p.id,
      facultyId: p.facultyId,
      cohortId: p.cohortId,
      titleEn: p.titleEn,
      titleAr: p.titleAr,
      versionNumber: 1,
      status: 'published' as const,
      publishedBy: 'system',
    })),
  ];
}

function getBuiltInPlanContent(planId: string): {
  plan: AcademicPlan | null;
  days: PlanDay[];
  tasks: PlanTask[];
} {
  const builtInPlans = getBuiltInAcademicPlans();
  const plan = builtInPlans.find((p) => p.id === planId) ?? null;
  if (planId === ARISH_MED_Y2_S1_PLAN_META.id) {
    return {
      plan,
      days: ARISH_MED_Y2_S1_DAYS,
      tasks: ARISH_MED_Y2_S1_TASKS,
    };
  }
  const g9Bundle = getGrade9PlanBundle(planId);
  if (g9Bundle) {
    return {
      plan,
      days: g9Bundle.days,
      tasks: g9Bundle.tasks,
    };
  }
  return { plan, days: [], tasks: [] };
}

function mergeOfficialBuiltInModules(modules: ModuleItem[]): ModuleItem[] {
  const byId = new Map<string, ModuleItem>();
  for (const m of modules) {
    if (FAKE_MODULE_SET.has(m.id)) continue;
    byId.set(m.id, m);
  }
  // Always guarantee Arish Med Y2 S1 (RES, BLL, CVS) official modules
  for (const officialMod of ARISH_MED_Y2_S1_MODULES) {
    if (!byId.has('mod_bll') || !byId.has(officialMod.id)) {
      byId.set(officialMod.id, officialMod);
    }
  }
  // Always guarantee Grade 9 Arabic & Languages official Term 1 modules
  for (const bundle of GRADE9_ALL_BUNDLES) {
    const sentinelId = bundle.meta.track === 'lang' ? 'p3lt1_rev' : 'p3t1_rev';
    const needsOverwrite = !byId.has(sentinelId);
    for (const officialMod of bundle.modules) {
      if (needsOverwrite || !byId.has(officialMod.id)) {
        byId.set(officialMod.id, officialMod);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.sortOrder - b.sortOrder);
}

function mergeOfficialBuiltInPlans(livePlans: AcademicPlan[]): AcademicPlan[] {
  const builtIn = getBuiltInAcademicPlans();
  const filteredLive = livePlans.filter((p) => !FAKE_PLAN_SET.has(p.id));
  if (filteredLive.length === 0) return builtIn;
  const byId = new Map<string, AcademicPlan>();
  for (const p of filteredLive) {
    byId.set(p.id, p);
  }
  // Ensure the 3 official real plans are always present with up-to-date titles
  for (const b of builtIn) {
    const existing = byId.get(b.id);
    byId.set(b.id, existing ? { ...existing, titleEn: b.titleEn, titleAr: b.titleAr } : b);
  }
  return Array.from(byId.values()).sort(
    (a, b) => (PLAN_SORT_ORDER[a.id] ?? 99) - (PLAN_SORT_ORDER[b.id] ?? 99),
  );
}

function readLocalPlanProgress(uid: string, planId: string): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`sinai_qb_progress_${uid}_${planId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, boolean>;
    }
  } catch {
    // Ignore storage access failures
  }
  return {};
}

function writeLocalPlanProgress(
  uid: string,
  planId: string,
  stableTaskKey: string,
  isCompleted: boolean,
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `sinai_qb_progress_${uid}_${planId}`;
    const current = readLocalPlanProgress(uid, planId);
    current[stableTaskKey] = isCompleted;
    window.localStorage.setItem(key, JSON.stringify(current));
  } catch {
    // Ignore storage access failures
  }
}

export async function needsArishMedPlanSync(): Promise<boolean> {
  try {
    const firstDayId = ARISH_MED_Y2_S1_DAYS[0]?.id;
    if (!firstDayId) return false;
    const snap = await getDoc(doc(db, 'planDays', firstDayId));
    return !snap.exists();
  } catch {
    return false;
  }
}

export async function needsGrade9PlansSync(): Promise<boolean> {
  try {
    const arFirst = GRADE9_AR_BUNDLE.days[0]?.id;
    const langFirst = GRADE9_LANG_BUNDLE.days[0]?.id;
    if (!arFirst || !langFirst) return false;
    const [arSnap, langSnap] = await Promise.all([
      getDoc(doc(db, 'planDays', arFirst)),
      getDoc(doc(db, 'planDays', langFirst)),
    ]);
    return !arSnap.exists() || !langSnap.exists();
  } catch {
    return false;
  }
}

export async function fetchPublicCatalog(): Promise<{
  products: Product[];
  faculties: Faculty[];
  cohorts: Cohort[];
  modules: ModuleItem[];
  plans: AcademicPlan[];
}> {
  const allFallbackPlans = getBuiltInAcademicPlans();

  try {
    const [pSnap, fSnap, cSnap, mSnap, plSnap] = await Promise.all([
      getDocs(query(collection(db, 'products'), limit(40))),
      getDocs(query(collection(db, 'faculties'), limit(60))),
      getDocs(query(collection(db, 'cohorts'), limit(80))),
      getDocs(query(collection(db, 'modules'), limit(150))),
      getDocs(
        query(collection(db, 'academicPlans'), where('status', '==', 'published'), limit(60)),
      ).catch(() => null),
    ]);

    const allLiveProducts = pSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
      .filter((p) => !LEGACY_GENERIC_PRODUCT_IDS.has(p.id));

    const hasMigratedPerPlanProducts = allLiveProducts.some((p) => p.id.startsWith('prod_plan_'));
    let mergedProducts: Product[];
    if (hasMigratedPerPlanProducts) {
      const byId = new Map<string, Product>();
      for (const p of allLiveProducts) {
        byId.set(p.id, p);
      }
      // Guarantee newly released official QBank & Finals Bundle packages appear immediately
      // even before Super Admin visits to persist them to Firestore.
      for (const seedProd of SEED_PRODUCTS) {
        if (!byId.has(seedProd.id)) {
          byId.set(seedProd.id, seedProd);
        }
      }
      mergedProducts = Array.from(byId.values()).filter((p) => p.isActive);
    } else {
      mergedProducts = SEED_PRODUCTS;
    }

    const products = mergedProducts.sort(
      (a, b) => (PRODUCT_SORT_ORDER[a.id] ?? 99) - (PRODUCT_SORT_ORDER[b.id] ?? 99),
    );

    const rawFaculties = fSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Faculty, 'id'>) }))
      .filter((f) => !FAKE_FACULTY_SET.has(f.id));
    const facMap = new Map<string, Faculty>();
    for (const f of SEED_FACULTIES) facMap.set(f.id, f);
    for (const f of rawFaculties) facMap.set(f.id, f);
    const faculties = Array.from(facMap.values());

    const rawCohorts = cSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Cohort, 'id'>) }))
      .filter((c) => !FAKE_COHORT_SET.has(c.id));
    const cohMap = new Map<string, Cohort>();
    for (const c of SEED_COHORTS) cohMap.set(c.id, c);
    for (const c of rawCohorts) cohMap.set(c.id, c);
    const cohorts = Array.from(cohMap.values());

    const rawModules = mSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ModuleItem, 'id'>) }))
      .filter((m) => !FAKE_MODULE_SET.has(m.id))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const modules = mergeOfficialBuiltInModules(rawModules);

    const rawPlans = plSnap
      ? plSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicPlan, 'id'>) }))
          .filter((p) => !FAKE_PLAN_SET.has(p.id))
      : [];
    const plans = mergeOfficialBuiltInPlans(rawPlans);

    return {
      products,
      faculties,
      cohorts,
      modules,
      plans,
    };
  } catch (error) {
    console.warn('Catalog fallback to local metadata:', error);
    return {
      products: SEED_PRODUCTS,
      faculties: SEED_FACULTIES,
      cohorts: SEED_COHORTS,
      modules: SEED_MODULES,
      plans: allFallbackPlans,
    };
  }
}

// -----------------------------------------------------------------------------
// Subscriptions, Manual Payment Proof & Independent Entitlements
// -----------------------------------------------------------------------------

export async function fetchMyCommercialState(uid: string): Promise<{
  entitlements: EntitlementDoc[];
  subscriptions: SubscriptionDoc[];
  devices: RegisteredDevice[];
  activeSession: ActiveSession | null;
  loginEvents: LoginEvent[];
}> {
  try {
    const [entSnap, subSnap, devSnap, sessSnap, logSnap] = await Promise.all([
      getDocs(query(collection(db, 'entitlements'), where('userId', '==', uid), limit(10))),
      getDocs(query(collection(db, 'subscriptions'), where('userId', '==', uid), limit(25))),
      getDocs(query(collection(db, 'registeredDevices'), where('userId', '==', uid), limit(15))),
      getDoc(doc(db, 'activeSessions', uid)),
      getDocs(query(collection(db, 'loginEvents'), where('userId', '==', uid), limit(20))),
    ]);
    return {
      entitlements: entSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EntitlementDoc, 'id'>) })),
      subscriptions: subSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionDoc, 'id'>) }))
        .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0)),
      devices: devSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RegisteredDevice, 'id'>) })),
      activeSession: sessSnap.exists() ? (sessSnap.data() as ActiveSession) : null,
      loginEvents: logSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<LoginEvent, 'id'>) }))
        .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'entitlements');
  }
}

export async function createPendingSubscriptionOrder(params: {
  uid: string;
  email: string;
  displayName: string;
  product: Product;
  provider: PaymentProvider;
  externalRef: string;
  receiptNote: string;
}): Promise<string> {
  const txRef = params.externalRef.trim().slice(0, 90);
  if (txRef.length < 3) {
    throw new Error('Transaction reference is too short.');
  }

  try {
    const userSnap = await getDoc(doc(db, 'users', params.uid));
    if (userSnap.exists() && (userSnap.data() as UserProfile).accountStatus === 'suspended') {
      throw new Error('ACCOUNT_SUSPENDED');
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'ACCOUNT_SUSPENDED') {
      throw err;
    }
  }

  // Price the order from the live product document. Firestore rules compare the
  // subscription price and payment amount with that document, so a stale UI price
  // must never be sent.
  let liveProduct: Product | null = null;
  try {
    const productSnap = await getDoc(doc(db, 'products', params.product.id));
    if (productSnap.exists()) {
      liveProduct = { id: productSnap.id, ...(productSnap.data() as Omit<Product, 'id'>) };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `products/${params.product.id}`);
  }
  if (!liveProduct) {
    throw new Error('PRODUCT_NOT_CONFIGURED');
  }
  const priceEgp =
    typeof liveProduct.priceEgp === 'number' ? liveProduct.priceEgp : params.product.priceEgp;
  const productCode = liveProduct.code;

  const hasLivePayment = async (subscriptionId: string): Promise<boolean> => {
    try {
      const paySnap = await getDocs(
        query(
          collection(db, 'payments'),
          where('userId', '==', params.uid),
          where('subscriptionId', '==', subscriptionId),
          limit(5),
        ),
      );
      return paySnap.docs.some((d) => {
        const status = (d.data() as PaymentDoc).status;
        return status !== 'rejected' && status !== 'refunded';
      });
    } catch {
      return false;
    }
  };

  // Retry of an unfinished earlier submission (same product, same transfer reference):
  // reuse the pending subscription instead of creating a duplicate order.
  let targetSubId: string | null = null;
  let targetPrice = priceEgp;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'subscriptions'), where('userId', '==', params.uid), limit(50)),
    );
    const duplicate = existingSnap.docs.find((d) => {
      const sub = d.data() as SubscriptionDoc;
      return (
        sub.productId === liveProduct!.id &&
        sub.transactionRef === txRef &&
        sub.status === 'pending'
      );
    });
    if (duplicate) {
      if (await hasLivePayment(duplicate.id)) {
        return duplicate.id;
      }
      const dupData = duplicate.data() as SubscriptionDoc;
      targetSubId = duplicate.id;
      targetPrice = typeof dupData.priceEgp === 'number' ? dupData.priceEgp : priceEgp;
    }
  } catch {
    // Lookup failed: continue with a fresh order.
  }

  const subId = targetSubId ?? generateOpaqueId('sub');
  const payId = generateOpaqueId('pay');

  // Important: write the subscription first, then the payment as a separate request.
  // The payments rule checks that the subscription exists (exists()/get()), and a rule
  // cannot see documents written in the same batch. A single batch is always rejected
  // with PERMISSION_DENIED, which was the cause of payment submission failing.
  if (!targetSubId) {
    try {
      await setDoc(doc(db, 'subscriptions', subId), {
        userId: params.uid,
        userEmail: params.email,
        userName: params.displayName.slice(0, 120),
        productId: liveProduct.id,
        productCode,
        priceEgp,
        status: 'pending',
        paymentStatus: 'pending_verification',
        transactionRef: txRef,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `subscriptions/${subId}`);
    }
  }

  try {
    await setDoc(doc(db, 'payments', payId), {
      userId: params.uid,
      userEmail: params.email,
      subscriptionId: subId,
      provider: params.provider,
      amountEgp: targetPrice,
      externalRef: txRef,
      ...(params.receiptNote.trim() ? { receiptNote: params.receiptNote.trim().slice(0, 390) } : {}),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payments/${payId}`);
  }

  return subId;
}

// -----------------------------------------------------------------------------
// Academic Planner (Entitlement-Gated Reads & Student-Owned Progress)
// -----------------------------------------------------------------------------

const PLAN_SORT_ORDER: Record<string, number> = {
  plan_y2_s1: 1,
  plan_prep3_t1: 2,
  plan_prep3_lang_t1: 3,
};

export async function fetchAllAcademicPlans(): Promise<AcademicPlan[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'academicPlans'), where('status', '==', 'published'), limit(60)),
    );
    const livePlans = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicPlan, 'id'>) }))
      .filter((p) => !FAKE_PLAN_SET.has(p.id));
    return mergeOfficialBuiltInPlans(livePlans);
  } catch {
    return getBuiltInAcademicPlans();
  }
}

export async function fetchPlannerData(
  uid: string,
  planId: string = 'plan_y2_s1',
): Promise<{
  availablePlans: AcademicPlan[];
  plan: AcademicPlan | null;
  versions: PlanVersion[];
  days: PlanDay[];
  tasks: PlanTask[];
  progressMap: Record<string, boolean>;
}> {
  const builtInPlans = getBuiltInAcademicPlans();
  const builtInTarget = getBuiltInPlanContent(planId);
  const localProgress = readLocalPlanProgress(uid, planId);

  try {
    const [allPlansSnap, verSnap, daySnap, taskSnap, progSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'academicPlans'), where('status', '==', 'published'), limit(60)),
      ),
      getDocs(query(collection(db, 'planVersions'), where('planId', '==', planId), limit(20))),
      getDocs(query(collection(db, 'planDays'), where('planId', '==', planId), limit(120))),
      getDocs(query(collection(db, 'planTasks'), where('planId', '==', planId), limit(400))),
      getDocs(query(collection(db, 'studentPlanProgress'), where('userId', '==', uid), limit(500))),
    ]);

    const livePlans = allPlansSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicPlan, 'id'>) }))
      .sort((a, b) => (PLAN_SORT_ORDER[a.id] ?? 99) - (PLAN_SORT_ORDER[b.id] ?? 99));

    const liveDays = daySnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PlanDay, 'id'>) }))
      .sort((a, b) => a.studyDate.localeCompare(b.studyDate));

    const liveTasks = taskSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PlanTask, 'id'>) }))
      .filter((t) => !t.isArchived)
      .sort((a, b) => a.studyDate.localeCompare(b.studyDate));

    const liveVersions = verSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PlanVersion, 'id'>) }))
      .sort((a, b) => b.versionNumber - a.versionNumber);

    // Ensure official plans (Arish Med Y2 S1 & Grade 9 Arabic/Languages Term 1)
    // always display their complete schedules even if Firestore still holds legacy placeholders.
    const isArishOfficial = planId === ARISH_MED_Y2_S1_PLAN_META.id;
    const g9Bundle = getGrade9PlanBundle(planId);
    const needsOfficialFallback =
      (isArishOfficial &&
        (liveDays.length < ARISH_MED_Y2_S1_DAYS.length || liveTasks.length < 100)) ||
      (Boolean(g9Bundle) &&
        (liveDays.length < (g9Bundle?.days.length ?? 25) || liveTasks.length < 100)) ||
      (!isArishOfficial &&
        !g9Bundle &&
        (liveDays.length === 0 || liveTasks.length === 0) &&
        builtInTarget.days.length > 0);

    const availablePlans = mergeOfficialBuiltInPlans(livePlans);

    const plan =
      availablePlans.find((p) => p.id === planId) ??
      builtInTarget.plan ??
      availablePlans[0] ??
      null;

    const days = needsOfficialFallback ? builtInTarget.days : liveDays;
    const tasks = needsOfficialFallback ? builtInTarget.tasks : liveTasks;
    const versions: PlanVersion[] =
      liveVersions.length > 0
        ? liveVersions
        : plan
          ? [
              {
                id: `${plan.id}_v1`,
                planId: plan.id,
                versionNumber: plan.versionNumber || 1,
                changelogNote: isArishOfficial
                  ? ARISH_MED_Y2_S1_PLAN_META.changelogNote
                  : g9Bundle
                    ? g9Bundle.meta.changelogNote
                    : 'Official published curriculum schedule',
                publishedBy: 'system',
                taskCount: tasks.length,
              },
            ]
          : [];

    const progressMap: Record<string, boolean> = { ...localProgress };
    for (const d of progSnap.docs) {
      const p = d.data() as StudentPlanProgress;
      progressMap[p.stableTaskKey] = p.isCompleted;
    }

    return {
      availablePlans,
      plan,
      versions,
      days,
      tasks,
      progressMap,
    };
  } catch (error) {
    console.warn('Planner fallback to built-in official schedule:', error);
    const fallbackPlan =
      builtInTarget.plan ?? builtInPlans[0] ?? null;
    return {
      availablePlans: builtInPlans,
      plan: fallbackPlan,
      versions: fallbackPlan
        ? [
            {
              id: `${fallbackPlan.id}_v1`,
              planId: fallbackPlan.id,
              versionNumber: 1,
              changelogNote: ARISH_MED_Y2_S1_PLAN_META.changelogNote,
              publishedBy: 'system',
              taskCount: builtInTarget.tasks.length,
            },
          ]
        : [],
      days: builtInTarget.days,
      tasks: builtInTarget.tasks,
      progressMap: localProgress,
    };
  }
}

export async function toggleStudentTaskProgress(
  uid: string,
  planId: string,
  stableTaskKey: string,
  isCompleted: boolean,
): Promise<void> {
  writeLocalPlanProgress(uid, planId, stableTaskKey, isCompleted);
  const safeId = `${uid.slice(0, 24)}_${planId}_${stableTaskKey}`.slice(0, 120);
  try {
    const ref = doc(db, 'studentPlanProgress', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        isCompleted,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        planId,
        stableTaskKey,
        isCompleted,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Progress synced locally; Firestore write deferred:', error);
  }
}

// -----------------------------------------------------------------------------
// Question Bank & Exam Engine (Separated Answer Keys)
// -----------------------------------------------------------------------------

export async function fetchQuestionBankData(uid: string): Promise<{
  questions: QuestionItem[];
  exams: ExamConfig[];
  attempts: StudentAttempt[];
}> {
  try {
    const [qSnap, exSnap, atSnap] = await Promise.all([
      getDocs(query(collection(db, 'questions'), where('status', '==', 'published'), limit(50))),
      getDocs(query(collection(db, 'exams'), where('isPublished', '==', true), limit(20))),
      getDocs(query(collection(db, 'studentAttempts'), where('userId', '==', uid), limit(30))),
    ]);
    return {
      questions: qSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionItem, 'id'>) }))
        .filter((q) => !FAKE_QUESTION_SET.has(q.id)),
      exams: exSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamConfig, 'id'>) }))
        .filter((e) => !FAKE_EXAM_SET.has(e.id)),
      attempts: atSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentAttempt, 'id'>) }))
        .sort((a, b) => (toMillis(b.startedAt) ?? 0) - (toMillis(a.startedAt) ?? 0)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'questions');
  }
}

export async function fetchExplanationsForQuestions(
  questionIds: string[],
): Promise<Record<string, QuestionExplanation>> {
  const result: Record<string, QuestionExplanation> = {};
  const uniqueIds = Array.from(new Set(questionIds)).slice(0, 50);
  try {
    const snaps = await Promise.all(
      uniqueIds.map((qid) => getDoc(doc(db, 'questionExplanations', qid))),
    );
    for (const s of snaps) {
      if (s.exists()) {
        const d = s.data() as Omit<QuestionExplanation, 'id'>;
        result[s.id] = { id: s.id, ...d };
      }
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'questionExplanations');
  }
}

export async function createExamAttempt(params: {
  userId: string;
  examId: string;
  examTitleEn: string;
  examTitleAr: string;
  moduleId: string;
  mode: ExamConfig['examMode'] | 'review_incorrect';
  totalCount: number;
}): Promise<string> {
  const id = generateOpaqueId('att');
  try {
    await setDoc(doc(db, 'studentAttempts', id), {
      userId: params.userId,
      examId: params.examId,
      examTitleEn: params.examTitleEn.slice(0, 140),
      examTitleAr: params.examTitleAr.slice(0, 140),
      moduleId: params.moduleId,
      mode: params.mode,
      status: 'in_progress',
      answers: {},
      correctCount: 0,
      totalCount: params.totalCount,
      incorrectQuestionIds: [],
      startedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `studentAttempts/${id}`);
  }
}

export async function submitExamAttempt(params: {
  attemptId: string;
  answers: Record<string, string>;
  correctCount: number;
  totalCount: number;
  incorrectQuestionIds: string[];
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'studentAttempts', params.attemptId), {
      answers: params.answers,
      status: 'submitted',
      correctCount: params.correctCount,
      totalCount: params.totalCount,
      incorrectQuestionIds: params.incorrectQuestionIds.slice(0, 200),
      submittedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentAttempts/${params.attemptId}`);
  }
}

// -----------------------------------------------------------------------------
// Administrative Console Operations (Role-Scoped & Audited)
// -----------------------------------------------------------------------------

/**
 * Real-time listener for pending payment proofs visible only to staff
 * (super_admin, platform_admin, support_staff). Streams only status == 'pending'
 * documents to stay minimal on Firestore quota.
 */
export function subscribePendingPayments(
  onChange: (payments: PaymentDoc[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'payments'),
    where('status', '==', 'pending'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const pending = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentDoc, 'id'>) }))
        .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0));
      onChange(pending);
    },
    (error) => {
      onError?.(error);
    },
  );
}

export async function fetchAdminOverviewData(): Promise<{
  users: UserProfile[];
  subscriptions: SubscriptionDoc[];
  entitlements: EntitlementDoc[];
  payments: PaymentDoc[];
  securityEvents: SecurityEvent[];
  activeSessions: ActiveSession[];
  auditLogs: AuditLog[];
  roles: UserRoleDoc[];
  allQuestions: QuestionItem[];
  policy: SecurityPolicy;
}> {
  const [uSnap, sSnap, entSnap, paySnap, secSnap, sessSnap, audSnap, roleSnap, qSnap, policy] =
    await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'subscriptions'), limit(100))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'entitlements'), limit(200))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'payments'), limit(100))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'securityEvents'), limit(60))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'activeSessions'), limit(100))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(60))).catch(
        async () => getDocs(query(collection(db, 'auditLogs'), limit(60))).catch(() => ({ docs: [] })),
      ),
      getDocs(query(collection(db, 'userRoles'), limit(100))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'questions'), limit(100))).catch(() => ({ docs: [] })),
      getSecurityPolicy(),
    ]);

  return {
    users: uSnap.docs.map((d) => d.data() as UserProfile),
    subscriptions: sSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionDoc, 'id'>) }))
      .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0)),
    entitlements: entSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<EntitlementDoc, 'id'>),
    })),
    payments: paySnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentDoc, 'id'>) }))
      .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0)),
    securityEvents: secSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SecurityEvent, 'id'>) }))
      .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0)),
    activeSessions: sessSnap.docs.map((d) => d.data() as ActiveSession),
    auditLogs: audSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
      .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0)),
    roles: roleSnap.docs.map((d) => d.data() as UserRoleDoc),
    allQuestions: qSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionItem, 'id'>) })),
    policy,
  };
}

/**
 * Idempotent payment approval that atomically activates the subscription,
 * writes the immutable paymentEvent ledger entry, and grants strictly separate entitlements.
 */
export async function adminApprovePayment(params: {
  actorUid: string;
  actorEmail: string;
  payment: PaymentDoc;
  subscription: SubscriptionDoc;
  durationDays?: number;
}): Promise<{ alreadyProcessed: boolean }> {
  if (
    params.payment.subscriptionId !== params.subscription.id ||
    params.payment.userId !== params.subscription.userId
  ) {
    throw new Error('Payment record does not match the selected subscription.');
  }

  const eventId = `evt_${params.payment.id}_verified`;
  const existingEvent = await getDoc(doc(db, 'paymentEvents', eventId));
  if (existingEvent.exists()) {
    return { alreadyProcessed: true };
  }

  // Use the package's own duration instead of a fixed period, so pricing and access stay in sync.
  let durationDays = params.durationDays;
  if (!durationDays) {
    try {
      const productSnap = await getDoc(doc(db, 'products', params.subscription.productId));
      const product = productSnap.exists() ? (productSnap.data() as Product) : null;
      durationDays = product?.durationDays;
    } catch {
      durationDays = undefined;
    }
  }
  const safeDuration = Math.max(1, Math.min(3650, Math.round(durationDays ?? 180)));
  const nowMs = Date.now();
  // Renewal: keep the remaining time of an active subscription and add the new period.
  const currentExpiry = toMillis(params.subscription.expiresAt);
  const baseMs = currentExpiry && currentExpiry > nowMs ? currentExpiry : nowMs;
  const validFrom = Timestamp.fromMillis(nowMs);
  const validUntil = Timestamp.fromMillis(baseMs + safeDuration * 86_400_000);
  const grants = computeEntitlementGrants(params.subscription.productCode);

  const batch = writeBatch(db);
  batch.set(doc(db, 'paymentEvents', eventId), {
    paymentId: params.payment.id,
    subscriptionId: params.subscription.id,
    externalEventId: params.payment.externalRef,
    eventType: 'payment_verified',
    actorUid: params.actorUid,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'payments', params.payment.id), {
    status: 'verified',
    verifiedBy: params.actorUid,
    verifiedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'subscriptions', params.subscription.id), {
    status: 'active',
    paymentStatus: 'paid',
    activatedAt: validFrom,
    expiresAt: validUntil,
  });
  for (const featureKey of grants) {
    const entId = buildEntitlementId(params.subscription.userId, featureKey);
    batch.set(doc(db, 'entitlements', entId), {
      userId: params.subscription.userId,
      subscriptionId: params.subscription.id,
      featureKey,
      status: 'active',
      validFrom,
      validUntil,
      grantedBy: params.actorUid,
    });
  }
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'payment.approve_and_activate',
    targetCollection: 'subscriptions',
    targetId: params.subscription.id,
    note: `Verified ${params.payment.externalRef} · Granted [${grants.join(', ')}] for ${safeDuration}d`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { alreadyProcessed: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${params.payment.id}`);
  }
}

export async function adminRejectPayment(params: {
  actorUid: string;
  actorEmail: string;
  payment: PaymentDoc;
  subscription: SubscriptionDoc;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'payments', params.payment.id), {
    status: 'rejected',
    verifiedBy: params.actorUid,
    verifiedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'subscriptions', params.subscription.id), {
    status: 'cancelled',
    paymentStatus: 'rejected',
  });
  batch.set(doc(db, 'paymentEvents', generateOpaqueId('evt')), {
    paymentId: params.payment.id,
    subscriptionId: params.subscription.id,
    externalEventId: `${params.payment.externalRef}_rejected`,
    eventType: 'payment_rejected',
    actorUid: params.actorUid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'payment.reject',
    targetCollection: 'payments',
    targetId: params.payment.id,
    note: `Rejected transfer ref ${params.payment.externalRef}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${params.payment.id}`);
  }
}

export async function adminApprovePaymentById(params: {
  actorUid: string;
  actorEmail: string;
  payment: PaymentDoc;
  durationDays?: number;
}): Promise<{ alreadyProcessed: boolean }> {
  const subSnap = await getDoc(doc(db, 'subscriptions', params.payment.subscriptionId));
  if (!subSnap.exists()) {
    throw new Error('Linked subscription record not found.');
  }
  const sub = { id: subSnap.id, ...(subSnap.data() as Omit<SubscriptionDoc, 'id'>) };
  return adminApprovePayment({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    payment: params.payment,
    subscription: sub,
    durationDays: params.durationDays,
  });
}

export async function adminRevokeSubscription(params: {
  actorUid: string;
  actorEmail: string;
  subscription: SubscriptionDoc;
  reason: string;
}): Promise<void> {
  const grants = computeEntitlementGrants(params.subscription.productCode);

  // A feature stays unlocked when another active subscription still covers it.
  let otherActiveSubs: SubscriptionDoc[] = [];
  let linkedPayments: PaymentDoc[] = [];
  try {
    const [subSnap, paySnap] = await Promise.all([
      getDocs(
        query(collection(db, 'subscriptions'), where('userId', '==', params.subscription.userId), limit(50)),
      ),
      getDocs(
        query(collection(db, 'payments'), where('userId', '==', params.subscription.userId), limit(50)),
      ),
    ]);
    otherActiveSubs = subSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionDoc, 'id'>) }))
      .filter(
        (s) =>
          s.id !== params.subscription.id &&
          s.userId === params.subscription.userId &&
          s.status === 'active' &&
          isAccessWindowOpen(s.expiresAt),
      );
    linkedPayments = paySnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentDoc, 'id'>) }))
      .filter(
        (p) =>
          p.subscriptionId === params.subscription.id &&
          (p.status === 'verified' || p.status === 'pending'),
      );
  } catch {
    otherActiveSubs = [];
    linkedPayments = [];
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'subscriptions', params.subscription.id), {
    status: 'refunded',
    paymentStatus: 'refunded',
  });

  // Refund / remove any verified or pending payments tied to this revoked subscription
  // so the deactivated/refunded money immediately drops from revenue totals.
  let refundedAmountEgp = 0;
  for (const pay of linkedPayments) {
    const isPending = pay.status === 'pending';
    if (!isPending) {
      refundedAmountEgp += Number(pay.amountEgp) || 0;
    }
    batch.update(doc(db, 'payments', pay.id), {
      status: isPending ? 'rejected' : 'refunded',
      verifiedBy: params.actorUid,
      verifiedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'paymentEvents', generateOpaqueId('evt')), {
      paymentId: pay.id,
      subscriptionId: params.subscription.id,
      externalEventId: `${pay.externalRef}_${isPending ? 'rejected' : 'refunded'}`,
      eventType: isPending ? 'payment_rejected' : 'subscription_refunded',
      actorUid: params.actorUid,
      createdAt: serverTimestamp(),
    });
  }

  for (const featureKey of grants) {
    const entId = buildEntitlementId(params.subscription.userId, featureKey);
    const snap = await getDoc(doc(db, 'entitlements', entId));
    if (!snap.exists() || snap.data()?.subscriptionId !== params.subscription.id) {
      continue;
    }
    const otherSub = otherActiveSubs.find((s) =>
      computeEntitlementGrants(s.productCode).includes(featureKey),
    );
    if (otherSub) {
      // Hand the entitlement over to the remaining active subscription.
      if (otherSub.expiresAt) {
        batch.update(doc(db, 'entitlements', entId), {
          subscriptionId: otherSub.id,
          validUntil: otherSub.expiresAt,
          grantedBy: params.actorUid,
        });
      }
      continue;
    }
    batch.update(doc(db, 'entitlements', entId), {
      status: 'revoked',
      grantedBy: params.actorUid,
    });
  }
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'subscription.revoke_refund',
    targetCollection: 'subscriptions',
    targetId: params.subscription.id,
    note: `${params.reason} · Removed ${refundedAmountEgp} EGP`.slice(0, 380),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscriptions/${params.subscription.id}`);
  }
}

/**
 * Suspends (deactivates) or reactivates a user account.
 * When suspending, immediately revokes all active entitlements, active sessions,
 * registered devices, and marks all paid/verified payments & subscriptions as refunded
 * so all money paid by the deactivated account is removed from revenue.
 */
export async function adminSetAccountStatus(params: {
  actorUid: string;
  actorEmail: string;
  targetUser: UserProfile;
  accountStatus: 'active' | 'suspended';
  reason?: string;
}): Promise<{ refundedAmountEgp: number }> {
  const uid = params.targetUser.uid;
  if (
    uid === params.actorUid ||
    params.targetUser.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()
  ) {
    throw new Error('Cannot deactivate or modify the platform owner account.');
  }

  if (params.accountStatus === 'active') {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      accountStatus: 'active',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'account.reactivate',
      targetCollection: 'users',
      targetId: uid,
      note: `Reactivated account ${params.targetUser.email}`.slice(0, 380),
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      return { refundedAmountEgp: 0 };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  }

  const [subSnap, paySnap, entSnap, devSnap, sessSnap] = await Promise.all([
    getDocs(query(collection(db, 'subscriptions'), where('userId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'payments'), where('userId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'entitlements'), where('userId', '==', uid), limit(20))),
    getDocs(query(collection(db, 'registeredDevices'), where('userId', '==', uid), limit(30))),
    getDoc(doc(db, 'activeSessions', uid)),
  ]);

  const ops: BatchOp[] = [];
  let refundedAmountEgp = 0;

  ops.push((batch) =>
    batch.update(doc(db, 'users', uid), {
      accountStatus: 'suspended',
      updatedAt: serverTimestamp(),
    }),
  );

  for (const sDoc of subSnap.docs) {
    const sub = sDoc.data() as Omit<SubscriptionDoc, 'id'>;
    if (sub.status === 'active' || sub.paymentStatus === 'paid') {
      ops.push((batch) =>
        batch.update(sDoc.ref, {
          status: 'refunded',
          paymentStatus: 'refunded',
        }),
      );
    } else if (sub.status === 'pending' || sub.paymentStatus === 'pending_verification') {
      ops.push((batch) =>
        batch.update(sDoc.ref, {
          status: 'cancelled',
          paymentStatus: 'rejected',
        }),
      );
    }
  }

  for (const pDoc of paySnap.docs) {
    const pay = pDoc.data() as Omit<PaymentDoc, 'id'>;
    if (pay.status === 'verified') {
      refundedAmountEgp += Number(pay.amountEgp) || 0;
      ops.push((batch) =>
        batch.update(pDoc.ref, {
          status: 'refunded',
          verifiedBy: params.actorUid,
          verifiedAt: serverTimestamp(),
        }),
      );
      ops.push((batch) =>
        batch.set(doc(db, 'paymentEvents', generateOpaqueId('evt')), {
          paymentId: pDoc.id,
          subscriptionId: pay.subscriptionId,
          externalEventId: `${pay.externalRef}_acct_suspended`,
          eventType: 'subscription_refunded',
          actorUid: params.actorUid,
          createdAt: serverTimestamp(),
        }),
      );
    } else if (pay.status === 'pending') {
      ops.push((batch) =>
        batch.update(pDoc.ref, {
          status: 'rejected',
          verifiedBy: params.actorUid,
          verifiedAt: serverTimestamp(),
        }),
      );
      ops.push((batch) =>
        batch.set(doc(db, 'paymentEvents', generateOpaqueId('evt')), {
          paymentId: pDoc.id,
          subscriptionId: pay.subscriptionId,
          externalEventId: `${pay.externalRef}_acct_suspended_rej`,
          eventType: 'payment_rejected',
          actorUid: params.actorUid,
          createdAt: serverTimestamp(),
        }),
      );
    }
  }

  for (const eDoc of entSnap.docs) {
    const ent = eDoc.data() as Omit<EntitlementDoc, 'id'>;
    if (ent.status !== 'revoked') {
      ops.push((batch) =>
        batch.update(eDoc.ref, {
          status: 'revoked',
          grantedBy: params.actorUid,
        }),
      );
    }
  }

  for (const dDoc of devSnap.docs) {
    const dev = dDoc.data() as Omit<RegisteredDevice, 'id'>;
    if (dev.status !== 'revoked') {
      ops.push((batch) =>
        batch.update(dDoc.ref, {
          status: 'revoked',
          revokedReason: 'Account deactivated by admin',
          lastActivityAt: serverTimestamp(),
        }),
      );
    }
  }

  if (sessSnap.exists()) {
    ops.push((batch) =>
      batch.update(doc(db, 'activeSessions', uid), {
        status: 'revoked',
        switchCountWindow: 0,
        lastActivityAt: serverTimestamp(),
        activeDeviceId: 'suspended',
      }),
    );
  }

  const cleanReason = (params.reason || 'Deactivated by admin').trim();
  ops.push((batch) =>
    batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'account.suspend_and_refund',
      targetCollection: 'users',
      targetId: uid,
      note: `Suspended ${params.targetUser.email} (${cleanReason}) · Removed ${refundedAmountEgp} EGP`.slice(0, 390),
      createdAt: serverTimestamp(),
    }),
  );

  try {
    await commitBatchOps(ops, 250);
    return { refundedAmountEgp };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

/**
 * Super Admin-only: Permanently deletes a user profile and all associated
 * subscriptions, payments, entitlements, devices, sessions, progress, and logs.
 */
export async function adminDeleteAccount(params: {
  actorUid: string;
  actorEmail: string;
  targetUser: UserProfile;
}): Promise<{ removedAmountEgp: number }> {
  const uid = params.targetUser.uid;
  if (
    uid === params.actorUid ||
    params.targetUser.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()
  ) {
    throw new Error('Cannot delete the platform owner account.');
  }

  const [
    subSnap,
    paySnap,
    entSnap,
    devSnap,
    dtrSnap,
    loginSnap,
    secSnap,
    progSnap,
    attSnap,
    roleSnap,
    sessSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'subscriptions'), where('userId', '==', uid), limit(200))),
    getDocs(query(collection(db, 'payments'), where('userId', '==', uid), limit(200))),
    getDocs(query(collection(db, 'entitlements'), where('userId', '==', uid), limit(20))),
    getDocs(query(collection(db, 'registeredDevices'), where('userId', '==', uid), limit(50))),
    getDocs(query(collection(db, 'deviceTransferRequests'), where('userId', '==', uid), limit(50))),
    getDocs(query(collection(db, 'loginEvents'), where('userId', '==', uid), limit(200))),
    getDocs(query(collection(db, 'securityEvents'), where('userId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'studentPlanProgress'), where('userId', '==', uid), limit(500))),
    getDocs(query(collection(db, 'studentAttempts'), where('userId', '==', uid), limit(200))),
    getDoc(doc(db, 'userRoles', uid)),
    getDoc(doc(db, 'activeSessions', uid)),
  ]);

  const ops: BatchOp[] = [];
  let removedAmountEgp = 0;

  for (const pDoc of paySnap.docs) {
    const pay = pDoc.data() as Omit<PaymentDoc, 'id'>;
    if (pay.status === 'verified') {
      removedAmountEgp += Number(pay.amountEgp) || 0;
    }
    ops.push((batch) => batch.delete(pDoc.ref));
  }
  for (const sDoc of subSnap.docs) ops.push((batch) => batch.delete(sDoc.ref));
  for (const eDoc of entSnap.docs) ops.push((batch) => batch.delete(eDoc.ref));
  for (const dDoc of devSnap.docs) ops.push((batch) => batch.delete(dDoc.ref));
  for (const dtrDoc of dtrSnap.docs) ops.push((batch) => batch.delete(dtrDoc.ref));
  for (const lDoc of loginSnap.docs) ops.push((batch) => batch.delete(lDoc.ref));
  for (const secDoc of secSnap.docs) ops.push((batch) => batch.delete(secDoc.ref));
  for (const prDoc of progSnap.docs) ops.push((batch) => batch.delete(prDoc.ref));
  for (const atDoc of attSnap.docs) ops.push((batch) => batch.delete(atDoc.ref));

  if (roleSnap.exists()) {
    ops.push((batch) => batch.delete(doc(db, 'userRoles', uid)));
  }
  if (sessSnap.exists()) {
    ops.push((batch) => batch.delete(doc(db, 'activeSessions', uid)));
  }
  ops.push((batch) => batch.delete(doc(db, 'users', uid)));

  ops.push((batch) =>
    batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'account.delete_permanently',
      targetCollection: 'users',
      targetId: uid,
      note: `Permanently deleted ${params.targetUser.email} and all records (removed ${removedAmountEgp} EGP)`.slice(0, 390),
      createdAt: serverTimestamp(),
    }),
  );

  try {
    await commitBatchOps(ops, 250);
    return { removedAmountEgp };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

/**
 * Super Admin-only: Grants complimentary (0 EGP) active subscription(s) for
 * specific chosen product(s)/module(s) and corresponding active entitlements.
 * When refundPriorPayments is enabled (default), any prior verified payments and
 * paid subscriptions of that user are refunded and removed from revenue totals.
 */
export async function adminGrantComplimentarySubscription(params: {
  actorUid: string;
  actorEmail: string;
  targetUser: { uid: string; email: string; displayName: string };
  product?: Product;
  products?: Product[];
  durationDays: number;
  note?: string;
  refundPriorPayments?: boolean;
}): Promise<{ subscriptionIds: string[]; refundedAmountEgp: number }> {
  const rawList =
    params.products && params.products.length > 0
      ? params.products
      : params.product
        ? [params.product]
        : [];
  const selectedProducts = Array.from(new Map(rawList.map((p) => [p.id, p])).values());
  if (selectedProducts.length === 0) {
    throw new Error('Please select at least one specific plan or module to activate.');
  }

  const uid = params.targetUser.uid;
  const shouldRefundPrior = params.refundPriorPayments !== false;
  const nowMs = Date.now();
  const nowTs = Timestamp.fromMillis(nowMs);
  const selectedIds = new Set(selectedProducts.map((p) => p.id));

  const [subSnap, paySnap, entSnap] = await Promise.all([
    getDocs(query(collection(db, 'subscriptions'), where('userId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'payments'), where('userId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'entitlements'), where('userId', '==', uid), limit(20))),
  ]);

  const ops: BatchOp[] = [];
  let refundedAmountEgp = 0;
  const invalidatedSubIds = new Set<string>();
  const survivingFreeActiveSubs: SubscriptionDoc[] = [];

  if (shouldRefundPrior) {
    for (const pDoc of paySnap.docs) {
      const pay = pDoc.data() as Omit<PaymentDoc, 'id'>;
      if (pay.status === 'verified' || pay.status === 'pending') {
        const isPending = pay.status === 'pending';
        if (!isPending) {
          refundedAmountEgp += Number(pay.amountEgp) || 0;
        }
        ops.push((batch) =>
          batch.update(pDoc.ref, {
            status: isPending ? 'rejected' : 'refunded',
            verifiedBy: params.actorUid,
            verifiedAt: serverTimestamp(),
          }),
        );
        ops.push((batch) =>
          batch.set(doc(db, 'paymentEvents', generateOpaqueId('evt')), {
            paymentId: pDoc.id,
            subscriptionId: pay.subscriptionId,
            externalEventId: `${pay.externalRef}_free_conv_${nowMs}`,
            eventType: isPending ? 'payment_rejected' : 'subscription_refunded',
            actorUid: params.actorUid,
            createdAt: serverTimestamp(),
          }),
        );
      }
    }
  }

  for (const sDoc of subSnap.docs) {
    const sub = { id: sDoc.id, ...(sDoc.data() as Omit<SubscriptionDoc, 'id'>) };
    const isPaidOrPending = Number(sub.priceEgp) > 0 || sub.status === 'pending';
    const isSameFreeDuplicate =
      Number(sub.priceEgp) === 0 && sub.status === 'active' && selectedIds.has(sub.productId);

    if (shouldRefundPrior && isPaidOrPending && sub.status !== 'refunded' && sub.status !== 'cancelled') {
      const isPending = sub.status === 'pending' || sub.paymentStatus === 'pending_verification';
      ops.push((batch) =>
        batch.update(sDoc.ref, {
          status: isPending ? 'cancelled' : 'refunded',
          paymentStatus: isPending ? 'rejected' : 'refunded',
        }),
      );
      invalidatedSubIds.add(sDoc.id);
    } else if (isSameFreeDuplicate) {
      ops.push((batch) =>
        batch.update(sDoc.ref, {
          status: 'refunded',
          paymentStatus: 'refunded',
        }),
      );
      invalidatedSubIds.add(sDoc.id);
    } else if (sub.status === 'active' && isAccessWindowOpen(sub.expiresAt, nowMs)) {
      survivingFreeActiveSubs.push(sub);
    }
  }

  const subscriptionIds: string[] = [];
  const newFeatureOwners = new Map<FeatureKey, { subId: string; expiresTs: Timestamp }>();

  for (const prod of selectedProducts) {
    const safeDays = Math.max(1, Math.min(3650, Math.round(params.durationDays || prod.durationDays || 180)));
    const expiresTs = Timestamp.fromMillis(nowMs + safeDays * 86_400_000);
    const subId = generateOpaqueId('sub');
    const txRef = `OWNER-FREE-${subId.slice(-8).toUpperCase()}`;
    subscriptionIds.push(subId);

    ops.push((batch) =>
      batch.set(doc(db, 'subscriptions', subId), {
        userId: uid,
        userEmail: params.targetUser.email.slice(0, 160),
        userName: (params.targetUser.displayName || params.targetUser.email).slice(0, 120),
        productId: prod.id,
        productCode: prod.code,
        priceEgp: 0,
        status: 'active',
        paymentStatus: 'paid',
        transactionRef: txRef,
        createdAt: serverTimestamp(),
        activatedAt: nowTs,
        expiresAt: expiresTs,
      }),
    );

    for (const fk of computeEntitlementGrants(prod.code)) {
      newFeatureOwners.set(fk, { subId, expiresTs });
    }
  }

  const existingEntByKey = new Map<string, Omit<EntitlementDoc, 'id'>>();
  for (const eDoc of entSnap.docs) {
    const data = eDoc.data() as Omit<EntitlementDoc, 'id'>;
    existingEntByKey.set(data.featureKey, data);
  }

  for (const featureKey of ['planner', 'question_bank'] as FeatureKey[]) {
    const entId = buildEntitlementId(uid, featureKey);
    const grantedOwner = newFeatureOwners.get(featureKey);
    if (grantedOwner) {
      ops.push((batch) =>
        batch.set(doc(db, 'entitlements', entId), {
          userId: uid,
          subscriptionId: grantedOwner.subId,
          featureKey,
          status: 'active',
          validFrom: nowTs,
          validUntil: grantedOwner.expiresTs,
          grantedBy: params.actorUid,
        }),
      );
      continue;
    }

    const prevEnt = existingEntByKey.get(featureKey);
    if (prevEnt && prevEnt.status === 'active' && invalidatedSubIds.has(prevEnt.subscriptionId)) {
      const fallbackSub = survivingFreeActiveSubs.find((s) =>
        computeEntitlementGrants(s.productCode).includes(featureKey),
      );
      if (fallbackSub && fallbackSub.expiresAt) {
        ops.push((batch) =>
          batch.update(doc(db, 'entitlements', entId), {
            subscriptionId: fallbackSub.id,
            validUntil: fallbackSub.expiresAt,
            grantedBy: params.actorUid,
          }),
        );
      } else {
        ops.push((batch) =>
          batch.update(doc(db, 'entitlements', entId), {
            status: 'revoked',
            grantedBy: params.actorUid,
          }),
        );
      }
    }
  }

  const cleanNote = (params.note || '').trim();
  const productCodesLabel = selectedProducts.map((p) => p.id).join(', ');
  ops.push((batch) =>
    batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'subscription.grant_complimentary',
      targetCollection: 'subscriptions',
      targetId: subscriptionIds[0],
      note: `Granted complimentary 0 EGP [${productCodesLabel}] (${params.durationDays}d) to ${params.targetUser.email}${refundedAmountEgp > 0 ? ` · Refunded ${refundedAmountEgp} EGP prior paid` : ''}${cleanNote ? ` · ${cleanNote}` : ''}`.slice(0, 390),
      createdAt: serverTimestamp(),
    }),
  );

  try {
    await commitBatchOps(ops, 250);
    return { subscriptionIds, refundedAmountEgp };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscriptions/${subscriptionIds[0]}`);
  }
}

/**
 * Super Admin-only: Converts a pending checkout order (e.g. from a friend) into a
 * 0 EGP complimentary subscription, removing the unpaid checkout record and refunding
 * any prior verified payments so zero paid/phantom revenue remains.
 */
export async function adminApprovePendingAsComplimentary(params: {
  actorUid: string;
  actorEmail: string;
  payment: PaymentDoc;
  subscription: SubscriptionDoc;
  durationDays?: number;
  note?: string;
}): Promise<{ subscriptionId: string; refundedAmountEgp: number }> {
  if (
    params.payment.subscriptionId !== params.subscription.id ||
    params.payment.userId !== params.subscription.userId
  ) {
    throw new Error('Payment record does not match the selected subscription.');
  }

  let durationDays = params.durationDays;
  if (!durationDays) {
    try {
      const productSnap = await getDoc(doc(db, 'products', params.subscription.productId));
      const product = productSnap.exists() ? (productSnap.data() as Product) : null;
      durationDays = product?.durationDays;
    } catch {
      durationDays = undefined;
    }
  }
  const uid = params.subscription.userId;
  const safeDays = Math.max(1, Math.min(3650, Math.round(durationDays ?? 180)));
  const nowMs = Date.now();
  const nowTs = Timestamp.fromMillis(nowMs);
  const expiresTs = Timestamp.fromMillis(nowMs + safeDays * 86_400_000);
  const grants = computeEntitlementGrants(params.subscription.productCode);
  const newSubId = generateOpaqueId('sub');
  const txRef = `OWNER-FREE-${newSubId.slice(-8).toUpperCase()}`;

  const [subSnap, paySnap, entSnap] = await Promise.all([
    getDocs(query(collection(db, 'subscriptions'), where('userId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'payments'), where('userId', '==', uid), limit(100))),
    getDocs(query(collection(db, 'entitlements'), where('userId', '==', uid), limit(20))),
  ]);

  const ops: BatchOp[] = [];
  let refundedAmountEgp = 0;
  const invalidatedSubIds = new Set<string>([params.subscription.id]);
  const survivingFreeActiveSubs: SubscriptionDoc[] = [];

  ops.push((batch) => batch.delete(doc(db, 'payments', params.payment.id)));
  ops.push((batch) => batch.delete(doc(db, 'subscriptions', params.subscription.id)));

  for (const pDoc of paySnap.docs) {
    if (pDoc.id === params.payment.id) continue;
    const pay = pDoc.data() as Omit<PaymentDoc, 'id'>;
    if (pay.status === 'verified') {
      refundedAmountEgp += Number(pay.amountEgp) || 0;
      ops.push((batch) =>
        batch.update(pDoc.ref, {
          status: 'refunded',
          verifiedBy: params.actorUid,
          verifiedAt: serverTimestamp(),
        }),
      );
      ops.push((batch) =>
        batch.set(doc(db, 'paymentEvents', generateOpaqueId('evt')), {
          paymentId: pDoc.id,
          subscriptionId: pay.subscriptionId,
          externalEventId: `${pay.externalRef}_pending_free_refund_${nowMs}`,
          eventType: 'subscription_refunded',
          actorUid: params.actorUid,
          createdAt: serverTimestamp(),
        }),
      );
    }
  }

  for (const sDoc of subSnap.docs) {
    if (sDoc.id === params.subscription.id) continue;
    const sub = { id: sDoc.id, ...(sDoc.data() as Omit<SubscriptionDoc, 'id'>) };
    if (Number(sub.priceEgp) > 0 && sub.status !== 'refunded' && sub.status !== 'cancelled') {
      ops.push((batch) =>
        batch.update(sDoc.ref, {
          status: 'refunded',
          paymentStatus: 'refunded',
        }),
      );
      invalidatedSubIds.add(sDoc.id);
    } else if (sub.status === 'active' && isAccessWindowOpen(sub.expiresAt, nowMs)) {
      survivingFreeActiveSubs.push(sub);
    }
  }

  ops.push((batch) =>
    batch.set(doc(db, 'subscriptions', newSubId), {
      userId: uid,
      userEmail: params.subscription.userEmail.slice(0, 160),
      userName: (params.subscription.userName || params.subscription.userEmail).slice(0, 120),
      productId: params.subscription.productId,
      productCode: params.subscription.productCode,
      priceEgp: 0,
      status: 'active',
      paymentStatus: 'paid',
      transactionRef: txRef,
      createdAt: serverTimestamp(),
      activatedAt: nowTs,
      expiresAt: expiresTs,
    }),
  );

  const existingEntByKey = new Map<string, Omit<EntitlementDoc, 'id'>>();
  for (const eDoc of entSnap.docs) {
    const data = eDoc.data() as Omit<EntitlementDoc, 'id'>;
    existingEntByKey.set(data.featureKey, data);
  }

  for (const featureKey of ['planner', 'question_bank'] as FeatureKey[]) {
    const entId = buildEntitlementId(uid, featureKey);
    if (grants.includes(featureKey)) {
      ops.push((batch) =>
        batch.set(doc(db, 'entitlements', entId), {
          userId: uid,
          subscriptionId: newSubId,
          featureKey,
          status: 'active',
          validFrom: nowTs,
          validUntil: expiresTs,
          grantedBy: params.actorUid,
        }),
      );
      continue;
    }

    const prevEnt = existingEntByKey.get(featureKey);
    if (prevEnt && prevEnt.status === 'active' && invalidatedSubIds.has(prevEnt.subscriptionId)) {
      const fallbackSub = survivingFreeActiveSubs.find((s) =>
        computeEntitlementGrants(s.productCode).includes(featureKey),
      );
      if (fallbackSub && fallbackSub.expiresAt) {
        ops.push((batch) =>
          batch.update(doc(db, 'entitlements', entId), {
            subscriptionId: fallbackSub.id,
            validUntil: fallbackSub.expiresAt,
            grantedBy: params.actorUid,
          }),
        );
      } else {
        ops.push((batch) =>
          batch.update(doc(db, 'entitlements', entId), {
            status: 'revoked',
            grantedBy: params.actorUid,
          }),
        );
      }
    }
  }

  const cleanNote = (params.note || '').trim();
  ops.push((batch) =>
    batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'subscription.convert_pending_complimentary',
      targetCollection: 'subscriptions',
      targetId: newSubId,
      note: `Converted pending ref ${params.payment.externalRef} to 0 EGP free access (${params.subscription.productCode}, ${safeDays}d) for ${params.subscription.userEmail}${refundedAmountEgp > 0 ? ` · Refunded ${refundedAmountEgp} EGP prior paid` : ''}${cleanNote ? ` · ${cleanNote}` : ''}`.slice(0, 390),
      createdAt: serverTimestamp(),
    }),
  );

  try {
    await commitBatchOps(ops, 250);
    return { subscriptionId: newSubId, refundedAmountEgp };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscriptions/${newSubId}`);
  }
}

/**
 * Platform/Super Admin: Independently revokes or restores a specific feature
 * entitlement ('planner' or 'question_bank') for a student without touching revenue
 * or affecting their other features.
 */
export async function adminSetFeatureAccess(params: {
  actorUid: string;
  actorEmail: string;
  targetUser: { uid: string; email: string };
  featureKey: FeatureKey;
  status: 'active' | 'revoked';
  fallbackDurationDays?: number;
}): Promise<void> {
  const entId = buildEntitlementId(params.targetUser.uid, params.featureKey);
  const entRef = doc(db, 'entitlements', entId);
  const existingSnap = await getDoc(entRef);
  const existing = existingSnap.exists() ? (existingSnap.data() as Omit<EntitlementDoc, 'id'>) : null;

  const nowMs = Date.now();
  const safeDays = Math.max(1, Math.min(3650, Math.round(params.fallbackDurationDays ?? 180)));

  // Look up active subscriptions covering this feature if we need a valid subscriptionId/expiry.
  let matchingActiveSub: SubscriptionDoc | null = null;
  if (params.status === 'active') {
    const subSnap = await getDocs(
      query(collection(db, 'subscriptions'), where('userId', '==', params.targetUser.uid), limit(50)),
    );
    matchingActiveSub =
      subSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionDoc, 'id'>) }))
        .find(
          (s) =>
            s.status === 'active' &&
            isAccessWindowOpen(s.expiresAt, nowMs) &&
            computeEntitlementGrants(s.productCode).includes(params.featureKey),
        ) ?? null;
  }

  const batch = writeBatch(db);
  if (params.status === 'revoked') {
    const validFrom =
      existing?.validFrom && existing.validFrom instanceof Timestamp
        ? existing.validFrom
        : Timestamp.fromMillis(nowMs);
    const validUntil =
      existing?.validUntil && existing.validUntil instanceof Timestamp
        ? existing.validUntil
        : Timestamp.fromMillis(nowMs);

    batch.set(entRef, {
      userId: params.targetUser.uid,
      subscriptionId: existing?.subscriptionId || 'manual_revoke',
      featureKey: params.featureKey,
      status: 'revoked',
      validFrom,
      validUntil,
      grantedBy: params.actorUid,
    });
  } else {
    const existingUntilMs = existing?.validUntil ? toMillis(existing.validUntil) : null;
    const subUntilMs = matchingActiveSub?.expiresAt ? toMillis(matchingActiveSub.expiresAt) : null;
    const nextUntilMs =
      subUntilMs && subUntilMs > nowMs
        ? subUntilMs
        : existingUntilMs && existingUntilMs > nowMs
          ? existingUntilMs
          : nowMs + safeDays * 86_400_000;

    batch.set(entRef, {
      userId: params.targetUser.uid,
      subscriptionId: matchingActiveSub?.id || existing?.subscriptionId || 'owner_manual',
      featureKey: params.featureKey,
      status: 'active',
      validFrom:
        existing?.validFrom && existing.validFrom instanceof Timestamp
          ? existing.validFrom
          : Timestamp.fromMillis(nowMs),
      validUntil: Timestamp.fromMillis(nextUntilMs),
      grantedBy: params.actorUid,
    });
  }

  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: `entitlement.${params.status === 'revoked' ? 'revoke' : 'restore'}`,
    targetCollection: 'entitlements',
    targetId: entId,
    note: `${params.status === 'revoked' ? 'Revoked' : 'Restored'} ${params.featureKey} access for ${params.targetUser.email}`.slice(0, 390),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `entitlements/${entId}`);
  }
}

export async function adminResetUserDevices(params: {
  actorUid: string;
  actorEmail: string;
  targetUserId: string;
  reason: string;
}): Promise<void> {
  const devSnap = await getDocs(
    query(collection(db, 'registeredDevices'), where('userId', '==', params.targetUserId), limit(20)),
  );
  const batch = writeBatch(db);
  for (const d of devSnap.docs) {
    batch.update(doc(db, 'registeredDevices', d.id), {
      status: 'revoked',
      revokedReason: `Admin reset: ${params.reason}`.slice(0, 190),
      lastActivityAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'activeSessions', params.targetUserId), {
    userId: params.targetUserId,
    activeDeviceId: 'reset',
    sessionShortId: 'reset',
    switchCountWindow: 0,
    lastActivityAt: serverTimestamp(),
    status: 'revoked',
  });
  batch.set(doc(db, 'securityEvents', generateOpaqueId('sec')), {
    userId: params.targetUserId,
    eventType: 'device_reset_by_admin',
    severity: 'low',
    summary: `Devices reset by ${params.actorEmail}: ${params.reason}`.slice(0, 290),
    resolved: true,
    resolvedBy: params.actorUid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'device.reset_all',
    targetCollection: 'activeSessions',
    targetId: params.targetUserId,
    note: params.reason.slice(0, 380),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `activeSessions/${params.targetUserId}`);
  }
}

export async function adminResolveSecurityEvent(
  actorUid: string,
  eventId: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'securityEvents', eventId), {
      resolved: true,
      resolvedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `securityEvents/${eventId}`);
  }
}

export async function adminSaveSecurityPolicy(
  actorUid: string,
  actorEmail: string,
  policy: Omit<SecurityPolicy, 'updatedBy' | 'updatedAt'>,
): Promise<void> {
  // Single-device policy applies to all non-owner accounts; multi-device is reserved for the owner account only.
  const enforcedPolicy = {
    ...policy,
    maxActiveDevices: 1,
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'securityPolicy', 'default'), {
    ...enforcedPolicy,
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid,
    actorEmail,
    action: 'security_policy.update',
    targetCollection: 'securityPolicy',
    targetId: 'default',
    note: `Max devices: 1 (owner exempt), Switches: ${enforcedPolicy.maxSwitchesPerWindow}/${enforcedPolicy.cooldownWindowDays}d`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'securityPolicy/default');
  }
}

export async function adminCreateFullPlan(params: {
  actorUid: string;
  actorEmail: string;
  facultyId: string;
  newFaculty?: {
    universityName: string;
    nameEn: string;
    nameAr: string;
    code: string;
  };
  yearNumber: number;
  semesterLabelEn: string;
  semesterLabelAr: string;
  titleEn: string;
  titleAr: string;
  subjectNames: string[];
  examDate: string;
  priceEgp?: number;
}): Promise<string> {
  const palette = ['#0f3d5e', '#0d7377', '#1d4ed8', '#4338ca', '#047857', '#b45309'];
  const slug = generateOpaqueId('pl').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18);
  const facultyId = params.newFaculty
    ? `fac_${slug.slice(0, 12)}`
    : params.facultyId;
  const cohortId = `coh_${slug}`;
  const planId = `plan_${slug}`;
  const productId = `prod_${planId}`;
  const safePrice = Math.max(0, Math.round(params.priceEgp ?? 50));
  const todayIso = new Date().toISOString().slice(0, 10);

  const cleanedSubjects = params.subjectNames
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 12);
  const finalSubjects = cleanedSubjects.length > 0 ? cleanedSubjects : ['Core Subject'];

  const batch = writeBatch(db);
  if (params.newFaculty) {
    batch.set(doc(db, 'faculties', facultyId), {
      code: params.newFaculty.code.trim().toUpperCase().slice(0, 36) || 'CUSTOM',
      universityName: params.newFaculty.universityName.trim().slice(0, 110),
      nameEn: params.newFaculty.nameEn.trim().slice(0, 110),
      nameAr: params.newFaculty.nameAr.trim().slice(0, 110),
      isActive: true,
    });
  }
  batch.set(doc(db, 'cohorts', cohortId), {
    facultyId,
    yearNumber: Math.max(1, Math.min(7, Math.round(params.yearNumber || 1))),
    labelEn: params.titleEn.trim().slice(0, 95),
    labelAr: params.titleAr.trim().slice(0, 95),
    semesterLabelEn: params.semesterLabelEn.trim().slice(0, 95) || 'Term 1',
    semesterLabelAr: params.semesterLabelAr.trim().slice(0, 95) || 'الفصل الدراسي الأول',
    isActive: true,
  });

  const dayId = `day_${slug}_1`;
  batch.set(doc(db, 'planDays', dayId), {
    planId,
    studyDate: todayIso,
    labelEn: 'Day 1 — Catch-Up & Core Start',
    labelAr: 'اليوم 1 — بداية لم المتراكم والمنهج',
    isExamDay: false,
  });

  finalSubjects.forEach((subj, idx) => {
    const modId = `mod_${slug}_${idx + 1}`;
    const code = `SUB-${idx + 1}`;
    batch.set(doc(db, 'modules', modId), {
      facultyId,
      cohortId,
      code,
      nameEn: subj.slice(0, 115),
      nameAr: subj.slice(0, 115),
      accentColor: palette[idx % palette.length],
      examDate: params.examDate || todayIso,
      sortOrder: 100 + idx,
    });
    batch.set(doc(db, 'planTasks', `task_${slug}_${idx + 1}`), {
      planId,
      planDayId: dayId,
      moduleId: modId,
      stableTaskKey: `v1_${slug}_m${idx + 1}`,
      studyDate: todayIso,
      titleEn: `Start backlog & core review: ${subj}`.slice(0, 190),
      titleAr: `مراجعة وبداية لم المتراكم: ${subj}`.slice(0, 190),
      taskType: 'review',
      estimatedMinutes: 60,
      versionIntroduced: 1,
      isArchived: false,
    });
  });

  batch.set(doc(db, 'academicPlans', planId), {
    facultyId,
    cohortId,
    titleEn: params.titleEn.trim().slice(0, 150),
    titleAr: params.titleAr.trim().slice(0, 150),
    versionNumber: 1,
    status: 'published',
    publishedBy: params.actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'planVersions', `${planId}_v1`), {
    planId,
    versionNumber: 1,
    changelogNote: `Created official plan with ${finalSubjects.length} subjects.`,
    publishedBy: params.actorUid,
    taskCount: finalSubjects.length,
    publishedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'products', productId), {
    code: 'academic_planner',
    planId,
    nameEn: params.titleEn.trim().slice(0, 95),
    nameAr: params.titleAr.trim().slice(0, 95),
    descriptionEn: `Dedicated study plan package covering ${finalSubjects.slice(0, 5).join(', ')}.`.slice(0, 480),
    descriptionAr: `باقة مستقلة للخطة الدراسية وتشمل: ${finalSubjects.slice(0, 5).join('، ')}.`.slice(0, 480),
    priceEgp: safePrice,
    durationDays: 180,
    grantsPlanner: true,
    grantsQBank: false,
    isActive: true,
  });
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'plan.create_full',
    targetCollection: 'academicPlans',
    targetId: planId,
    note: `Created plan ${params.titleEn.slice(0, 80)} & package (${safePrice} EGP) under ${facultyId}`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return planId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `academicPlans/${planId}`);
  }
}

export async function adminPublishPlanVersion(params: {
  actorUid: string;
  actorEmail: string;
  planId: string;
  currentVersion: number;
  changelogNote: string;
  newTaskTitleEn: string;
  newTaskTitleAr: string;
  moduleId: string;
  studyDate: string;
  estimatedMinutes: number;
}): Promise<number> {
  const nextVersion = params.currentVersion + 1;
  const taskId = generateOpaqueId('task');
  const stableKey = `v${nextVersion}_${generateOpaqueId('k').slice(0, 14)}`;
  const fallbackDayByPlan: Record<string, string> = {
    plan_y2_s1: 'arish_d01',
    plan_prep3_t1: 'g9ar_d0',
    plan_prep3_t2: 'p3t2_d1',
    plan_prep3_lang_t1: 'g9lang_d0',
    plan_prep3_lang_t2: 'p3lt2_d1',
    plan_sec3_final: 'sec_d2',
    plan_sec3_lang_final: 'secl_d2',
  };
  let planDayId = fallbackDayByPlan[params.planId];
  let needsNewDay = false;
  if (!planDayId) {
    const existingDays = await getDocs(
      query(collection(db, 'planDays'), where('planId', '==', params.planId), limit(5)),
    );
    const matching = existingDays.docs.find((d) => d.data()?.studyDate === params.studyDate);
    if (matching) {
      planDayId = matching.id;
    } else if (existingDays.docs.length > 0) {
      planDayId = existingDays.docs[0].id;
    } else {
      planDayId = `day_${generateOpaqueId('d').slice(0, 12)}`;
      needsNewDay = true;
    }
  }
  const batch = writeBatch(db);

  if (needsNewDay) {
    batch.set(doc(db, 'planDays', planDayId), {
      planId: params.planId,
      studyDate: params.studyDate,
      labelEn: `Update v${nextVersion}`,
      labelAr: `تحديث v${nextVersion}`,
      isExamDay: false,
      moduleId: params.moduleId,
    });
  }

  batch.set(doc(db, 'planTasks', taskId), {
    planId: params.planId,
    planDayId,
    moduleId: params.moduleId,
    stableTaskKey: stableKey,
    studyDate: params.studyDate,
    titleEn: params.newTaskTitleEn.slice(0, 190),
    titleAr: params.newTaskTitleAr.slice(0, 190),
    taskType: 'review',
    estimatedMinutes: Math.max(5, Math.min(600, params.estimatedMinutes)),
    versionIntroduced: nextVersion,
    isArchived: false,
  });
  batch.update(doc(db, 'academicPlans', params.planId), {
    versionNumber: nextVersion,
    publishedBy: params.actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'planVersions', `${params.planId}_v${nextVersion}`), {
    planId: params.planId,
    versionNumber: nextVersion,
    changelogNote: params.changelogNote.slice(0, 390),
    publishedBy: params.actorUid,
    taskCount: nextVersion + SEED_PLAN_TASKS.length,
    publishedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'plan.publish_version',
    targetCollection: 'academicPlans',
    targetId: params.planId,
    note: `Published v${nextVersion}: ${params.changelogNote.slice(0, 300)}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return nextVersion;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `academicPlans/${params.planId}`);
  }
}

export async function adminCreateQuestion(params: {
  actorUid: string;
  actorEmail: string;
  moduleId: string;
  topicEn: string;
  topicAr: string;
  difficulty: 'easy' | 'medium' | 'hard';
  stemEn: string;
  stemAr: string;
  options: Array<{ id: string; label: string; textEn: string; textAr: string }>;
  correctOptionId: string;
  explanationEn: string;
  explanationAr: string;
  referenceNote?: string;
}): Promise<string> {
  const qid = generateOpaqueId('q');
  const batch = writeBatch(db);
  batch.set(doc(db, 'questions', qid), {
    facultyId: 'arish_medicine',
    cohortId: 'med_y2_s1',
    moduleId: params.moduleId,
    topicEn: params.topicEn.slice(0, 115),
    topicAr: params.topicAr.slice(0, 115),
    questionType: 'mcq_single',
    difficulty: params.difficulty,
    stemEn: params.stemEn.slice(0, 1180),
    stemAr: params.stemAr.slice(0, 1180),
    options: params.options.slice(0, 5),
    status: 'published',
    createdBy: params.actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'questionExplanations', qid), {
    questionId: qid,
    correctOptionId: params.correctOptionId,
    explanationEn: params.explanationEn.slice(0, 1550),
    explanationAr: params.explanationAr.slice(0, 1550),
    ...(params.referenceNote ? { referenceNote: params.referenceNote.slice(0, 230) } : {}),
    updatedBy: params.actorUid,
  });
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'question.create',
    targetCollection: 'questions',
    targetId: qid,
    note: `Added MCQ under ${params.moduleId} / ${params.topicEn}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return qid;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `questions/${qid}`);
  }
}

export async function adminAssignUserRole(params: {
  actorUid: string;
  actorEmail: string;
  targetUid: string;
  targetEmail: string;
  role: UserRoleCode;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'userRoles', params.targetUid), {
    uid: params.targetUid,
    email: params.targetEmail,
    role: params.role,
    assignedBy: params.actorUid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'role.assign',
    targetCollection: 'userRoles',
    targetId: params.targetUid,
    note: `Assigned ${params.role} to ${params.targetEmail}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `userRoles/${params.targetUid}`);
  }
}

export async function adminUpdateProductPricing(params: {
  actorUid: string;
  actorEmail: string;
  product: Product;
  priceEgp: number;
  compareAtEgp?: number;
  durationDays: number;
  isActive: boolean;
}): Promise<void> {
  const safePrice = Math.max(0, Math.round(params.priceEgp));
  const safeDuration = Math.max(1, Math.min(3650, Math.round(params.durationDays)));
  const cleanCompare =
    typeof params.compareAtEgp === 'number' && params.compareAtEgp > 0
      ? Math.round(params.compareAtEgp)
      : undefined;

  const payload: Record<string, unknown> = {
    code: params.product.code,
    ...(params.product.planId ? { planId: params.product.planId } : {}),
    ...(params.product.moduleIds && params.product.moduleIds.length > 0
      ? { moduleIds: params.product.moduleIds }
      : {}),
    nameEn: params.product.nameEn,
    nameAr: params.product.nameAr,
    descriptionEn: params.product.descriptionEn,
    descriptionAr: params.product.descriptionAr,
    priceEgp: safePrice,
    durationDays: safeDuration,
    grantsPlanner: params.product.grantsPlanner,
    grantsQBank: params.product.grantsQBank,
    isActive: params.isActive,
  };
  if (cleanCompare !== undefined) {
    payload.compareAtEgp = cleanCompare;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'products', params.product.id), payload);
  batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: 'product.update_pricing',
    targetCollection: 'products',
    targetId: params.product.id,
    note: `Updated ${params.product.code} price to ${safePrice} EGP / ${safeDuration}d (active: ${params.isActive})`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${params.product.id}`);
  }
}

/**
 * Syncs the official 52-day Arish Medicine Year 2 Semester 1 study plan
 * (RES, BLL, CVS + Research 1.2) and updates Study Plan pricing to 50 EGP
 * (Bundle 410 EGP) in live Firestore without touching student progress records.
 */
export async function syncArishMedY2S1OfficialPlan(
  actorUid: string,
  actorEmail: string,
): Promise<{ dayCount: number; taskCount: number }> {
  const planId = ARISH_MED_Y2_S1_PLAN_META.id;
  try {
    const [planSnap, existingDaysSnap, existingTasksSnap] = await Promise.all([
      getDoc(doc(db, 'academicPlans', planId)),
      getDocs(query(collection(db, 'planDays'), where('planId', '==', planId), limit(120))),
      getDocs(query(collection(db, 'planTasks'), where('planId', '==', planId), limit(400))),
    ]);

    const currentVer = planSnap.exists()
      ? Number((planSnap.data() as AcademicPlan).versionNumber ?? 0)
      : 0;
    const nextVersion = Math.max(1, currentVer + 1);

    const newDayIds = new Set(ARISH_MED_Y2_S1_DAYS.map((d) => d.id));
    const newTaskIds = new Set(ARISH_MED_Y2_S1_TASKS.map((t) => t.id));

    const ops: BatchOp[] = [];

    // Remove obsolete placeholder days/tasks for plan_y2_s1 (studentPlanProgress stays intact)
    for (const d of existingDaysSnap.docs) {
      if (!newDayIds.has(d.id)) {
        ops.push((batch) => batch.delete(d.ref));
      }
    }
    for (const t of existingTasksSnap.docs) {
      if (!newTaskIds.has(t.id)) {
        ops.push((batch) => batch.delete(t.ref));
      }
    }

    // Upsert the 3 official Y2 S1 modules (RES, BLL, CVS)
    for (const m of ARISH_MED_Y2_S1_MODULES) {
      ops.push((batch) =>
        batch.set(doc(db, 'modules', m.id), {
          facultyId: m.facultyId,
          cohortId: m.cohortId,
          code: m.code,
          nameEn: m.nameEn,
          nameAr: m.nameAr,
          accentColor: m.accentColor,
          examDate: m.examDate,
          sortOrder: m.sortOrder,
        }),
      );
    }

    // Publish updated academicPlan header & version snapshot
    ops.push((batch) =>
      batch.set(doc(db, 'academicPlans', planId), {
        facultyId: ARISH_MED_Y2_S1_PLAN_META.facultyId,
        cohortId: ARISH_MED_Y2_S1_PLAN_META.cohortId,
        titleEn: ARISH_MED_Y2_S1_PLAN_META.titleEn,
        titleAr: ARISH_MED_Y2_S1_PLAN_META.titleAr,
        versionNumber: nextVersion,
        status: 'published',
        publishedBy: actorUid,
        updatedAt: serverTimestamp(),
      }),
    );

    ops.push((batch) =>
      batch.set(doc(db, 'planVersions', `${planId}_v${nextVersion}`), {
        planId,
        versionNumber: nextVersion,
        changelogNote: ARISH_MED_Y2_S1_PLAN_META.changelogNote,
        publishedBy: actorUid,
        taskCount: ARISH_MED_Y2_S1_TASKS.length,
        publishedAt: serverTimestamp(),
      }),
    );

    // Upsert all 52 days & 172 tasks
    for (const d of ARISH_MED_Y2_S1_DAYS) {
      ops.push((batch) => batch.set(doc(db, 'planDays', d.id), d));
    }
    for (const t of ARISH_MED_Y2_S1_TASKS) {
      ops.push((batch) =>
        batch.set(doc(db, 'planTasks', t.id), {
          ...t,
          versionIntroduced: nextVersion,
        }),
      );
    }

    // Sync Arish Med Y2 S1 dedicated package
    const arishProd = SEED_PRODUCTS.find((p) => p.id === 'prod_plan_y2_s1');
    if (arishProd) {
      ops.push((batch) =>
        batch.set(doc(db, 'products', arishProd.id), buildProductWritePayload(arishProd)),
      );
    }

    ops.push((batch) =>
      batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
        actorUid,
        actorEmail,
        action: 'plan.sync_arish_med_y2_s1',
        targetCollection: 'academicPlans',
        targetId: planId,
        note: `Published official Arish Medicine Y2 S1 plan v${nextVersion} (52 days, ${ARISH_MED_Y2_S1_TASKS.length} tasks) & synced dedicated package.`,
        createdAt: serverTimestamp(),
      }),
    );

    await commitBatchOps(ops, 250);
    return {
      dayCount: ARISH_MED_Y2_S1_DAYS.length,
      taskCount: ARISH_MED_Y2_S1_TASKS.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `academicPlans/${planId}`);
  }
}

/**
 * Syncs both official 25-day Grade 9 Term 1 study plans (General/Arabic & Languages)
 * into live Firestore without touching student progress records.
 */
export async function syncGrade9OfficialPlans(
  actorUid: string,
  actorEmail: string,
): Promise<{ arDays: number; langDays: number; totalTasks: number }> {
  try {
    const ops: BatchOp[] = [];

    // Ensure Grade 9 General & Languages faculties and cohorts exist
    const grade9Faculties = SEED_FACULTIES.filter(
      (f) => f.id === 'prep_stage_eg' || f.id === 'prep_stage_lang',
    );
    for (const f of grade9Faculties) {
      ops.push((batch) => batch.set(doc(db, 'faculties', f.id), f));
    }
    const grade9Cohorts = SEED_COHORTS.filter(
      (c) => c.id === 'prep3_t1' || c.id === 'prep3_lang_t1',
    );
    for (const c of grade9Cohorts) {
      ops.push((batch) => batch.set(doc(db, 'cohorts', c.id), c));
    }
    for (const p of SEED_PRODUCTS.filter(
      (prod) => prod.id === 'prod_plan_prep3_t1' || prod.id === 'prod_plan_prep3_lang_t1',
    )) {
      ops.push((batch) => batch.set(doc(db, 'products', p.id), buildProductWritePayload(p)));
    }

    for (const bundle of GRADE9_ALL_BUNDLES) {
      const planId = bundle.meta.id;
      const [planSnap, existingDaysSnap, existingTasksSnap] = await Promise.all([
        getDoc(doc(db, 'academicPlans', planId)),
        getDocs(query(collection(db, 'planDays'), where('planId', '==', planId), limit(120))),
        getDocs(query(collection(db, 'planTasks'), where('planId', '==', planId), limit(400))),
      ]);

      const currentVer = planSnap.exists()
        ? Number((planSnap.data() as AcademicPlan).versionNumber ?? 0)
        : 0;
      const nextVersion = Math.max(1, currentVer + 1);

      const newDayIds = new Set(bundle.days.map((d) => d.id));
      const newTaskIds = new Set(bundle.tasks.map((t) => t.id));

      for (const d of existingDaysSnap.docs) {
        if (!newDayIds.has(d.id)) {
          ops.push((batch) => batch.delete(d.ref));
        }
      }
      for (const t of existingTasksSnap.docs) {
        if (!newTaskIds.has(t.id)) {
          ops.push((batch) => batch.delete(t.ref));
        }
      }

      for (const m of bundle.modules) {
        ops.push((batch) =>
          batch.set(doc(db, 'modules', m.id), {
            facultyId: m.facultyId,
            cohortId: m.cohortId,
            code: m.code,
            nameEn: m.nameEn,
            nameAr: m.nameAr,
            accentColor: m.accentColor,
            examDate: m.examDate,
            sortOrder: m.sortOrder,
          }),
        );
      }

      ops.push((batch) =>
        batch.set(doc(db, 'academicPlans', planId), {
          facultyId: bundle.meta.facultyId,
          cohortId: bundle.meta.cohortId,
          titleEn: bundle.meta.titleEn,
          titleAr: bundle.meta.titleAr,
          versionNumber: nextVersion,
          status: 'published',
          publishedBy: actorUid,
          updatedAt: serverTimestamp(),
        }),
      );

      ops.push((batch) =>
        batch.set(doc(db, 'planVersions', `${planId}_v${nextVersion}`), {
          planId,
          versionNumber: nextVersion,
          changelogNote: bundle.meta.changelogNote,
          publishedBy: actorUid,
          taskCount: bundle.tasks.length,
          publishedAt: serverTimestamp(),
        }),
      );

      for (const d of bundle.days) {
        ops.push((batch) => batch.set(doc(db, 'planDays', d.id), d));
      }
      for (const t of bundle.tasks) {
        ops.push((batch) =>
          batch.set(doc(db, 'planTasks', t.id), {
            ...t,
            versionIntroduced: nextVersion,
          }),
        );
      }
    }

    const totalTasks = GRADE9_AR_BUNDLE.tasks.length + GRADE9_LANG_BUNDLE.tasks.length;
    ops.push((batch) =>
      batch.set(doc(db, 'auditLogs', generateOpaqueId('aud')), {
        actorUid,
        actorEmail,
        action: 'plan.sync_grade9_official',
        targetCollection: 'academicPlans',
        targetId: 'grade9_t1_ar_and_lang',
        note: `Published official Grade 9 Term 1 Arabic & Languages plans (25 days each, ${totalTasks} total tasks) at 50 EGP.`,
        createdAt: serverTimestamp(),
      }),
    );

    await commitBatchOps(ops, 250);
    return {
      arDays: GRADE9_AR_BUNDLE.days.length,
      langDays: GRADE9_LANG_BUNDLE.days.length,
      totalTasks,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'academicPlans/plan_prep3_t1');
  }
}



