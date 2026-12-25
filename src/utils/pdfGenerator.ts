import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Employee, AttendanceRecord, CompanySettings } from '../types';
import { OFFICIAL_LOGO_URL } from '../mockData';

export interface LoadedLogo {
  dataUrl: string;
  base64: string;
  width: number;
  height: number;
}

export async function loadImageForExport(url: string): Promise<LoadedLogo | null> {
  const candidates = [url, OFFICIAL_LOGO_URL].filter(Boolean);
  for (const src of candidates) {
    try {
      const result = await new Promise<LoadedLogo | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || 400;
            canvas.height = img.naturalHeight || 120;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
            const base64 = dataUrl.split(',')[1] || '';
            resolve({
              dataUrl,
              base64,
              width: canvas.width,
              height: canvas.height,
            });
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = src;
      });
      if (result) return result;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function formatMonthLabel(monthKey: string): { monthName: string; year: string; full: string } {
  if (/^\d{4}-\d{2}$/.test(monthKey)) {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    const monthName = d.toLocaleString('en-US', { month: 'long' });
    return { monthName, year: String(y), full: `${monthName} ${y}` };
  }
  return { monthName: monthKey, year: '', full: monthKey };
}

function getDayName(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

// Corporate Palette (§11)
const BURGUNDY: [number, number, number] = [100, 26, 22]; // #641A16
const DEEP_RED: [number, number, number] = [129, 37, 30]; // #81251E
const CHARCOAL: [number, number, number] = [41, 41, 41]; // #292929
const MUTED_GOLD: [number, number, number] = [185, 154, 98]; // #B99A62
const LIGHT_GREY: [number, number, number] = [243, 243, 243]; // #F3F3F3
const MUTED_TEXT: [number, number, number] = [95, 95, 95];

function drawPdfHeader(
  doc: jsPDF,
  pageWidth: number,
  logo: LoadedLogo | null,
  settings: CompanySettings,
  reportSubtitle: string
) {
  const headerH = 33;
  doc.setFillColor(...BURGUNDY);
  doc.rect(0, 0, pageWidth, headerH, 'F');

  // Muted Gold accent underline
  doc.setFillColor(...MUTED_GOLD);
  doc.rect(0, headerH, pageWidth, 1.3, 'F');

  if (logo) {
    const plateX = 14;
    const plateY = 5.5;
    const plateW = 46;
    const plateH = 22;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(plateX, plateY, plateW, plateH, 1.5, 1.5, 'F');

    const maxW = plateW - 4;
    const maxH = plateH - 4;
    const ratio = Math.min(maxW / logo.width, maxH / logo.height);
    const drawW = logo.width * ratio;
    const drawH = logo.height * ratio;
    doc.addImage(
      logo.dataUrl,
      'JPEG',
      plateX + (plateW - drawW) / 2,
      plateY + (plateH - drawH) / 2,
      drawW,
      drawH
    );
  }

  const textX = logo ? 66 : 14;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(settings.legalName.toUpperCase(), textX, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(settings.address, textX, 17);
  doc.text(
    `Tel: ${settings.phone}   |   Email: ${settings.email}   |   Web: ${settings.website}`,
    textX,
    21.8
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 243, 214);
  doc.text(reportSubtitle.toUpperCase(), textX, 28);
}

interface IndividualReportOptions {
  employee: Employee;
  records: AttendanceRecord[];
  monthKey: string;
  periodLabel?: string;
  settings: CompanySettings;
  preparedBy?: string;
}

export const generateEmployeePdfReport = async ({
  employee,
  records,
  monthKey,
  periodLabel,
  settings,
  preparedBy = 'HR / Admin',
}: IndividualReportOptions) => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297

  const logo = await loadImageForExport(settings.logoUrl);
  const isMonthKey = /^\d{4}-\d{2}$/.test(monthKey);
  const period = isMonthKey
    ? formatMonthLabel(monthKey)
    : { monthName: periodLabel || monthKey || 'Custom Range', year: '-', full: periodLabel || monthKey || 'Custom Date Range' };

  const empRecords = records
    .filter((r) => !r.isDemo && r.employeeId === employee.id && (!isMonthKey || r.date.startsWith(monthKey)))
    .sort((a, b) => a.date.localeCompare(b.date));

  let presentDays = 0;
  let absentDays = 0;
  let weeklyOffDays = 0;
  let leaveDays = 0;
  let halfDays = 0;
  let pendingDays = 0;
  let normalOt = 0;
  let holidayOt = 0;
  let otherOt = 0;

  empRecords.forEach((r) => {
    if (r.attendanceStatus === 'Present') presentDays++;
    else if (r.attendanceStatus === 'Absent') absentDays++;
    else if (r.attendanceStatus === 'Weekly Off') weeklyOffDays++;
    else if (
      r.attendanceStatus === 'Leave' ||
      r.attendanceStatus === 'Annual Leave' ||
      r.attendanceStatus === 'Sick Leave' ||
      r.attendanceStatus === 'Public Holiday'
    ) {
      leaveDays++;
    } else if (r.attendanceStatus === 'Half Day') halfDays++;
    else if (r.attendanceStatus === 'Pending') pendingDays++;

    const ot = Number(r.otHours || 0);
    if (r.otType === 'Normal OT') normalOt += ot;
    else if (r.otType === 'Holiday OT') holidayOt += ot;
    else if (r.otType === 'Other') otherOt += ot;
  });

  const totalOt = normalOt + holidayOt + otherOt;

  drawPdfHeader(
    doc,
    pageWidth,
    logo,
    settings,
    `INDIVIDUAL ATTENDANCE & OVERTIME STATEMENT — ${period.full}`
  );

  // Employee Profile Box (14..196 => width 182)
  doc.setFillColor(...LIGHT_GREY);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(14, 39, pageWidth - 28, 29, 1.5, 1.5, 'FD');

  doc.setTextColor(...BURGUNDY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('EMPLOYEE PROFILE & REPORTING PERIOD', 18, 45);

  doc.setTextColor(...CHARCOAL);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Employee Name: ${employee.name}`, 18, 51.5);
  doc.text(`Employee ID: ${employee.id}`, 18, 57);
  doc.text(`Account Status: ${employee.status}`, 18, 62.5);

  doc.text(`Department: ${employee.department}`, 88, 51.5);
  doc.text(`Designation: ${employee.designation}`, 88, 57);
  doc.text(`Joining Date: ${employee.joiningDate}`, 88, 62.5);

  doc.setFont('helvetica', 'bold');
  doc.text(`Month: ${period.monthName}`, pageWidth - 18, 51.5, { align: 'right' });
  doc.text(`Year: ${period.year || '-'}`, pageWidth - 18, 57, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(`Logged Days: ${empRecords.length}`, pageWidth - 18, 62.5, { align: 'right' });

  // Monthly Summary Table (182mm total width)
  doc.setTextColor(...CHARCOAL);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('MONTHLY ATTENDANCE & OVERTIME SUMMARY', 14, 76);

  autoTable(doc, {
    startY: 79,
    margin: { left: 14, right: 14 },
    head: [['Present', 'Absent', 'Leave', 'Weekly Off', 'Half Day', 'Pending', 'Normal OT', 'Holiday OT', 'Total OT']],
    body: [
      [
        `${presentDays} d`,
        `${absentDays} d`,
        `${leaveDays} d`,
        `${weeklyOffDays} d`,
        `${halfDays} d`,
        `${pendingDays} d`,
        `${normalOt.toFixed(2)} h`,
        `${holidayOt.toFixed(2)} h`,
        `${totalOt.toFixed(2)} h`,
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: LIGHT_GREY,
      textColor: CHARCOAL,
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      lineColor: [212, 212, 216],
      lineWidth: 0.2,
    },
    bodyStyles: {
      fontSize: 8.5,
      fontStyle: 'bold',
      textColor: CHARCOAL,
      halign: 'center',
      cellPadding: 3,
      lineColor: [212, 212, 216],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 19 },
      1: { cellWidth: 19 },
      2: { cellWidth: 19 },
      3: { cellWidth: 21 },
      4: { cellWidth: 19 },
      5: { cellWidth: 19 },
      6: { cellWidth: 22 },
      7: { cellWidth: 22 },
      8: { cellWidth: 22, textColor: BURGUNDY },
    },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 100;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...CHARCOAL);
  doc.text('DAILY ATTENDANCE & OVERTIME LOG', 14, afterSummaryY + 8.5);

  const tableRows =
    empRecords.length > 0
      ? empRecords.map((r, idx) => [
          idx + 1,
          r.date,
          getDayName(r.date),
          r.attendanceStatus,
          r.otHours > 0 ? `${Number(r.otHours).toFixed(2)} hrs` : '0.00',
          r.otHours > 0 ? r.otType || 'Normal OT' : '-',
          r.remarks || '-',
        ])
      : [['-', '-', '-', 'No records recorded for this period', '-', '-', '-']];

  autoTable(doc, {
    startY: afterSummaryY + 11.5,
    margin: { left: 14, right: 14, bottom: 24 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    head: [['#', 'Date', 'Day', 'Attendance Status', 'OT Hours', 'OT Type', 'Remarks']],
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: BURGUNDY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    bodyStyles: {
      fontSize: 7.8,
      textColor: CHARCOAL,
      cellPadding: 2.3,
    },
    alternateRowStyles: {
      fillColor: LIGHT_GREY,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 23 },
      2: { cellWidth: 13 },
      3: { cellWidth: 30 },
      4: { cellWidth: 20, halign: 'right' },
      5: { cellWidth: 24 },
      6: { cellWidth: 63 },
    },
  });

  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 140;
  if (afterTableY > pageHeight - 48) {
    doc.addPage();
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);

    if (i === pageCount) {
      const sigY = pageHeight - 36;
      doc.setFontSize(8);
      doc.setTextColor(...CHARCOAL);
      const colW = (pageWidth - 28) / 4;
      const labels = [
        { title: 'Prepared By', sub: preparedBy },
        { title: 'Checked By (HR)', sub: 'HR Department' },
        { title: 'Employee Signature', sub: employee.name },
        { title: 'Authorized Signature', sub: 'Management' },
      ];

      labels.forEach((lbl, idx) => {
        const x = 14 + idx * colW;
        doc.setDrawColor(161, 161, 170);
        doc.line(x, sigY, x + colW - 6, sigY);
        doc.setFont('helvetica', 'bold');
        doc.text(lbl.title, x, sigY + 4.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...MUTED_TEXT);
        doc.text(lbl.sub.slice(0, 26), x, sigY + 9);
        doc.setTextColor(...CHARCOAL);
      });
    }

    // Footer bar on every page
    doc.setDrawColor(212, 212, 216);
    doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED_TEXT);
    const footerNote =
      settings.pdfFooterText ||
      `${settings.legalName} — Official Attendance & OT Record`;
    doc.text(footerNote, 14, pageHeight - 10);
    doc.text(
      `Generated ${new Date().toLocaleDateString()}  |  Page ${i} of ${pageCount}`,
      pageWidth - 14,
      pageHeight - 10,
      { align: 'right' }
    );
  }

  const safeName = employee.name.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Mardas_${employee.id}_${safeName}_${monthKey}.pdf`);
};

interface CombinedReportOptions {
  employees: Employee[];
  records: AttendanceRecord[];
  monthKey: string;
  periodLabel?: string;
  departmentFilter: string;
  settings: CompanySettings;
  preparedBy?: string;
}

export const generateCombinedMonthlyPdfReport = async ({
  employees,
  records,
  monthKey,
  periodLabel,
  departmentFilter,
  settings,
  preparedBy = 'System Admin',
}: CombinedReportOptions) => {
  // A4 Landscape (297mm x 210mm) ensures zero cramped/cut-off columns for full company matrix
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth(); // 297
  const pageHeight = doc.internal.pageSize.getHeight(); // 210
  const logo = await loadImageForExport(settings.logoUrl);
  const isMonthKey = /^\d{4}-\d{2}$/.test(monthKey);
  const period = isMonthKey
    ? formatMonthLabel(monthKey)
    : { monthName: periodLabel || monthKey || 'Custom Range', year: '-', full: periodLabel || monthKey || 'Custom Date Range' };

  const filteredEmployees = employees.filter(
    (e) => !e.isDemo && (departmentFilter === 'All' || e.department === departmentFilter)
  );
  const monthRecords = records.filter(
    (r) =>
      !r.isDemo &&
      (!isMonthKey || r.date.startsWith(monthKey)) &&
      (departmentFilter === 'All' || r.department === departmentFilter)
  );

  drawPdfHeader(
    doc,
    pageWidth,
    logo,
    settings,
    `COMBINED ATTENDANCE & OT REPORT — ${period.full}`
  );

  doc.setTextColor(...CHARCOAL);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Department Scope: ${departmentFilter}   |   Employees Included: ${filteredEmployees.length}   |   Prepared By: ${preparedBy}`,
    14,
    41
  );

  let grandPresent = 0;
  let grandAbsent = 0;
  let grandLeave = 0;
  let grandOff = 0;
  let grandHalf = 0;
  let grandPending = 0;
  let grandNormalOt = 0;
  let grandHolidayOt = 0;
  let grandOtherOt = 0;
  let grandTotalOt = 0;

  const rows: Array<(string | number)[]> = filteredEmployees.map((emp, idx) => {
    const empRecs = monthRecords.filter((r) => r.employeeId === emp.id);
    let p = 0,
      a = 0,
      l = 0,
      w = 0,
      h = 0,
      pend = 0,
      nOt = 0,
      hOt = 0,
      oOt = 0,
      totOt = 0;

    empRecs.forEach((r) => {
      if (r.attendanceStatus === 'Present') p++;
      else if (r.attendanceStatus === 'Absent') a++;
      else if (
        r.attendanceStatus === 'Leave' ||
        r.attendanceStatus === 'Annual Leave' ||
        r.attendanceStatus === 'Sick Leave' ||
        r.attendanceStatus === 'Public Holiday'
      ) {
        l++;
      } else if (r.attendanceStatus === 'Weekly Off') w++;
      else if (r.attendanceStatus === 'Half Day') h++;
      else if (r.attendanceStatus === 'Pending') pend++;

      const ot = Number(r.otHours || 0);
      totOt += ot;
      if (r.otType === 'Normal OT') nOt += ot;
      else if (r.otType === 'Holiday OT') hOt += ot;
      else oOt += ot;
    });

    grandPresent += p;
    grandAbsent += a;
    grandLeave += l;
    grandOff += w;
    grandHalf += h;
    grandPending += pend;
    grandNormalOt += nOt;
    grandHolidayOt += hOt;
    grandOtherOt += oOt;
    grandTotalOt += totOt;

    return [
      idx + 1,
      emp.id,
      emp.name,
      emp.department,
      emp.designation,
      p,
      a,
      l,
      w,
      h,
      pend,
      nOt.toFixed(2),
      hOt.toFixed(2),
      oOt.toFixed(2),
      totOt.toFixed(2),
    ];
  });

  if (filteredEmployees.length > 0) {
    rows.push([
      '',
      'TOTAL',
      `${filteredEmployees.length} Employees`,
      departmentFilter,
      '',
      grandPresent,
      grandAbsent,
      grandLeave,
      grandOff,
      grandHalf,
      grandPending,
      grandNormalOt.toFixed(2),
      grandHolidayOt.toFixed(2),
      grandOtherOt.toFixed(2),
      grandTotalOt.toFixed(2),
    ]);
  } else {
    rows.push(['-', '-', 'No active employee records found for this scope.', '-', '-', 0, 0, 0, 0, 0, 0, '0.00', '0.00', '0.00', '0.00']);
  }

  // Printable width = 297 - 28 = 269mm
  autoTable(doc, {
    startY: 45,
    margin: { left: 14, right: 14, bottom: 22 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    head: [
      [
        '#',
        'Emp ID',
        'Employee Name',
        'Department',
        'Designation',
        'Pres',
        'Abs',
        'Leave',
        'W.Off',
        'Half',
        'Pend',
        'Normal OT',
        'Holiday OT',
        'Other OT',
        'Total OT',
      ],
    ],
    body: rows,
    theme: 'striped',
    headStyles: {
      fillColor: BURGUNDY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: CHARCOAL,
      cellPadding: 2.2,
    },
    alternateRowStyles: {
      fillColor: LIGHT_GREY,
    },
    didParseCell: (hookData) => {
      if (filteredEmployees.length > 0 && hookData.section === 'body' && hookData.row.index === rows.length - 1) {
        hookData.cell.styles.fillColor = [235, 235, 238];
        hookData.cell.styles.fontStyle = 'bold';
        if (hookData.column.index === 14) {
          hookData.cell.styles.textColor = DEEP_RED;
        }
      }
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 21 },
      2: { cellWidth: 42 },
      3: { cellWidth: 28 },
      4: { cellWidth: 34 },
      5: { cellWidth: 12, halign: 'center' },
      6: { cellWidth: 12, halign: 'center' },
      7: { cellWidth: 12, halign: 'center' },
      8: { cellWidth: 13, halign: 'center' },
      9: { cellWidth: 11, halign: 'center' },
      10: { cellWidth: 12, halign: 'center' },
      11: { cellWidth: 16, halign: 'right' },
      12: { cellWidth: 16, halign: 'right' },
      13: { cellWidth: 15, halign: 'right' },
      14: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
    },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(212, 212, 216);
    doc.line(14, pageHeight - 15, pageWidth - 14, pageHeight - 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(
      settings.pdfFooterText || `${settings.legalName} — Combined Attendance & OT Summary`,
      14,
      pageHeight - 10
    );
    doc.text(
      `Generated ${new Date().toLocaleDateString()}  |  Page ${i} of ${pageCount}`,
      pageWidth - 14,
      pageHeight - 10,
      { align: 'right' }
    );
  }

  doc.save(`Mardas_Combined_Report_${departmentFilter}_${monthKey}.pdf`);
};
