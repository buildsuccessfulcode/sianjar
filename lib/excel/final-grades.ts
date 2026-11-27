import "server-only";

import { Workbook } from "exceljs";

import type { FinalGradesExportData } from "@/data-access/grading";
import {
  ATTENDANCE_POLICY_LABELS,
  FINAL_GRADE_STATUS_LABELS,
  type AttendancePolicy,
  type FinalGradeStatus,
} from "@/db/schema/enums";
import { formatDateTimeId } from "@/lib/date";
import { classLabel, semesterLabel } from "@/lib/utils";

export type FinalGradesWorkbookMeta = {
  generatedAt: Date;
};

type WeightsSnapshot = {
  attendanceWeight: number | null;
  formativeWeight: number | null;
  summativeWeight: number | null;
  attendancePolicy: string | null;
  rounding: number | null;
};

const COLORS = {
  primary: "FF4338CA",
  primarySoft: "FFEEF2FF",
  title: "FF312E81",
  text: "FF0F172A",
  muted: "FF64748B",
  border: "FFE2E8F0",
  zebra: "FFF8FAFC",
  white: "FFFFFFFF",
};

const COLUMN_COUNT = 9;
const HEADER_ROW = 6;
const LAST_COLUMN = "I";

function parseWeights(value: unknown): WeightsSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const number = (key: string) => {
    const parsed = Number(record[key]);
    return Number.isFinite(parsed) ? parsed : null;
  };
  return {
    attendanceWeight: number("attendanceWeight"),
    formativeWeight: number("formativeWeight"),
    summativeWeight: number("summativeWeight"),
    attendancePolicy:
      typeof record.attendancePolicy === "string"
        ? record.attendancePolicy
        : null,
    rounding: number("rounding"),
  };
}

function policyLabel(value: string | null) {
  if (!value) return null;
  return value in ATTENDANCE_POLICY_LABELS
    ? ATTENDANCE_POLICY_LABELS[value as AttendancePolicy]
    : value;
}

function scoreCell(value: number | null) {
  return value === null ? "-" : value;
}

function statusLabel(statuses: FinalGradeStatus[]) {
  return statuses.map((status) => FINAL_GRADE_STATUS_LABELS[status]).join(" / ");
}

function buildSheet(
  workbook: Workbook,
  data: FinalGradesExportData,
  meta: FinalGradesWorkbookMeta,
) {
  const worksheet = workbook.addWorksheet("Nilai Akhir", {
    views: [{ state: "frozen", ySplit: HEADER_ROW }],
  });

  const widths = [6, 16, 32, 6, 12, 12, 12, 14, 12];
  worksheet.columns = widths.map((width) => ({ width }));

  worksheet.mergeCells(`A1:${LAST_COLUMN}1`);
  const title = worksheet.getCell("A1");
  title.value = "DAFTAR NILAI AKHIR RAPOR";
  title.font = { size: 18, bold: true, color: { argb: COLORS.title } };
  title.alignment = { vertical: "middle" };
  worksheet.getRow(1).height = 32;

  worksheet.mergeCells(`A2:${LAST_COLUMN}2`);
  const subtitle = worksheet.getCell("A2");
  subtitle.value = `${classLabel(data.context)} • ${data.context.subjectName} (${data.context.subjectCode})`;
  subtitle.font = { size: 12, bold: true, color: { argb: COLORS.text } };
  subtitle.alignment = { vertical: "middle" };

  const statuses = [...new Set(data.rows.map((row) => row.status))];
  worksheet.mergeCells(`A3:${LAST_COLUMN}3`);
  const metaRow = worksheet.getCell("A3");
  metaRow.value = [
    semesterLabel(data.context.semesterName, data.context.academicYearName),
    `Guru: ${data.teacherNames || "-"}`,
    `Status: ${statusLabel(statuses)}`,
    `Dibuat: ${formatDateTimeId(meta.generatedAt)}`,
  ].join("   •   ");
  metaRow.font = { size: 10, color: { argb: COLORS.muted } };
  metaRow.alignment = { wrapText: true };

  const weights = parseWeights(data.weightsSnapshot);
  const policy = policyLabel(weights?.attendancePolicy ?? null);
  const weightParts = weights
    ? [
        weights.attendanceWeight !== null
          ? `Absensi ${weights.attendanceWeight}%`
          : null,
        weights.formativeWeight !== null
          ? `Formatif ${weights.formativeWeight}%`
          : null,
        weights.summativeWeight !== null
          ? `Sumatif ${weights.summativeWeight}%`
          : null,
        policy ? `Kebijakan absensi: ${policy}` : null,
        weights.rounding !== null
          ? `Pembulatan ${weights.rounding} desimal`
          : null,
      ].filter(Boolean)
    : [];

  worksheet.mergeCells(`A4:${LAST_COLUMN}4`);
  const weightsRow = worksheet.getCell("A4");
  weightsRow.value =
    weightParts.length > 0
      ? `Bobot snapshot — ${weightParts.join(" • ")}`
      : "Bobot snapshot tidak tersedia.";
  weightsRow.font = { size: 10, italic: true, color: { argb: COLORS.muted } };
  weightsRow.alignment = { wrapText: true };

  const headers = [
    "No",
    "NISN",
    "Nama Siswa",
    "L/P",
    "Formatif",
    "Sumatif",
    "Absensi",
    "Nilai Akhir",
    "Status",
  ];
  const headerRow = worksheet.getRow(HEADER_ROW);
  headerRow.values = headers;
  headerRow.height = 32;
  headerRow.font = { bold: true, color: { argb: COLORS.white }, size: 11 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: COLORS.primary },
  };
  headerRow.alignment = {
    vertical: "middle",
    horizontal: "center",
    wrapText: true,
  };

  data.rows.forEach((row, index) => {
    const rowNumber = HEADER_ROW + 1 + index;
    const excelRow = worksheet.getRow(rowNumber);
    excelRow.height = 22;
    excelRow.values = [
      index + 1,
      row.nisn,
      row.studentName,
      row.gender,
      scoreCell(row.formativeScore),
      scoreCell(row.summativeScore),
      scoreCell(row.attendanceScore),
      row.finalScore,
      FINAL_GRADE_STATUS_LABELS[row.status],
    ];

    if (index % 2 === 1) {
      excelRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: COLORS.zebra },
      };
    }

    for (let column = 1; column <= COLUMN_COUNT; column += 1) {
      const cell = excelRow.getCell(column);
      cell.border = {
        bottom: { style: "thin", color: { argb: COLORS.border } },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal:
          column === 1 || column === 4 || column === 9 ? "center" : "left",
        wrapText: column === 3,
      };
    }

    for (let column = 5; column <= 8; column += 1) {
      excelRow.getCell(column).numFmt = "0.00";
      excelRow.getCell(column).alignment = {
        vertical: "middle",
        horizontal: "right",
      };
    }

    excelRow.getCell(8).font = { bold: true, color: { argb: COLORS.text } };
  });

  const lastRow = Math.max(HEADER_ROW + data.rows.length, HEADER_ROW);
  worksheet.autoFilter = `A${HEADER_ROW}:${LAST_COLUMN}${lastRow}`;

  const noteRow = lastRow + 2;
  worksheet.mergeCells(`A${noteRow}:${LAST_COLUMN}${noteRow}`);
  const note = worksheet.getCell(`A${noteRow}`);
  note.value =
    "Nilai diambil dari snapshot final_grades saat finalisasi. Dokumen ini hanya tersedia untuk nilai berstatus FINAL/LOCKED; setelah unlock, unduh ulang setelah difinalisasi kembali.";
  note.font = { italic: true, size: 9, color: { argb: COLORS.muted } };
  note.alignment = { wrapText: true };

  return worksheet;
}

export async function buildFinalGradesWorkbook(
  data: FinalGradesExportData,
  meta: FinalGradesWorkbookMeta,
) {
  const workbook = new Workbook();
  workbook.creator = "SiJAR";
  workbook.created = meta.generatedAt;
  workbook.modified = meta.generatedAt;
  workbook.properties.date1904 = false;

  buildSheet(workbook, data, meta);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
