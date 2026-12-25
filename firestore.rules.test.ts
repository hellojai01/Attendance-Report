/**
 * Security Rules Verification Suite — Dirty Dozen Test Cases
 * Documents expected PERMISSION_DENIED vs ALLOW assertions for Al Mardas Firestore Rules.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Unauthenticated list employees', path: '/employees', op: 'list', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unauthenticated read attendance', path: '/attendance/ATT-EMP-1001-2026-12-01', op: 'get', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified admin email spoof', path: '/employees/EMP-9999', op: 'create', auth: { email: 'zaddyzayn2030@gmail.com', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Employee self-escalation to admin', path: '/admins/empUid', op: 'create', auth: { uid: 'empUid', email: 'ahmed.m@almardas.com', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Employee reading another employee profile', path: '/employees/EMP-1002', op: 'get', auth: { uid: 'emp1001', email: 'ahmed.m@almardas.com', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Employee blanket attendance list query', path: '/attendance', op: 'list', auth: { uid: 'emp1001', email: 'ahmed.m@almardas.com', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Employee querying another employee attendance', path: '/attendance?employeeId=EMP-1002', op: 'list', auth: { uid: 'emp1001', email: 'ahmed.m@almardas.com', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Inactive employee data read', path: '/attendance/ATT-EMP-1003-2026-12-01', op: 'get', auth: { uid: 'emp1003', email: 'john.v@almardas.com', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Employee modifying own OT hours', path: '/attendance/ATT-EMP-1001-2026-12-01', op: 'update', auth: { uid: 'emp1001', email: 'ahmed.m@almardas.com', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Shadow field injection (salary/pin) on employee', path: '/employees/EMP-1009', op: 'create', payloadExtra: { salary: 5000, pin: '1234' }, expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'OT bounds / resource exhaustion attack', path: '/attendance/ATT-EMP-1001-2026-12-01', op: 'update', payloadExtra: { otHours: 999 }, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Audit log tampering', path: '/auditLogs/LOG-1', op: 'delete', auth: { email: 'zaddyzayn2030@gmail.com', email_verified: true }, expected: 'PERMISSION_DENIED' },
];
