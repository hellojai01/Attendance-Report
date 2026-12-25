import { CompanySettings } from './types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'zaddyzayn2030@gmail.com';

// Primary designated owner + transition co-owner so current session is not locked out during handover.
// Once zaddyzayn2030@gmail.com access is verified, forbussiness.my01@gmail.com can be removed if desired.
export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'zaddyzayn2030@gmail.com',
  'forbussiness.my01@gmail.com',
];

export function isBootstrappedAdminEmail(email: string): boolean {
  return BOOTSTRAPPED_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export const OFFICIAL_LOGO_URL =
  '/assets/aistudio/IMG_1ff36d3d-d9da-46b2-a50a-fcfd42d40ce0_636b5daf.jpg';

export const initialCompanySettings: CompanySettings = {
  companyName: 'MARDAS',
  legalName: 'MARDAS METAL PRODUCTS MANUFACTURING LLC',
  address: 'Plot R101, Al Ghail Industrial Area, Ras Al Khaimah, UAE.',
  phone: '+971 7 233 6381',
  email: 'info@almardas.com',
  website: 'almardas.com',
  logoUrl: OFFICIAL_LOGO_URL,
  standardWorkingHours: 8,
  financialYearLabel: 'FY 2026',
  pdfFooterText:
    'MARDAS METAL PRODUCTS MANUFACTURING LLC — Official Attendance & Overtime Record',
  excelHeaderNote: 'Official Attendance & Overtime Register — Non-Payroll',
  otDefaultType: 'Normal OT',
};

// Passive signature list used strictly to flag un-tagged legacy test records for admin review.
// Never used to generate or seed demo data.
export const LEGACY_DEMO_SIGNATURE_IDS = new Set([
  'EMP-1001',
  'EMP-1002',
  'EMP-1003',
  'EMP-1004',
  'EMP-1005',
  'EMP-1006',
  'EMP-1007',
  'EMP-1008',
  'EMP-1009',
  'EMP-1010',
]);

export const LEGACY_DEMO_SIGNATURE_EMAILS = new Set([
  'ahmed.m@almardas.com',
  'mohammed.t@almardas.com',
  'john.v@almardas.com',
  'rajesh.k@almardas.com',
  'suresh.p@almardas.com',
  'bilal.k@almardas.com',
  'fatima.z@almardas.com',
  'imran.s@almardas.com',
  'nasser.a@almardas.com',
  'deepak.s@almardas.com',
]);
