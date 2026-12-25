export type AttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Leave'
  | 'Weekly Off'
  | 'Annual Leave'
  | 'Sick Leave'
  | 'Public Holiday'
  | 'Half Day'
  | 'Pending';

export type OTType = 'Normal OT' | 'Holiday OT' | 'Other';

export type Department =
  | 'Production'
  | 'Quality Control'
  | 'Maintenance'
  | 'Logistics'
  | 'Administration'
  | 'Engineering';

export type MonthlyApprovalStatus = 'Open' | 'Approved' | 'Published';

export interface Employee {
  id: string;
  name: string;
  designation: string;
  department: Department;
  joiningDate: string; // YYYY-MM-DD
  contactNumber: string;
  email: string;
  status: 'Active' | 'Inactive';
  username: string;
  isDemo?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceRecord {
  id: string; // ATT-<EMP-ID>-<YYYY-MM-DD>
  date: string; // YYYY-MM-DD
  employeeId: string;
  employeeEmail: string;
  employeeName: string;
  department: string;
  designation: string;
  attendanceStatus: AttendanceStatus;
  otHours: number;
  otType: OTType;
  otException?: boolean;
  remarks: string;
  enteredBy: string;
  isDemo?: boolean;
  lastUpdated: string;
}

export interface MonthlyApproval {
  monthKey: string; // YYYY-MM
  status: MonthlyApprovalStatus;
  updatedBy: string;
  approvedBy?: string;
  approvedAt?: string;
  publishedBy?: string;
  publishedAt?: string;
  reopenedBy?: string;
  reopenedAt?: string;
  notes: string;
  updatedAt?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  performedBy: string;
  details: string;
}

export interface AdminEmailEntry {
  email: string;
  name?: string;
  addedBy: string;
  createdAt: string;
}

export interface CompanySettings {
  companyName: string;
  legalName: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logoUrl: string;
  standardWorkingHours: number;
  financialYearLabel?: string;
  pdfFooterText?: string;
  excelHeaderNote?: string;
  otDefaultType?: OTType;
  updatedAt?: string;
}
