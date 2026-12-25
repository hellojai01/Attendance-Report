import ExcelJS from 'exceljs';
import { AttendanceRecord, Employee, CompanySettings } from '../types';
import { loadImageForExport } from './pdfGenerator';

interface ExportOptions {
  records: AttendanceRecord[];
  employees: Employee[];
  settings: CompanySettings;
  title: string;
  scopeDescription: string;
  filename: string;
}

// Corporate Palette (§11)
const BURGUNDY_HEX = 'FF641A16';
const DEEP_RED_HEX = 'FF81251E';
const CHARCOAL_HEX = 'FF292929';
const GOLD_HEX = 'FFB99A62';
const ZEBRA_HEX = 'FFF3F3F3';
const BORDER_COLOR = { argb: 'FFD4D4D8' };

function applyThinBorder(cell: ExcelJS.Cell) {
  cell.border = {
    top: { style: 'thin', color: BORDER_COLOR },
    left: { style: 'thin', color: BORDER_COLOR },
    bottom: { style: 'thin', color: BORDER_COLOR },
    right: { style: 'thin', color: BORDER_COLOR },
  };
}

function triggerDownload(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const exportAttendanceToExcel = async ({
  records,
  employees,
  settings,
  title,
  scopeDescription,
  filename,
}: ExportOptions) => {
  const realEmployees = employees.filter((e) => !e.isDemo);
  const realRecords = records.filter((r) => !r.isDemo);

  const wb = new ExcelJS.Workbook();
  wb.creator = settings.legalName;
  wb.created = new Date();

  const logo = await loadImageForExport(settings.logoUrl);
  let logoId: number | null = null;
  let logoExt: { width: number; height: number } | null = null;
  if (logo && logo.base64) {
    logoId = wb.addImage({
      base64: logo.base64,
      extension: 'jpeg',
    });
    const maxW = 160;
    const maxH = 58;
    const scale = Math.min(maxW / logo.width, maxH / logo.height);
    logoExt = {
      width: Math.round(logo.width * scale),
      height: Math.round(logo.height * scale),
    };
  }

  // =========================================================
  // SHEET 1: MONTHLY EMPLOYEE SUMMARY
  // =========================================================
  const wsSummary = wb.addWorksheet('Monthly Summary', {
    views: [{ state: 'frozen', ySplit: 8 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsSummary.columns = [
    { width: 6 },  // A: No.
    { width: 14 }, // B: Emp ID
    { width: 26 }, // C: Name
    { width: 18 }, // D: Department
    { width: 22 }, // E: Designation
    { width: 10 }, // F: Present
    { width: 10 }, // G: Absent
    { width: 10 }, // H: Leave
    { width: 12 }, // I: Weekly Off
    { width: 10 }, // J: Half Day
    { width: 10 }, // K: Pending
    { width: 13 }, // L: Normal OT
    { width: 13 }, // M: Holiday OT
    { width: 12 }, // N: Other OT
    { width: 15 }, // O: Total OT
  ];

  wsSummary.mergeCells('D1:O1');
  wsSummary.getCell('D1').value = settings.legalName.toUpperCase();
  wsSummary.getCell('D1').font = { name: 'Calibri', size: 15, bold: true, color: { argb: BURGUNDY_HEX } };

  wsSummary.mergeCells('D2:O2');
  wsSummary.getCell('D2').value = `${settings.address}  |  Tel: ${settings.phone}  |  Email: ${settings.email}  |  Web: ${settings.website}`;
  wsSummary.getCell('D2').font = { name: 'Calibri', size: 9.5, color: { argb: 'FF52525B' } };

  wsSummary.mergeCells('D3:O3');
  wsSummary.getCell('D3').value = title.toUpperCase();
  wsSummary.getCell('D3').font = { name: 'Calibri', size: 12, bold: true, color: { argb: CHARCOAL_HEX } };

  wsSummary.mergeCells('D4:O4');
  wsSummary.getCell('D4').value = `Scope: ${scopeDescription}   |   Generated: ${new Date().toLocaleString()}   |   ${settings.excelHeaderNote || 'Non-Payroll Attendance & OT Register'}`;
  wsSummary.getCell('D4').font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF71717A' } };

  wsSummary.getRow(1).height = 24;
  wsSummary.getRow(2).height = 18;
  wsSummary.getRow(3).height = 20;
  wsSummary.getRow(4).height = 18;
  wsSummary.getRow(6).height = 4;
  for (let c = 1; c <= 15; c++) {
    wsSummary.getRow(6).getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD_HEX } };
  }

  if (logoId !== null && logoExt) {
    wsSummary.addImage(logoId, {
      tl: { col: 0.25, row: 0.25 },
      ext: logoExt,
    });
  }

  const sumHeaders = [
    'No.',
    'Employee ID',
    'Employee Name',
    'Department',
    'Designation',
    'Present',
    'Absent',
    'Leave',
    'Weekly Off',
    'Half Day',
    'Pending',
    'Normal OT',
    'Holiday OT',
    'Other OT',
    'Total OT (Hrs)',
  ];

  const sumHeaderRow = wsSummary.getRow(8);
  sumHeaderRow.values = sumHeaders;
  sumHeaderRow.height = 25;
  sumHeaderRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BURGUNDY_HEX } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    applyThinBorder(cell);
  });

  const sortedEmployees = [...realEmployees].sort((a, b) => a.id.localeCompare(b.id));
  const summaryStartRow = 9;

  sortedEmployees.forEach((emp, idx) => {
    const empRecs = realRecords.filter((r) => r.employeeId === emp.id);
    let present = 0,
      absent = 0,
      leave = 0,
      weeklyOff = 0,
      halfDay = 0,
      pending = 0;
    let normalOt = 0,
      holidayOt = 0,
      otherOt = 0;

    empRecs.forEach((r) => {
      if (r.attendanceStatus === 'Present') present++;
      else if (r.attendanceStatus === 'Absent') absent++;
      else if (
        r.attendanceStatus === 'Leave' ||
        r.attendanceStatus === 'Annual Leave' ||
        r.attendanceStatus === 'Sick Leave' ||
        r.attendanceStatus === 'Public Holiday'
      ) {
        leave++;
      } else if (r.attendanceStatus === 'Weekly Off') weeklyOff++;
      else if (r.attendanceStatus === 'Half Day') halfDay++;
      else if (r.attendanceStatus === 'Pending') pending++;

      const ot = Number(r.otHours || 0);
      if (r.otType === 'Normal OT') normalOt += ot;
      else if (r.otType === 'Holiday OT') holidayOt += ot;
      else otherOt += ot;
    });

    const rowNum = summaryStartRow + idx;
    const row = wsSummary.getRow(rowNum);
    row.values = [
      idx + 1,
      emp.id,
      emp.name,
      emp.department,
      emp.designation,
      present,
      absent,
      leave,
      weeklyOff,
      halfDay,
      pending,
      normalOt,
      holidayOt,
      otherOt,
      { formula: `SUM(L${rowNum}:N${rowNum})` },
    ];
    row.height = 20;

    row.eachCell((cell, colNumber) => {
      if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_HEX } };
      }
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: colNumber === 15,
        color: { argb: colNumber === 15 ? DEEP_RED_HEX : CHARCOAL_HEX },
      };
      if (colNumber >= 12) {
        cell.numFmt = '0.00';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else if (colNumber >= 6 || colNumber === 1) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
      applyThinBorder(cell);
    });
  });

  const summaryEndRow = summaryStartRow + Math.max(0, sortedEmployees.length - 1);
  const totalRowNum = sortedEmployees.length > 0 ? summaryEndRow + 1 : summaryStartRow;

  if (sortedEmployees.length > 0) {
    const totalRow = wsSummary.getRow(totalRowNum);
    totalRow.values = [
      '',
      'TOTAL',
      `${sortedEmployees.length} Employees`,
      '',
      '',
      { formula: `SUM(F${summaryStartRow}:F${summaryEndRow})` },
      { formula: `SUM(G${summaryStartRow}:G${summaryEndRow})` },
      { formula: `SUM(H${summaryStartRow}:H${summaryEndRow})` },
      { formula: `SUM(I${summaryStartRow}:I${summaryEndRow})` },
      { formula: `SUM(J${summaryStartRow}:J${summaryEndRow})` },
      { formula: `SUM(K${summaryStartRow}:K${summaryEndRow})` },
      { formula: `SUM(L${summaryStartRow}:L${summaryEndRow})` },
      { formula: `SUM(M${summaryStartRow}:M${summaryEndRow})` },
      { formula: `SUM(N${summaryStartRow}:N${summaryEndRow})` },
      { formula: `SUM(O${summaryStartRow}:O${summaryEndRow})` },
    ];
    totalRow.height = 22;
    totalRow.eachCell((cell, colNumber) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_HEX } };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: colNumber === 15 ? BURGUNDY_HEX : CHARCOAL_HEX },
      };
      if (colNumber >= 12) {
        cell.numFmt = '0.00';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else if (colNumber >= 6) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }
      applyThinBorder(cell);
    });
  }

  wsSummary.autoFilter = {
    from: { row: 8, column: 1 },
    to: { row: Math.max(8, summaryEndRow), column: 15 },
  };

  const footerRowSummary = wsSummary.getRow(totalRowNum + 2);
  wsSummary.mergeCells(`A${totalRowNum + 2}:O${totalRowNum + 2}`);
  footerRowSummary.getCell(1).value =
    settings.pdfFooterText || `${settings.legalName} — Official Attendance & OT Workbook`;
  footerRowSummary.getCell(1).font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF71717A' } };

  // =========================================================
  // SHEET 2: DETAILED ATTENDANCE & OT LOG
  // =========================================================
  const wsLog = wb.addWorksheet('Daily Attendance & OT Log', {
    views: [{ state: 'frozen', ySplit: 8 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsLog.columns = [
    { width: 6 },  // A: No.
    { width: 13 }, // B: Date
    { width: 14 }, // C: Employee ID
    { width: 25 }, // D: Employee Name
    { width: 18 }, // E: Department
    { width: 22 }, // F: Designation
    { width: 18 }, // G: Status
    { width: 12 }, // H: OT Hours
    { width: 15 }, // I: OT Type
    { width: 32 }, // J: Remarks
    { width: 18 }, // K: Entered By
    { width: 22 }, // L: Last Updated
  ];

  wsLog.mergeCells('D1:L1');
  wsLog.getCell('D1').value = settings.legalName.toUpperCase();
  wsLog.getCell('D1').font = { name: 'Calibri', size: 15, bold: true, color: { argb: BURGUNDY_HEX } };

  wsLog.mergeCells('D2:L2');
  wsLog.getCell('D2').value = `${settings.address}  |  Tel: ${settings.phone}  |  Email: ${settings.email}  |  Web: ${settings.website}`;
  wsLog.getCell('D2').font = { name: 'Calibri', size: 9.5, color: { argb: 'FF52525B' } };

  wsLog.mergeCells('D3:L3');
  wsLog.getCell('D3').value = `${title.toUpperCase()} — DAILY REGISTER`;
  wsLog.getCell('D3').font = { name: 'Calibri', size: 12, bold: true, color: { argb: CHARCOAL_HEX } };

  wsLog.mergeCells('D4:L4');
  wsLog.getCell('D4').value = `Scope: ${scopeDescription}   |   Records: ${realRecords.length}   |   Generated: ${new Date().toLocaleString()}`;
  wsLog.getCell('D4').font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF71717A' } };

  wsLog.getRow(1).height = 24;
  wsLog.getRow(2).height = 18;
  wsLog.getRow(3).height = 20;
  wsLog.getRow(4).height = 18;
  wsLog.getRow(6).height = 4;
  for (let c = 1; c <= 12; c++) {
    wsLog.getRow(6).getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD_HEX } };
  }

  if (logoId !== null && logoExt) {
    wsLog.addImage(logoId, {
      tl: { col: 0.25, row: 0.25 },
      ext: logoExt,
    });
  }

  const logHeaders = [
    'No.',
    'Date',
    'Employee ID',
    'Employee Name',
    'Department',
    'Designation',
    'Attendance Status',
    'OT Hours',
    'OT Type',
    'Remarks',
    'Entered By',
    'Last Updated',
  ];

  const logHeaderRow = wsLog.getRow(8);
  logHeaderRow.values = logHeaders;
  logHeaderRow.height = 25;
  logHeaderRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BURGUNDY_HEX } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    applyThinBorder(cell);
  });

  const sortedRecords = [...realRecords].sort(
    (a, b) => a.date.localeCompare(b.date) || a.employeeId.localeCompare(b.employeeId)
  );
  const logStartRow = 9;

  sortedRecords.forEach((r, idx) => {
    const rowNum = logStartRow + idx;
    const row = wsLog.getRow(rowNum);
    row.values = [
      idx + 1,
      r.date,
      r.employeeId,
      r.employeeName,
      r.department,
      r.designation,
      r.attendanceStatus,
      Number(r.otHours || 0),
      r.otHours > 0 ? r.otType || 'Normal OT' : '-',
      r.remarks || '',
      r.enteredBy || 'Admin',
      r.lastUpdated ? new Date(r.lastUpdated).toLocaleString() : '',
    ];
    row.height = 19;
    row.eachCell((cell, colNumber) => {
      if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_HEX } };
      }
      cell.font = { name: 'Calibri', size: 10, color: { argb: CHARCOAL_HEX } };
      if (colNumber === 8) {
        cell.numFmt = '0.00';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else if (colNumber === 1 || colNumber === 2 || colNumber === 7) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
      applyThinBorder(cell);
    });
  });

  const logEndRow = logStartRow + Math.max(0, sortedRecords.length - 1);
  const logTotalRowNum = sortedRecords.length > 0 ? logEndRow + 1 : logStartRow;
  if (sortedRecords.length > 0) {
    const logTotalRow = wsLog.getRow(logTotalRowNum);
    logTotalRow.values = [
      '',
      '',
      '',
      '',
      '',
      '',
      'TOTAL OT HOURS:',
      { formula: `SUM(H${logStartRow}:H${logEndRow})` },
      '',
      '',
      '',
      '',
    ];
    logTotalRow.height = 22;
    logTotalRow.eachCell((cell, colNumber) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_HEX } };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: colNumber === 8 ? BURGUNDY_HEX : CHARCOAL_HEX },
      };
      if (colNumber === 8) {
        cell.numFmt = '0.00';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      }
      applyThinBorder(cell);
    });
  }

  wsLog.autoFilter = {
    from: { row: 8, column: 1 },
    to: { row: Math.max(8, logEndRow), column: 12 },
  };

  const logFooterRow = wsLog.getRow(logTotalRowNum + 2);
  wsLog.mergeCells(`A${logTotalRowNum + 2}:L${logTotalRowNum + 2}`);
  logFooterRow.getCell(1).value =
    settings.pdfFooterText || `${settings.legalName} — Official Attendance & OT Log`;
  logFooterRow.getCell(1).font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF71717A' } };

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, `${filename}.xlsx`);
};

export const downloadEmployeeImportTemplate = async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Employee Import Template');
  ws.columns = [
    { header: 'Full Name', key: 'name', width: 26 },
    { header: 'Department', key: 'department', width: 20 },
    { header: 'Designation', key: 'designation', width: 24 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Contact Number', key: 'contactNumber', width: 20 },
    { header: 'Joining Date (YYYY-MM-DD)', key: 'joiningDate', width: 24 },
    { header: 'Username', key: 'username', width: 18 },
    { header: 'Status (Active/Inactive)', key: 'status', width: 22 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BURGUNDY_HEX } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    applyThinBorder(cell);
  });

  ws.addRow({
    name: '',
    department: 'Production',
    designation: 'Machine Operator',
    email: '',
    contactNumber: '+971 50 ',
    joiningDate: new Date().toISOString().split('T')[0],
    username: '',
    status: 'Active',
  });

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, 'Mardas_Employee_Import_Template.xlsx');
};

export const downloadAttendanceImportTemplate = async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Attendance Import Template');
  ws.columns = [
    { header: 'Date (YYYY-MM-DD)', key: 'date', width: 20 },
    { header: 'Employee ID', key: 'employeeId', width: 16 },
    { header: 'Attendance Status', key: 'attendanceStatus', width: 20 },
    { header: 'OT Hours', key: 'otHours', width: 12 },
    { header: 'OT Type', key: 'otType', width: 16 },
    { header: 'Remarks', key: 'remarks', width: 32 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BURGUNDY_HEX } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    applyThinBorder(cell);
  });

  ws.addRow({
    date: new Date().toISOString().split('T')[0],
    employeeId: '',
    attendanceStatus: 'Present',
    otHours: 0,
    otType: 'Normal OT',
    remarks: '',
  });

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, 'Mardas_Attendance_Import_Template.xlsx');
};
