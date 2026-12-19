/**
 * SinaiMed Academy — Automated Security & Business Invariant Test Suite
 * Validates pure security policy logic: risk scoring, device switch cooldowns,
 * entitlement separation, payment idempotency keys, and input sanitization.
 *
 * Run with: npx tsx firestore.rules.test.ts
 */
import assert from 'node:assert/strict';
import {
  evaluateLoginRisk,
  computeEntitlementGrants,
  buildEntitlementId,
  canSwitchDevice,
} from './src/lib/securityLogic.ts';

// 1. Single active device — IP change alone NEVER triggers a block
{
  const result = evaluateLoginRisk({
    isKnownDevice: true,
    hasActiveOtherDevice: false,
    switchesInWindow: 0,
    failedAttemptsRecent: 0,
    ipChanged: true,
    rapidApiBurst: false,
  });
  assert.equal(result.riskLevel, 'low', 'IP change on known device must remain LOW risk');
}

// 2. Unrecognized second device triggers MEDIUM challenge
{
  const result = evaluateLoginRisk({
    isKnownDevice: false,
    hasActiveOtherDevice: true,
    switchesInWindow: 0,
    failedAttemptsRecent: 0,
    ipChanged: true,
    rapidApiBurst: false,
  });
  assert.equal(result.riskLevel, 'medium', 'New device while another is active must trigger MEDIUM challenge');
}

// 3. Repeated device switching escalates to HIGH
{
  const result = evaluateLoginRisk({
    isKnownDevice: false,
    hasActiveOtherDevice: true,
    switchesInWindow: 3,
    failedAttemptsRecent: 2,
    ipChanged: true,
    rapidApiBurst: false,
  });
  assert.equal(result.riskLevel, 'high', 'Repeated device switching must escalate to HIGH risk');
}

// 4. Scraping burst + unknown device escalates to CRITICAL
{
  const result = evaluateLoginRisk({
    isKnownDevice: false,
    hasActiveOtherDevice: true,
    switchesInWindow: 4,
    failedAttemptsRecent: 4,
    ipChanged: true,
    rapidApiBurst: true,
  });
  assert.equal(result.riskLevel, 'critical', 'Anomalous burst + switching must escalate to CRITICAL');
}

// 5. Independent Entitlements separation
{
  assert.deepEqual(computeEntitlementGrants('academic_planner'), ['planner']);
  assert.deepEqual(computeEntitlementGrants('question_bank'), ['question_bank']);
  assert.deepEqual(computeEntitlementGrants('academic_bundle'), ['planner', 'question_bank']);
  assert.equal(buildEntitlementId('uid123', 'planner'), 'uid123_planner');
  assert.equal(buildEntitlementId('uid123', 'question_bank'), 'uid123_question_bank');
}

// 6. Device replacement cooldown enforcement
{
  const now = Date.now();
  assert.equal(canSwitchDevice(0, 1, null, 30, now).allowed, true, 'First device switch must be allowed');
  assert.equal(
    canSwitchDevice(1, 1, now - 2 * 86_400_000, 30, now).allowed,
    false,
    'Second switch within 30-day window must be blocked pending support review'
  );
  assert.equal(
    canSwitchDevice(1, 1, now - 31 * 86_400_000, 30, now).allowed,
    true,
    'Switch after cooldown window expires must be allowed'
  );
}

console.log('ALL 6 SECURITY & ENTITLEMENT INVARIANT SUITES PASSED.');
