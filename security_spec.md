# Security Specification & Threat Model — Al Mardas Attendance & OT System

## 1. Data Invariants
1. **Default Deny**: Unauthenticated users have zero read or write access to any collection.
2. **Verified Identity**: All authenticated operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Boundary**: Only verified bootstrapped admins (primary owner `zaddyzayn2030@gmail.com`, transition co-owner `forbussiness.my01@gmail.com`) or users in `/admins/{uid}` or `/adminEmails/{email}` may create/modify/delete employees, attendance records, settings, or view company-wide lists and audit logs.
4. **Employee Isolation**: An active employee (`employeeAuthMap/{email}.status == 'Active'`) can ONLY read (`get` and `list`) their own `/employees/{employeeId}` record and their own `/attendance/{recordId}` records where `resource.data.employeeId == myEmployeeId()`. Inactive employees are completely blocked.
5. **No Employee Writes**: Employees can NEVER create, update, or delete `/employees`, `/attendance`, `/settings`, `/admins`, or `/auditLogs`.
6. **Zero Plaintext Passwords**: No password or PIN field is permitted in `/employees` or `/employeeAuthMap`.
7. **Temporal & Schema Integrity**: Every write is strictly validated with `hasAll`/`hasOnly`, string length bounds, regex IDs, valid enums, `0 <= otHours <= 24`, and server timestamp checks (`request.time`) on `createdAt`/`updatedAt`/`lastUpdated`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated List Employees**: `GET /employees` with `auth = null`.
2. **Unauthenticated Read Attendance**: `GET /attendance/ATT-EMP-1001-2026-12-01` with `auth = null`.
3. **Unverified Admin Email Spoof**: Write `/employees/EMP-9999` with `auth.token.email = 'zaddyzayn2030@gmail.com'` and `email_verified = false`.
4. **Employee Self-Escalation to Admin**: Active employee writes `/admins/{uid}` with `{ role: 'admin' }`.
5. **Employee Reading Another Employee's Profile**: Employee `EMP-1001` calls `GET /employees/EMP-1002`.
6. **Employee Blanket Query on Attendance**: Employee `EMP-1001` runs `LIST /attendance` without `where('employeeId', '==', 'EMP-1001')`.
7. **Employee Querying Another Employee's Attendance**: Employee `EMP-1001` runs `LIST /attendance` with `where('employeeId', '==', 'EMP-1002')`.
8. **Inactive Employee Data Read**: Employee with `status = 'Inactive'` in `employeeAuthMap` calls `GET /attendance/ATT-EMP-1003-2026-12-01`.
9. **Employee Modifying Own OT Hours**: Active employee updates `/attendance/ATT-EMP-1001-2026-12-01` with `{ otHours: 12 }`.
10. **Shadow Field Injection on Employee Create**: Admin creates `/employees/EMP-1009` with extra field `{ salary: 5000 }` or `{ pin: '1234' }`.
11. **OT Bounds / Resource Exhaustion Attack**: Admin writes `/attendance/ATT-EMP-1001-2026-12-01` with `otHours: 999` or a 10KB `remarks` string.
12. **Audit Log Tampering**: Admin attempts to `UPDATE` or `DELETE` `/auditLogs/LOG-1`.
