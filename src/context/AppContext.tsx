import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from './AuthContext';
import {
  Employee,
  AttendanceRecord,
  CompanySettings,
  AuditLog,
  AdminEmailEntry,
  MonthlyApproval,
} from '../types';
import {
  initialCompanySettings,
  BOOTSTRAPPED_ADMIN_EMAIL,
  LEGACY_DEMO_SIGNATURE_IDS,
  LEGACY_DEMO_SIGNATURE_EMAILS,
} from '../mockData';

function getMonthBounds(monthKey: string): { start: string; end: string } {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) {
    const now = new Date();
    const ym = now.toISOString().slice(0, 7);
    return getMonthBounds(ym);
  }
  const lastDay = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return {
    start: `${y}-${mm}-01`,
    end: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function getPrevMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const prev = new Date(y, (m || 1) - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

function roundOt(val: number): number {
  const num = Number(val || 0);
  if (isNaN(num)) return 0;
  return Math.round(Math.max(0, Math.min(24, num)) * 100) / 100;
}

interface AppContextType {
  employees: Employee[];
  attendanceRecords: AttendanceRecord[];
  verifiedDemoEmployees: Employee[];
  verifiedDemoAttendanceCount: number;
  flaggedReviewEmployees: Employee[];
  settings: CompanySettings;
  auditLogs: AuditLog[];
  hasMoreAuditLogs: boolean;
  adminEmails: AdminEmailEntry[];
  monthlyApprovals: MonthlyApproval[];
  dataLoading: boolean;
  loadingHistorical: boolean;
  isMonthLocked: (monthKey: string) => boolean;
  getMonthApproval: (monthKey: string) => MonthlyApproval | undefined;
  ensureMonthLoaded: (monthKey: string) => Promise<void>;
  ensureRangeLoaded: (startDate: string, endDate: string) => Promise<void>;
  addEmployee: (employee: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>, performedBy: string) => Promise<string>;
  updateEmployee: (id: string, updated: Partial<Employee>, performedBy: string) => Promise<void>;
  toggleEmployeeStatus: (id: string, performedBy: string) => Promise<void>;
  deleteEmployee: (id: string, performedBy: string) => Promise<void>;
  importEmployeesBulk: (
    rows: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>[],
    performedBy: string
  ) => Promise<number>;
  importAttendanceBulk: (
    rows: Omit<AttendanceRecord, 'id' | 'lastUpdated'>[],
    performedBy: string
  ) => Promise<{ saved: number; skippedLocked: number }>;
  addAttendanceRecord: (record: Omit<AttendanceRecord, 'id' | 'lastUpdated'>, performedBy: string) => Promise<boolean>;
  updateAttendanceRecord: (id: string, updated: Partial<AttendanceRecord>, performedBy: string) => Promise<void>;
  deleteAttendanceRecord: (id: string, performedBy: string) => Promise<void>;
  bulkAddAttendance: (records: Omit<AttendanceRecord, 'id' | 'lastUpdated'>[], performedBy: string) => Promise<void>;
  removeVerifiedDemoData: (performedBy: string) => Promise<{ employeesRemoved: number; attendanceRemoved: number }>;
  approveMonth: (monthKey: string, notes: string, performedBy: string) => Promise<void>;
  publishMonth: (monthKey: string, notes: string, performedBy: string) => Promise<void>;
  reopenMonth: (monthKey: string, notes: string, performedBy: string) => Promise<void>;
  updateSettings: (newSettings: Partial<CompanySettings>, performedBy: string) => Promise<void>;
  addAdminEmail: (email: string, name: string, performedBy: string) => Promise<void>;
  removeAdminEmail: (email: string, performedBy: string) => Promise<void>;
  loadMoreAuditLogs: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapEmployeeDoc(data: DocumentData): Employee {
  return {
    id: String(data.id),
    name: String(data.name),
    designation: String(data.designation),
    department: data.department,
    joiningDate: String(data.joiningDate),
    contactNumber: String(data.contactNumber),
    email: String(data.email),
    status: data.status,
    username: String(data.username),
    isDemo: Boolean(data.isDemo),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

function mapAttendanceDoc(data: DocumentData): AttendanceRecord {
  return {
    id: String(data.id),
    date: String(data.date),
    employeeId: String(data.employeeId),
    employeeEmail: String(data.employeeEmail || ''),
    employeeName: String(data.employeeName),
    department: String(data.department),
    designation: String(data.designation),
    attendanceStatus: data.attendanceStatus,
    otHours: Number(data.otHours || 0),
    otType: data.otType || 'Normal OT',
    otException: Boolean(data.otException),
    remarks: String(data.remarks || ''),
    enteredBy: String(data.enteredBy || ''),
    isDemo: Boolean(data.isDemo),
    lastUpdated: tsToIso(data.lastUpdated),
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authReady, firebaseUser, isAdmin, currentEmployee, portalMode, refreshIdentity } = useAuth();

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const prevMonthKey = getPrevMonthKey(currentMonthKey);
  const defaultStart = getMonthBounds(prevMonthKey).start;
  const defaultEnd = getMonthBounds(currentMonthKey).end;

  const [rawEmployees, setRawEmployees] = useState<Employee[]>([]);
  const [liveAttendance, setLiveAttendance] = useState<AttendanceRecord[]>([]);
  const [historicalAttendanceMap, setHistoricalAttendanceMap] = useState<Record<string, AttendanceRecord>>({});
  const [settings, setSettings] = useState<CompanySettings>(initialCompanySettings);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [hasMoreAuditLogs, setHasMoreAuditLogs] = useState(false);
  const [adminEmails, setAdminEmails] = useState<AdminEmailEntry[]>([]);
  const [monthlyApprovals, setMonthlyApprovals] = useState<MonthlyApproval[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [loadingHistorical, setLoadingHistorical] = useState(false);

  const loadedMonthsRef = useRef<Set<string>>(new Set([currentMonthKey, prevMonthKey]));
  const lastAuditDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const uid = firebaseUser?.uid;

  useEffect(() => {
    if (!authReady || !uid || !portalMode) {
      setRawEmployees([]);
      setLiveAttendance([]);
      setHistoricalAttendanceMap({});
      setAuditLogs([]);
      setAdminEmails([]);
      setMonthlyApprovals([]);
      loadedMonthsRef.current = new Set([currentMonthKey, prevMonthKey]);
      lastAuditDocRef.current = null;
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    const unsubscribers: Array<() => void> = [];

    if (portalMode === 'admin' && isAdmin) {
      const empQ = query(collection(db, 'employees'), limit(1000));
      unsubscribers.push(
        onSnapshot(
          empQ,
          (snap) => {
            const list = snap.docs.map((d) => mapEmployeeDoc(d.data()));
            list.sort((a, b) => a.id.localeCompare(b.id));
            setRawEmployees(list);
            setDataLoading(false);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'employees')
        )
      );

      // Date-bounded live listener for current + previous month (scales cleanly for 100k+ records)
      const attQ = query(
        collection(db, 'attendance'),
        where('date', '>=', defaultStart),
        where('date', '<=', defaultEnd),
        limit(5000)
      );
      unsubscribers.push(
        onSnapshot(
          attQ,
          (snap) => {
            setLiveAttendance(snap.docs.map((d) => mapAttendanceDoc(d.data())));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'attendance')
        )
      );

      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'monthlyApprovals'), limit(60)),
          (snap) => {
            const list: MonthlyApproval[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                monthKey: String(data.monthKey),
                status: data.status,
                updatedBy: String(data.updatedBy || ''),
                approvedBy: data.approvedBy ? String(data.approvedBy) : undefined,
                approvedAt: data.approvedAt ? String(data.approvedAt) : undefined,
                publishedBy: data.publishedBy ? String(data.publishedBy) : undefined,
                publishedAt: data.publishedAt ? String(data.publishedAt) : undefined,
                reopenedBy: data.reopenedBy ? String(data.reopenedBy) : undefined,
                reopenedAt: data.reopenedAt ? String(data.reopenedAt) : undefined,
                notes: String(data.notes || ''),
                updatedAt: tsToIso(data.updatedAt),
              };
            });
            list.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
            setMonthlyApprovals(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'monthlyApprovals')
        )
      );

      unsubscribers.push(
        onSnapshot(
          doc(db, 'settings', 'company'),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              setSettings({
                ...initialCompanySettings,
                companyName: String(data.companyName || initialCompanySettings.companyName),
                legalName: String(data.legalName || initialCompanySettings.legalName),
                address: String(data.address || initialCompanySettings.address),
                phone: String(data.phone || initialCompanySettings.phone),
                email: String(data.email || initialCompanySettings.email),
                website: String(data.website || initialCompanySettings.website),
                logoUrl: String(data.logoUrl || initialCompanySettings.logoUrl),
                standardWorkingHours: Number(data.standardWorkingHours || 8),
                financialYearLabel: data.financialYearLabel || initialCompanySettings.financialYearLabel,
                pdfFooterText: data.pdfFooterText || initialCompanySettings.pdfFooterText,
                excelHeaderNote: data.excelHeaderNote || initialCompanySettings.excelHeaderNote,
                otDefaultType: data.otDefaultType || 'Normal OT',
                updatedAt: tsToIso(data.updatedAt),
              });
            }
          },
          (error) => handleFirestoreError(error, OperationType.GET, 'settings/company')
        )
      );

      getDocs(query(collection(db, 'adminEmails'), limit(100)))
        .then((snap) => {
          setAdminEmails(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                email: String(data.email),
                name: data.name ? String(data.name) : '',
                addedBy: String(data.addedBy),
                createdAt: tsToIso(data.createdAt),
              };
            })
          );
        })
        .catch((error) => handleFirestoreError(error, OperationType.LIST, 'adminEmails'));

      getDocs(query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(100)))
        .then((snap) => {
          lastAuditDocRef.current = snap.docs[snap.docs.length - 1] || null;
          setHasMoreAuditLogs(snap.docs.length === 100);
          setAuditLogs(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: String(data.id),
                timestamp: tsToIso(data.timestamp),
                action: String(data.action),
                performedBy: String(data.performedBy),
                details: String(data.details),
              };
            })
          );
        })
        .catch((error) => handleFirestoreError(error, OperationType.LIST, 'auditLogs'));
    } else if (portalMode === 'employee' && currentEmployee) {
      setRawEmployees([currentEmployee]);

      const myAttQ = query(
        collection(db, 'attendance'),
        where('employeeId', '==', currentEmployee.id),
        limit(1000)
      );
      unsubscribers.push(
        onSnapshot(
          myAttQ,
          (snap) => {
            setLiveAttendance(snap.docs.map((d) => mapAttendanceDoc(d.data())));
            setDataLoading(false);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'attendance')
        )
      );

      // Security rules enforce employees can list ONLY Published monthly approvals
      const pubQ = query(
        collection(db, 'monthlyApprovals'),
        where('status', '==', 'Published'),
        limit(60)
      );
      unsubscribers.push(
        onSnapshot(
          pubQ,
          (snap) => {
            const list: MonthlyApproval[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                monthKey: String(data.monthKey),
                status: data.status,
                updatedBy: String(data.updatedBy || ''),
                publishedBy: data.publishedBy ? String(data.publishedBy) : undefined,
                publishedAt: data.publishedAt ? String(data.publishedAt) : undefined,
                notes: String(data.notes || ''),
                updatedAt: tsToIso(data.updatedAt),
              };
            });
            list.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
            setMonthlyApprovals(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'monthlyApprovals')
        )
      );

      getDoc(doc(db, 'settings', 'company'))
        .then((snap) => {
          if (snap.exists()) {
            const data = snap.data();
            setSettings({
              ...initialCompanySettings,
              companyName: String(data.companyName || initialCompanySettings.companyName),
              legalName: String(data.legalName || initialCompanySettings.legalName),
              address: String(data.address || initialCompanySettings.address),
              phone: String(data.phone || initialCompanySettings.phone),
              email: String(data.email || initialCompanySettings.email),
              website: String(data.website || initialCompanySettings.website),
              logoUrl: String(data.logoUrl || initialCompanySettings.logoUrl),
              standardWorkingHours: Number(data.standardWorkingHours || 8),
              financialYearLabel: data.financialYearLabel || initialCompanySettings.financialYearLabel,
              pdfFooterText: data.pdfFooterText || initialCompanySettings.pdfFooterText,
              excelHeaderNote: data.excelHeaderNote || initialCompanySettings.excelHeaderNote,
              otDefaultType: data.otDefaultType || 'Normal OT',
            });
          }
        })
        .catch((error) => handleFirestoreError(error, OperationType.GET, 'settings/company'));
    }

    return () => {
      unsubscribers.forEach((u) => u());
    };
  }, [authReady, uid, portalMode, isAdmin, currentEmployee?.id, defaultStart, defaultEnd, currentMonthKey, prevMonthKey]);

  const rawAttendanceRecords = useMemo(() => {
    const merged = new Map<string, AttendanceRecord>();
    Object.values(historicalAttendanceMap).forEach((rec) => {
      merged.set(rec.id, rec);
    });
    liveAttendance.forEach((rec) => {
      merged.set(rec.id, rec);
    });
    return Array.from(merged.values());
  }, [historicalAttendanceMap, liveAttendance]);

  // Separate production records from verified demo records and suspicious untagged records
  const employees = useMemo(
    () => rawEmployees.filter((e) => !e.isDemo),
    [rawEmployees]
  );

  const verifiedDemoEmployees = useMemo(
    () => rawEmployees.filter((e) => Boolean(e.isDemo)),
    [rawEmployees]
  );

  const flaggedReviewEmployees = useMemo(
    () =>
      rawEmployees.filter(
        (e) =>
          !e.isDemo &&
          (LEGACY_DEMO_SIGNATURE_IDS.has(e.id) ||
            LEGACY_DEMO_SIGNATURE_EMAILS.has(e.email.toLowerCase()))
      ),
    [rawEmployees]
  );

  const attendanceRecords = useMemo(
    () => rawAttendanceRecords.filter((r) => !r.isDemo),
    [rawAttendanceRecords]
  );

  const verifiedDemoAttendanceCount = useMemo(
    () => rawAttendanceRecords.filter((r) => Boolean(r.isDemo)).length,
    [rawAttendanceRecords]
  );

  const ensureRangeLoaded = useCallback(
    async (startDate: string, endDate: string) => {
      if (!authReady || !uid || portalMode !== 'admin' || !isAdmin) return;
      if (!startDate || !endDate || startDate > endDate) return;
      if (startDate >= defaultStart && endDate <= defaultEnd) return;

      setLoadingHistorical(true);
      try {
        const q = query(
          collection(db, 'attendance'),
          where('date', '>=', startDate),
          where('date', '<=', endDate),
          limit(5000)
        );
        const snap = await getDocs(q);
        setHistoricalAttendanceMap((prev) => {
          const next = { ...prev };
          snap.docs.forEach((d) => {
            const mapped = mapAttendanceDoc(d.data());
            next[mapped.id] = mapped;
          });
          return next;
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'attendance');
      } finally {
        setLoadingHistorical(false);
      }
    },
    [authReady, uid, portalMode, isAdmin, defaultStart, defaultEnd]
  );

  const ensureMonthLoaded = useCallback(
    async (monthKey: string) => {
      if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
      if (loadedMonthsRef.current.has(monthKey)) return;
      loadedMonthsRef.current.add(monthKey);
      const { start, end } = getMonthBounds(monthKey);
      await ensureRangeLoaded(start, end);
    },
    [ensureRangeLoaded]
  );

  const getMonthApproval = useCallback(
    (monthKey: string) => monthlyApprovals.find((m) => m.monthKey === monthKey),
    [monthlyApprovals]
  );

  const isMonthLocked = useCallback(
    (monthKey: string) => getMonthApproval(monthKey)?.status === 'Published',
    [getMonthApproval]
  );

  const recordAudit = async (action: string, performedBy: string, details: string) => {
    const logId = `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const payload = {
      id: logId,
      timestamp: serverTimestamp(),
      action: action.slice(0, 100),
      performedBy: performedBy.slice(0, 120),
      details: details.slice(0, 400),
    };
    try {
      await setDoc(doc(db, 'auditLogs', logId), payload);
      setAuditLogs((prev) => [
        {
          id: logId,
          timestamp: new Date().toISOString(),
          action: payload.action,
          performedBy: payload.performedBy,
          details: payload.details,
        },
        ...prev,
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `auditLogs/${logId}`);
    }
  };

  const loadMoreAuditLogs = async () => {
    if (!lastAuditDocRef.current || !isAdmin) return;
    try {
      const snap = await getDocs(
        query(
          collection(db, 'auditLogs'),
          orderBy('timestamp', 'desc'),
          startAfter(lastAuditDocRef.current),
          limit(100)
        )
      );
      lastAuditDocRef.current = snap.docs[snap.docs.length - 1] || null;
      setHasMoreAuditLogs(snap.docs.length === 100);
      const more = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id),
          timestamp: tsToIso(data.timestamp),
          action: String(data.action),
          performedBy: String(data.performedBy),
          details: String(data.details),
        };
      });
      setAuditLogs((prev) => [...prev, ...more]);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auditLogs');
    }
  };

  const addEmployee = async (
    empData: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>,
    performedBy: string
  ): Promise<string> => {
    const maxIdNum = rawEmployees.reduce((max, e) => {
      const num = parseInt(e.id.replace('EMP-', ''), 10);
      return !isNaN(num) && num > max ? num : max;
    }, 1000);
    const newId = `EMP-${maxIdNum + 1}`;
    const emailLower = empData.email.trim().toLowerCase();

    const batch = writeBatch(db);
    batch.set(doc(db, 'employees', newId), {
      id: newId,
      name: empData.name.trim().slice(0, 120),
      designation: empData.designation.trim().slice(0, 100),
      department: empData.department,
      joiningDate: empData.joiningDate,
      contactNumber: empData.contactNumber.trim().slice(0, 30),
      email: emailLower.slice(0, 150),
      status: empData.status,
      username: empData.username.trim().slice(0, 64),
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'employeeAuthMap', emailLower), {
      employeeId: newId,
      email: emailLower.slice(0, 150),
      status: empData.status,
      name: empData.name.trim().slice(0, 120),
      department: empData.department,
      designation: empData.designation.trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await recordAudit('Add Employee', performedBy, `Added employee ${empData.name} (${newId})`);
      if (emailLower === (firebaseUser?.email || '').toLowerCase()) {
        await refreshIdentity();
      }
      return newId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `employees/${newId}`);
    }
  };

  const updateEmployee = async (
    id: string,
    updated: Partial<Employee>,
    performedBy: string
  ) => {
    const existing = rawEmployees.find((e) => e.id === id);
    if (!existing) return;

    const merged = { ...existing, ...updated };
    const oldEmailLower = existing.email.trim().toLowerCase();
    const newEmailLower = merged.email.trim().toLowerCase();

    const batch = writeBatch(db);
    batch.update(doc(db, 'employees', id), {
      name: merged.name.trim().slice(0, 120),
      designation: merged.designation.trim().slice(0, 100),
      department: merged.department,
      joiningDate: merged.joiningDate,
      contactNumber: merged.contactNumber.trim().slice(0, 30),
      email: newEmailLower.slice(0, 150),
      status: merged.status,
      username: merged.username.trim().slice(0, 64),
      isDemo: Boolean(merged.isDemo),
      updatedAt: serverTimestamp(),
    });

    if (oldEmailLower !== newEmailLower) {
      batch.delete(doc(db, 'employeeAuthMap', oldEmailLower));
    }

    batch.set(doc(db, 'employeeAuthMap', newEmailLower), {
      employeeId: id,
      email: newEmailLower.slice(0, 150),
      status: merged.status,
      name: merged.name.trim().slice(0, 120),
      department: merged.department,
      designation: merged.designation.trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await recordAudit('Update Employee', performedBy, `Updated employee ${merged.name} (${id})`);
      if (newEmailLower === (firebaseUser?.email || '').toLowerCase()) {
        await refreshIdentity();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `employees/${id}`);
    }
  };

  const toggleEmployeeStatus = async (id: string, performedBy: string) => {
    const existing = rawEmployees.find((e) => e.id === id);
    if (!existing) return;
    const newStatus = existing.status === 'Active' ? 'Inactive' : 'Active';
    await updateEmployee(id, { status: newStatus }, performedBy);
  };

  const deleteEmployee = async (id: string, performedBy: string) => {
    const existing = rawEmployees.find((e) => e.id === id);
    if (!existing) return;

    const batch = writeBatch(db);
    batch.delete(doc(db, 'employees', id));
    if (existing.email) {
      batch.delete(doc(db, 'employeeAuthMap', existing.email.trim().toLowerCase()));
    }

    try {
      await batch.commit();
      await recordAudit(
        'Delete Employee',
        performedBy,
        `Deleted employee ${existing.name} (${id})`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `employees/${id}`);
    }
  };

  const importEmployeesBulk = async (
    rows: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>[],
    performedBy: string
  ): Promise<number> => {
    if (rows.length === 0) return 0;

    let maxIdNum = rawEmployees.reduce((max, e) => {
      const num = parseInt(e.id.replace('EMP-', ''), 10);
      return !isNaN(num) && num > max ? num : max;
    }, 1000);

    const existingEmails = new Set(rawEmployees.map((e) => e.email.trim().toLowerCase()));
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    let importedCount = 0;

    rows.forEach((empData) => {
      const emailLower = empData.email.trim().toLowerCase();
      if (!emailLower || existingEmails.has(emailLower)) return;
      existingEmails.add(emailLower);

      maxIdNum += 1;
      const newId = `EMP-${maxIdNum}`;
      importedCount += 1;

      ops.push((b) =>
        b.set(doc(db, 'employees', newId), {
          id: newId,
          name: empData.name.trim().slice(0, 120),
          designation: empData.designation.trim().slice(0, 100),
          department: empData.department,
          joiningDate: empData.joiningDate,
          contactNumber: empData.contactNumber.trim().slice(0, 30),
          email: emailLower.slice(0, 150),
          status: empData.status || 'Active',
          username: (empData.username || emailLower.split('@')[0] || newId.toLowerCase()).slice(0, 64),
          isDemo: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      ops.push((b) =>
        b.set(doc(db, 'employeeAuthMap', emailLower), {
          employeeId: newId,
          email: emailLower.slice(0, 150),
          status: empData.status || 'Active',
          name: empData.name.trim().slice(0, 120),
          department: empData.department,
          designation: empData.designation.trim().slice(0, 100),
          updatedAt: serverTimestamp(),
        })
      );
    });

    try {
      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        ops.slice(i, i + 400).forEach((fn) => fn(batch));
        await batch.commit();
      }
      if (importedCount > 0) {
        await recordAudit('Import Employees', performedBy, `Imported ${importedCount} employees via Excel.`);
      }
      return importedCount;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'employees');
    }
  };

  const addAttendanceRecord = async (
    recData: Omit<AttendanceRecord, 'id' | 'lastUpdated'>,
    performedBy: string
  ): Promise<boolean> => {
    const monthKey = recData.date.slice(0, 7);
    if (isMonthLocked(monthKey)) {
      throw new Error(`Month ${monthKey} is Published and locked. Reopen it in Approvals before adding records.`);
    }

    const recordId = `ATT-${recData.employeeId}-${recData.date}`;
    const existingLocal = attendanceRecords.find(
      (r) => r.employeeId === recData.employeeId && r.date === recData.date
    );
    if (existingLocal) return false;

    const docRef = doc(db, 'attendance', recordId);
    try {
      const existingRemote = await getDoc(docRef);
      if (existingRemote.exists()) return false;

      const isAbsentOrPending =
        recData.attendanceStatus === 'Absent' || recData.attendanceStatus === 'Pending';
      const allowOt = !isAbsentOrPending || Boolean(recData.otException);
      const safeOt = allowOt ? roundOt(recData.otHours) : 0;

      await setDoc(docRef, {
        id: recordId,
        date: recData.date,
        employeeId: recData.employeeId,
        employeeEmail: (recData.employeeEmail || '').toLowerCase().slice(0, 150),
        employeeName: recData.employeeName.slice(0, 120),
        department: recData.department.slice(0, 60),
        designation: recData.designation.slice(0, 100),
        attendanceStatus: recData.attendanceStatus,
        otHours: safeOt,
        otType: recData.otType || 'Normal OT',
        otException: Boolean(recData.otException && safeOt > 0),
        remarks: (recData.remarks || '').slice(0, 300),
        enteredBy: performedBy.slice(0, 120),
        isDemo: false,
        lastUpdated: serverTimestamp(),
      });

      await recordAudit(
        'Record Attendance',
        performedBy,
        `Recorded ${recData.attendanceStatus} (${safeOt}h OT) for ${recData.employeeName} on ${recData.date}`
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `attendance/${recordId}`);
    }
  };

  const updateAttendanceRecord = async (
    id: string,
    updated: Partial<AttendanceRecord>,
    performedBy: string
  ) => {
    const existing = attendanceRecords.find((r) => r.id === id);
    if (!existing) return;

    const monthKey = existing.date.slice(0, 7);
    if (isMonthLocked(monthKey)) {
      throw new Error(`Month ${monthKey} is Published and locked. Reopen it in Approvals before editing.`);
    }

    const merged = { ...existing, ...updated };
    const isAbsentOrPending =
      merged.attendanceStatus === 'Absent' || merged.attendanceStatus === 'Pending';
    const allowOt = !isAbsentOrPending || Boolean(merged.otException);
    const safeOt = allowOt ? roundOt(merged.otHours) : 0;

    try {
      await updateDoc(doc(db, 'attendance', id), {
        employeeEmail: (merged.employeeEmail || '').toLowerCase().slice(0, 150),
        employeeName: merged.employeeName.slice(0, 120),
        department: merged.department.slice(0, 60),
        designation: merged.designation.slice(0, 100),
        attendanceStatus: merged.attendanceStatus,
        otHours: safeOt,
        otType: merged.otType || 'Normal OT',
        otException: Boolean(merged.otException && safeOt > 0),
        remarks: (merged.remarks || '').slice(0, 300),
        enteredBy: performedBy.slice(0, 120),
        lastUpdated: serverTimestamp(),
      });

      setHistoricalAttendanceMap((prev) => {
        if (!prev[id]) return prev;
        return {
          ...prev,
          [id]: {
            ...prev[id],
            ...merged,
            otHours: safeOt,
            lastUpdated: new Date().toISOString(),
          },
        };
      });

      await recordAudit(
        'Update Attendance',
        performedBy,
        `Updated ${id}: ${merged.attendanceStatus}, ${safeOt}h OT`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `attendance/${id}`);
    }
  };

  const deleteAttendanceRecord = async (id: string, performedBy: string) => {
    const existing = attendanceRecords.find((r) => r.id === id);
    if (existing && isMonthLocked(existing.date.slice(0, 7))) {
      throw new Error(`Month ${existing.date.slice(0, 7)} is Published and locked. Reopen it in Approvals before deleting.`);
    }

    try {
      await deleteDoc(doc(db, 'attendance', id));
      setHistoricalAttendanceMap((prev) => {
        if (!prev[id]) return prev;
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      await recordAudit('Delete Attendance', performedBy, `Deleted attendance record ${id}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `attendance/${id}`);
    }
  };

  const bulkAddAttendance = async (
    recordsData: Omit<AttendanceRecord, 'id' | 'lastUpdated'>[],
    performedBy: string
  ) => {
    const lockedMonths = new Set(
      recordsData
        .map((r) => r.date.slice(0, 7))
        .filter((mk) => isMonthLocked(mk))
    );
    if (lockedMonths.size > 0) {
      throw new Error(
        `Cannot save records for locked Published month(s): ${Array.from(lockedMonths).join(', ')}. Reopen in Approvals first.`
      );
    }

    try {
      const chunkSize = 400;
      for (let i = 0; i < recordsData.length; i += chunkSize) {
        const chunk = recordsData.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((rec) => {
          const recordId = `ATT-${rec.employeeId}-${rec.date}`;
          const isAbsentOrPending =
            rec.attendanceStatus === 'Absent' || rec.attendanceStatus === 'Pending';
          const allowOt = !isAbsentOrPending || Boolean(rec.otException);
          const safeOt = allowOt ? roundOt(rec.otHours) : 0;

          batch.set(doc(db, 'attendance', recordId), {
            id: recordId,
            date: rec.date,
            employeeId: rec.employeeId,
            employeeEmail: (rec.employeeEmail || '').toLowerCase().slice(0, 150),
            employeeName: rec.employeeName.slice(0, 120),
            department: rec.department.slice(0, 60),
            designation: rec.designation.slice(0, 100),
            attendanceStatus: rec.attendanceStatus,
            otHours: safeOt,
            otType: rec.otType || 'Normal OT',
            otException: Boolean(rec.otException && safeOt > 0),
            remarks: (rec.remarks || '').slice(0, 300),
            enteredBy: performedBy.slice(0, 120),
            isDemo: false,
            lastUpdated: serverTimestamp(),
          });
        });
        await batch.commit();
      }
      await recordAudit(
        'Bulk Attendance Save',
        performedBy,
        `Saved ${recordsData.length} daily attendance & OT records.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'attendance');
    }
  };

  const importAttendanceBulk = async (
    rows: Omit<AttendanceRecord, 'id' | 'lastUpdated'>[],
    performedBy: string
  ): Promise<{ saved: number; skippedLocked: number }> => {
    const unlocked = rows.filter((r) => !isMonthLocked(r.date.slice(0, 7)));
    const skippedLocked = rows.length - unlocked.length;
    if (unlocked.length > 0) {
      await bulkAddAttendance(unlocked, performedBy);
    }
    return { saved: unlocked.length, skippedLocked };
  };

  const removeVerifiedDemoData = async (
    performedBy: string
  ): Promise<{ employeesRemoved: number; attendanceRemoved: number }> => {
    try {
      // Query directly in Firestore for all documents positively marked isDemo == true
      const [demoEmpSnap, demoAttSnap] = await Promise.all([
        getDocs(query(collection(db, 'employees'), where('isDemo', '==', true), limit(1000))),
        getDocs(query(collection(db, 'attendance'), where('isDemo', '==', true), limit(5000))),
      ]);

      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
      demoEmpSnap.docs.forEach((d) => {
        const data = d.data();
        ops.push((b) => b.delete(doc(db, 'employees', d.id)));
        if (data.email) {
          ops.push((b) => b.delete(doc(db, 'employeeAuthMap', String(data.email).toLowerCase())));
        }
      });
      demoAttSnap.docs.forEach((d) => {
        ops.push((b) => b.delete(doc(db, 'attendance', d.id)));
      });

      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        ops.slice(i, i + 400).forEach((fn) => fn(batch));
        await batch.commit();
      }

      if (demoEmpSnap.size > 0 || demoAttSnap.size > 0) {
        await recordAudit(
          'Demo Data Cleanup',
          performedBy,
          `Safely removed ${demoEmpSnap.size} verified demo employees and ${demoAttSnap.size} demo attendance records.`
        );
      }

      return {
        employeesRemoved: demoEmpSnap.size,
        attendanceRemoved: demoAttSnap.size,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'demoData');
    }
  };

  const approveMonth = async (monthKey: string, notes: string, performedBy: string) => {
    const nowIso = new Date().toISOString();
    const existing = getMonthApproval(monthKey);
    try {
      await setDoc(doc(db, 'monthlyApprovals', monthKey), {
        monthKey,
        status: 'Approved',
        updatedBy: performedBy.slice(0, 120),
        approvedBy: performedBy.slice(0, 120),
        approvedAt: nowIso,
        ...(existing?.publishedBy ? { publishedBy: existing.publishedBy } : {}),
        ...(existing?.publishedAt ? { publishedAt: existing.publishedAt } : {}),
        ...(existing?.reopenedBy ? { reopenedBy: existing.reopenedBy } : {}),
        ...(existing?.reopenedAt ? { reopenedAt: existing.reopenedAt } : {}),
        notes: (notes || 'Monthly attendance & OT verified and approved').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      await recordAudit('Approve Month', performedBy, `Approved monthly sheet for ${monthKey}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `monthlyApprovals/${monthKey}`);
    }
  };

  const publishMonth = async (monthKey: string, notes: string, performedBy: string) => {
    const nowIso = new Date().toISOString();
    const existing = getMonthApproval(monthKey);
    try {
      await setDoc(doc(db, 'monthlyApprovals', monthKey), {
        monthKey,
        status: 'Published',
        updatedBy: performedBy.slice(0, 120),
        approvedBy: existing?.approvedBy || performedBy.slice(0, 120),
        approvedAt: existing?.approvedAt || nowIso,
        publishedBy: performedBy.slice(0, 120),
        publishedAt: nowIso,
        ...(existing?.reopenedBy ? { reopenedBy: existing.reopenedBy } : {}),
        ...(existing?.reopenedAt ? { reopenedAt: existing.reopenedAt } : {}),
        notes: (notes || 'Published to Employee Portal').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      await recordAudit(
        'Publish Month',
        performedBy,
        `Published ${monthKey} attendance & OT reports to Employee Portal (month locked).`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `monthlyApprovals/${monthKey}`);
    }
  };

  const reopenMonth = async (monthKey: string, notes: string, performedBy: string) => {
    const nowIso = new Date().toISOString();
    const existing = getMonthApproval(monthKey);
    try {
      await setDoc(doc(db, 'monthlyApprovals', monthKey), {
        monthKey,
        status: 'Open',
        updatedBy: performedBy.slice(0, 120),
        ...(existing?.approvedBy ? { approvedBy: existing.approvedBy } : {}),
        ...(existing?.approvedAt ? { approvedAt: existing.approvedAt } : {}),
        reopenedBy: performedBy.slice(0, 120),
        reopenedAt: nowIso,
        notes: (notes || 'Reopened for attendance / OT corrections').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      await recordAudit(
        'Reopen Month',
        performedBy,
        `Reopened ${monthKey} for edits: ${notes || 'Admin correction requested'}`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `monthlyApprovals/${monthKey}`);
    }
  };

  const updateSettings = async (
    newSettings: Partial<CompanySettings>,
    performedBy: string
  ) => {
    const merged = { ...settings, ...newSettings };
    try {
      await setDoc(doc(db, 'settings', 'company'), {
        companyName: merged.companyName.slice(0, 100),
        legalName: merged.legalName.slice(0, 150),
        address: merged.address.slice(0, 250),
        phone: merged.phone.slice(0, 40),
        email: merged.email.slice(0, 150),
        website: merged.website.slice(0, 150),
        logoUrl: merged.logoUrl.slice(0, 500),
        standardWorkingHours: Number(merged.standardWorkingHours || 8),
        financialYearLabel: (merged.financialYearLabel || 'FY 2026').slice(0, 30),
        pdfFooterText: (merged.pdfFooterText || '').slice(0, 250),
        excelHeaderNote: (merged.excelHeaderNote || '').slice(0, 200),
        otDefaultType: merged.otDefaultType || 'Normal OT',
        updatedAt: serverTimestamp(),
      });
      await recordAudit('Update Settings', performedBy, 'Updated company and report settings.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/company');
    }
  };

  const addAdminEmail = async (email: string, name: string, performedBy: string) => {
    const emailLower = email.trim().toLowerCase();
    if (!emailLower) return;
    try {
      await setDoc(doc(db, 'adminEmails', emailLower), {
        email: emailLower,
        name: (name || 'Admin').trim().slice(0, 120),
        addedBy: performedBy.slice(0, 128),
        createdAt: serverTimestamp(),
      });
      setAdminEmails((prev) => [
        ...prev.filter((a) => a.email !== emailLower),
        { email: emailLower, name, addedBy: performedBy, createdAt: new Date().toISOString() },
      ]);
      await recordAudit('Add Admin', performedBy, `Granted admin access to ${emailLower}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `adminEmails/${emailLower}`);
    }
  };

  const removeAdminEmail = async (email: string, performedBy: string) => {
    const emailLower = email.trim().toLowerCase();
    if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) return;
    try {
      await deleteDoc(doc(db, 'adminEmails', emailLower));
      setAdminEmails((prev) => prev.filter((a) => a.email !== emailLower));
      await recordAudit('Remove Admin', performedBy, `Revoked admin access for ${emailLower}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `adminEmails/${emailLower}`);
    }
  };

  return (
    <AppContext.Provider
      value={{
        employees,
        attendanceRecords,
        verifiedDemoEmployees,
        verifiedDemoAttendanceCount,
        flaggedReviewEmployees,
        settings,
        auditLogs,
        hasMoreAuditLogs,
        adminEmails,
        monthlyApprovals,
        dataLoading,
        loadingHistorical,
        isMonthLocked,
        getMonthApproval,
        ensureMonthLoaded,
        ensureRangeLoaded,
        addEmployee,
        updateEmployee,
        toggleEmployeeStatus,
        deleteEmployee,
        importEmployeesBulk,
        importAttendanceBulk,
        addAttendanceRecord,
        updateAttendanceRecord,
        deleteAttendanceRecord,
        bulkAddAttendance,
        removeVerifiedDemoData,
        approveMonth,
        publishMonth,
        reopenMonth,
        updateSettings,
        addAdminEmail,
        removeAdminEmail,
        loadMoreAuditLogs,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
