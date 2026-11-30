import "server-only";

import { Workbook, type Cell, type Worksheet } from "exceljs";

import type { ClassFinalGradesMatrix } from "@/data-access/grading";
import {
  ATTENDANCE_POLICY_LABELS,
  FINAL_GRADE_STATUS_LABELS,
  type AttendancePolicy,
  type FinalGradeStatus,
} from "@/db/schema/enums";
import { formatDateTimeId } from "@/lib/date";
import { classLabel, semesterLabel } from "@/lib/utils";

export type ClassFinalGradesWorkbookMeta = {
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
  title: "FF312E81",
  text: "FF0F172A",
  muted: "FF64748B",
  border: "FFE2E8F0",
  zebra: "FFF8FAFC",
  warning: "FFFEF3C7",
  white: "FFFFFFFF",
};

const HEADER_ROW = 6;
const IDENTITY_COLUMNS = 4;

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

function weightSummary(weights: WeightsSnapshot | null) {
  if (!weights) return "-";
  const policy = policyLabel(weights.attendancePolicy);
  return [
    weights.attendanceWeight !== null
      ? `Absensi ${weights.attendanceWeight}%`
      : null,
    weights.formativeWeight !== null
      ? `Formatif ${weights.formativeWeight}%`
      : null,
    weights.summativeWeight !== null
      ? `Sumatif ${weights.summativeWeight}%`
      : null,
    policy ? `Kebijakan ${policy}` : null,
    weights.rounding !== null ? `Pembulatan ${weights.rounding}` : null,
  ]
    .filter(Boolean)
    .join(" • ");
}

function statusLabel(status: FinalGradeStatus | null) {
  return status ? FINAL_GRADE_STATUS_LABELS[status] : "-";
}

function writeTitleBlock(
  worksheet: Worksheet,
  matrix: ClassFinalGradesMatrix,
  meta: ClassFinalGradesWorkbookMeta,
  title: string,
  columnCount: number,
) {
  worksheet.mergeCells(1, 1, 1, columnCount);
  const titleCell = worksheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { size: 18, bold: true, color: { argb: COLORS.title } };
  titleCell.alignment = { vertical: "middle" };
  worksheet.getRow(1).height = 32;

  worksheet.mergeCells(2, 1, 2, columnCount);
  const subtitle = worksheet.getCell(2, 1);
  subtitle.value = `${classLabel(matrix.context)} • ${matrix.context.departmentName}`;
  subtitle.font = { size: 12, bold: true, color: { argb: COLORS.text } };

  worksheet.mergeCells(3, 1, 3, columnCount);
  const metaCell = worksheet.getCell(3, 1);
  metaCell.value = [
    semesterLabel(matrix.context.semesterName, matrix.context.academicYearName),
    `Wali kelas: ${matrix.context.homeroomTeacherName ?? "-"}`,
    `Dibuat: ${formatDateTimeId(meta.generatedAt)}`,
  ].join("   •   ");
  metaCell.font = { size: 10, color: { argb: COLORS.muted } };
  metaCell.alignment = { wrapText: true };
}

function styleHeaderRow(worksheet: Worksheet, values: (string | number)[]) {
  const headerRow = worksheet.getRow(HEADER_ROW);
  headerRow.values = values;
  headerRow.height = 34;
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
}

function styleBodyCell(cell: Cell, center = false) {
  cell.border = { bottom: { style: "thin", color: { argb: COLORS.border } } };
  cell.alignment = {
    vertical: "middle",
    horizontal: center ? "center" : "left",
    wrapText: true,
  };
}

function buildRekapSheet(
  workbook: Workbook,
  matrix: ClassFinalGradesMatrix,
  meta: ClassFinalGradesWorkbookMeta,
) {
  const columnCount = IDENTITY_COLUMNS + matrix.subjects.length;
  const worksheet = workbook.addWorksheet("Rekap Nilai", {
    views: [
      { state: "frozen", ySplit: HEADER_ROW, xSplit: IDENTITY_COLUMNS },
    ],
  });
  worksheet.columns = [
    { width: 6 },
    { width: 16 },
    { width: 30 },
    { width: 6 },
    ...matrix.subjects.map(() => ({ width: 14 })),
  ];

  writeTitleBlock(
    worksheet,
    matrix,
    meta,
    "REKAP NILAI AKHIR UNTUK RAPOR",
    columnCount,
  );

  worksheet.mergeCells(4, 1, 4, columnCount);
  const summaryCell = worksheet.getCell(4, 1);
  summaryCell.value = `Mapel: ${matrix.summary.subjectCount} • Siswa: ${matrix.summary.studentCount} • Belum lengkap: ${matrix.summary.incompleteSubjectCount} mapel (${matrix.summary.missingCellCount} sel kosong)`;
  summaryCell.font = { size: 10, italic: true, color: { argb: COLORS.muted } };

  styleHeaderRow(worksheet, [
    "No",
    "NISN",
    "Nama Siswa",
    "L/P",
    ...matrix.subjects.map((subject) => subject.name),
  ]);

  matrix.students.forEach((student, index) => {
    const rowNumber = HEADER_ROW + 1 + index;
    const excelRow = worksheet.getRow(rowNumber);
    excelRow.height = 22;
    const values: (string | number)[] = [index + 1, student.nisn, student.name, student.gender];
    for (const subject of matrix.subjects) {
      const cell = matrix.cells.get(student.id)?.get(subject.id);
      values.push(cell?.finalScore ?? "");
    }
    excelRow.values = values;

    if (index % 2 === 1) {
      excelRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: COLORS.zebra },
      };
    }

    for (let column = 1; column <= columnCount; column += 1) {
      const cell = excelRow.getCell(column);
      styleBodyCell(cell, column === 1 || column === 4);
      if (column > IDENTITY_COLUMNS) {
        cell.numFmt = "0.##";
        cell.alignment = { vertical: "middle", horizontal: "right" };
        const subject = matrix.subjects[column - IDENTITY_COLUMNS - 1];
        const grade = matrix.cells.get(student.id)?.get(subject.id);
        if (!grade) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: COLORS.warning },
          };
        }
      }
    }
  });

  const lastRow = Math.max(HEADER_ROW + matrix.students.length, HEADER_ROW);
  worksheet.autoFilter = {
    from: { row: HEADER_ROW, column: 1 },
    to: { row: lastRow, column: columnCount },
  };

  const noteRow = lastRow + 2;
  worksheet.mergeCells(noteRow, 1, noteRow, columnCount);
  const note = worksheet.getCell(noteRow, 1);
  note.value =
    "Nilai diambil dari snapshot finalisasi (FINAL/LOCKED). Sel bertanda kosong/kuning berarti mapel belum difinalisasi.";
  note.font = { italic: true, size: 9, color: { argb: COLORS.muted } };
  note.alignment = { wrapText: true };
}

function buildStatusSheet(
  workbook: Workbook,
  matrix: ClassFinalGradesMatrix,
  meta: ClassFinalGradesWorkbookMeta,
) {
  const columnCount = IDENTITY_COLUMNS + matrix.subjects.length;
  const worksheet = workbook.addWorksheet("Status Finalisasi", {
    views: [
      { state: "frozen", ySplit: HEADER_ROW, xSplit: IDENTITY_COLUMNS },
    ],
  });
  worksheet.columns = [
    { width: 6 },
    { width: 16 },
    { width: 30 },
    { width: 6 },
    ...matrix.subjects.map(() => ({ width: 12 })),
  ];

  writeTitleBlock(
    worksheet,
    matrix,
    meta,
    "STATUS FINALISASI NILAI",
    columnCount,
  );

  styleHeaderRow(worksheet, [
    "No",
    "NISN",
    "Nama Siswa",
    "L/P",
    ...matrix.subjects.map((subject) => subject.code),
  ]);

  matrix.students.forEach((student, index) => {
    const rowNumber = HEADER_ROW + 1 + index;
    const excelRow = worksheet.getRow(rowNumber);
    excelRow.height = 22;
    const values: (string | number)[] = [index + 1, student.nisn, student.name, student.gender];
    for (const subject of matrix.subjects) {
      const cell = matrix.cells.get(student.id)?.get(subject.id);
      values.push(statusLabel(cell?.status ?? null));
    }
    excelRow.values = values;

    for (let column = 1; column <= columnCount; column += 1) {
      const cell = excelRow.getCell(column);
      styleBodyCell(cell, column === 1 || column === 4 || column > IDENTITY_COLUMNS);
      if (column > IDENTITY_COLUMNS) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
        const subject = matrix.subjects[column - IDENTITY_COLUMNS - 1];
        const grade = matrix.cells.get(student.id)?.get(subject.id);
        if (!grade) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: COLORS.warning },
          };
        }
      }
    }
  });
}

function buildDetailSheet(
  workbook: Workbook,
  matrix: ClassFinalGradesMatrix,
  meta: ClassFinalGradesWorkbookMeta,
) {
  const headers = [
    "No",
    "NISN",
    "Nama Siswa",
    "Mapel",
    "Kode",
    "Formatif",
    "Sumatif",
    "Absensi",
    "Nilai Akhir",
    "Status",
    "Bobot",
  ];
  const columnCount = headers.length;
  const worksheet = workbook.addWorksheet("Detail Komponen", {
    views: [{ state: "frozen", ySplit: HEADER_ROW }],
  });
  worksheet.columns = [
    { width: 6 },
    { width: 16 },
    { width: 28 },
    { width: 26 },
    { width: 10 },
    { width: 11 },
    { width: 11 },
    { width: 11 },
    { width: 12 },
    { width: 12 },
    { width: 42 },
  ];

  writeTitleBlock(
    worksheet,
    matrix,
    meta,
    "DETAIL KOMPONEN NILAI",
    columnCount,
  );

  styleHeaderRow(worksheet, headers);

  let rowNumber = HEADER_ROW + 1;
  let counter = 0;
  for (const student of matrix.students) {
    for (const subject of matrix.subjects) {
      const cell = matrix.cells.get(student.id)?.get(subject.id);
      if (!cell) continue;
      counter += 1;
      const excelRow = worksheet.getRow(rowNumber);
      excelRow.height = 22;
      excelRow.values = [
        counter,
        student.nisn,
        student.name,
        subject.name,
        subject.code,
        cell.formativeScore ?? "",
        cell.summativeScore ?? "",
        cell.attendanceScore ?? "",
        cell.finalScore ?? "",
        statusLabel(cell.status),
        weightSummary(parseWeights(matrix.weightsBySubject.get(subject.id))),
      ];

      if (counter % 2 === 0) {
        excelRow.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: COLORS.zebra },
        };
      }

      for (let column = 1; column <= columnCount; column += 1) {
        const excelCell = excelRow.getCell(column);
        styleBodyCell(excelCell, column === 1 || column === 5 || column === 10);
        if (column >= 6 && column <= 9) {
          excelCell.numFmt = "0.##";
          excelCell.alignment = { vertical: "middle", horizontal: "right" };
        }
      }
      rowNumber += 1;
    }
  }

  const lastRow = Math.max(rowNumber - 1, HEADER_ROW);
  worksheet.autoFilter = {
    from: { row: HEADER_ROW, column: 1 },
    to: { row: lastRow, column: columnCount },
  };
}

export async function buildClassFinalGradesWorkbook(
  matrix: ClassFinalGradesMatrix,
  meta: ClassFinalGradesWorkbookMeta,
) {
  const workbook = new Workbook();
  workbook.creator = "SiJAR";
  workbook.created = meta.generatedAt;
  workbook.modified = meta.generatedAt;
  workbook.properties.date1904 = false;

  buildRekapSheet(workbook, matrix, meta);
  buildStatusSheet(workbook, matrix, meta);
  buildDetailSheet(workbook, matrix, meta);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
