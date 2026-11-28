/**
 * Firestore Security Rules Verification Suite (Dirty Dozen Payloads)
 * Validates that all 12 adversarial payloads in security_spec.md return PERMISSION_DENIED.
 */

export interface SecurityTestPayload {
  id: number;
  name: string;
  collection: string;
  docId: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestPayload[] = [
  {
    id: 1,
    name: 'Self-Privilege Escalation on Create',
    collection: 'users',
    docId: 'user_1',
    operation: 'create',
    auth: { uid: 'user_1', email: 'student@college.edu', email_verified: true },
    payload: { uid: 'user_1', role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Event Create',
    collection: 'events',
    docId: 'evt_1',
    operation: 'create',
    auth: { uid: 'org_1', email: 'org@college.edu', email_verified: true },
    payload: { eventId: 'evt_1', organizerId: 'org_1', isFeatured: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Admin Email Spoof',
    collection: 'events',
    docId: 'evt_1',
    operation: 'update',
    auth: { uid: 'spoof_1', email: 'namitsvinode@gmail.com', email_verified: false },
    payload: { moderationStatus: 'approved' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'PII Cross-User Read',
    collection: 'users',
    docId: 'user_1',
    operation: 'get',
    auth: { uid: 'user_2', email: 'other@college.edu', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'ID Poisoning Attack',
    collection: 'events',
    docId: 'invalid id with spaces!',
    operation: 'create',
    auth: { uid: 'org_1', email: 'org@college.edu', email_verified: true },
    payload: { eventId: 'invalid id with spaces!' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Denial-of-Wallet Oversized String',
    collection: 'events',
    docId: 'evt_1',
    operation: 'update',
    auth: { uid: 'org_1', email: 'org@college.edu', email_verified: true },
    payload: { description: 'x'.repeat(10000) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unbounded Array Overflow',
    collection: 'users',
    docId: 'user_1',
    operation: 'update',
    auth: { uid: 'user_1', email: 'student@college.edu', email_verified: true },
    payload: { skills: Array.from({ length: 50 }, (_, i) => `skill_${i}`) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Orphaned Registration Creation',
    collection: 'registrations',
    docId: 'reg_1',
    operation: 'create',
    auth: { uid: 'user_1', email: 'student@college.edu', email_verified: true },
    payload: { registrationId: 'reg_1', userId: 'user_1', eventId: 'non_existent_event_999' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Reversal',
    collection: 'registrations',
    docId: 'reg_1',
    operation: 'update',
    auth: { uid: 'user_1', email: 'student@college.edu', email_verified: true },
    payload: { status: 'registered' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Forged Client Timestamp',
    collection: 'interactions',
    docId: 'int_1',
    operation: 'create',
    auth: { uid: 'user_1', email: 'student@college.edu', email_verified: true },
    payload: { interactionId: 'int_1', userId: 'user_1', eventId: 'evt_1', type: 'view', timestamp: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable Ownership Hijack',
    collection: 'events',
    docId: 'evt_1',
    operation: 'update',
    auth: { uid: 'org_1', email: 'org@college.edu', email_verified: true },
    payload: { organizerId: 'org_2' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unscoped List Query Scraping',
    collection: 'registrations',
    docId: '*',
    operation: 'list',
    auth: { uid: 'user_2', email: 'other@college.edu', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
];
