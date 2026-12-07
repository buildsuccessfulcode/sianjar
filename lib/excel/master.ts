import "server-only";

import { Workbook } from "exceljs";

import {
  ENROLLMENT_STATUS_LABELS,
  type EnrollmentStatus,
  type Gender,
} from "@/db/schema/enums";
import { formatDateTimeId } from "@/lib/date";

type CellValue = string | number | null;

type ExportColumn = {
  header: string;
  key: string;
  width: number;
  align?: "left" | "center" | "right";
};

export type MasterExportMeta = {
  generatedAt: Date;
  filters: { label: string; value: string }[];
};

export type StudentExportRow = {
  nisn: string;
  name: string;
  gender: Gender;
  birthDate: string | null;
  className: string | null;
  enrollmentStatus: EnrollmentStatus | null;
  isActive: boolean;
};

export type TeacherExportRow = {
  name: string;
  email: string;
  nip: string | null;
  subjectCodes: string[];
  isActive: boolean;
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

const GENDER_LABELS: Record<Gender, string> = {
  L: "Laki-laki",
  P: "Perempuan",
};

function addTableSheet(
  workbook: Workbook,
  name: string,
  title: string,
  meta: MasterExportMeta,
  columns: ExportColumn[],
  rows: Record<string, CellValue>[],
) {
  const worksheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 4 }],
  });
  worksheet.columns = columns.map((column) => ({
    key: column.key,
    width: column.width,
  }));

  const lastColumn = worksheet.getColumn(columns.length).letter;

  worksheet.mergeCells(`A1:${lastColumn}1`);
  const titleCell = worksheet.getCell("A1");
  titleCell.value = title;
  titleCell.font = { size: 16, bold: true, color: { argb: COLORS.title } };
  titleCell.alignment = { vertical: "middle" };
  worksheet.getRow(1).height = 28;

  worksheet.mergeCells(`A2:${lastColumn}2`);
  const metaCell = worksheet.getCell("A2");
  const filterText = meta.filters
    .filter((filter) => filter.value)
    .map((filter) => `${filter.label}: ${filter.value}`)
    .join("   •   ");
  metaCell.value = [
    `Dibuat ${formatDateTimeId(meta.generatedAt)}`,
    filterText || "Semua data",
  ]
    .filter(Boolean)
    .join("   •   ");
  metaCell.font = { size: 10, italic: true, color: { argb: COLORS.muted } };
  metaCell.alignment = { wrapText: true };

  const headerRow = worksheet.getRow(4);
  columns.forEach((column, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = column.header;
  });
  headerRow.height = 30;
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

  rows.forEach((data, rowIndex) => {
    const row = worksheet.getRow(5 + rowIndex);
    columns.forEach((column, columnIndex) => {
      row.getCell(columnIndex + 1).value = data[column.key] ?? null;
    });
  });
  const lastRow = Math.max(rows.length + 4, 5);
  for (let rowNumber = 5; rowNumber <= lastRow; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    row.height = 22;
    if (rowNumber % 2 === 0) {
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: COLORS.zebra },
      };
    }
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = {
        bottom: { style: "thin", color: { argb: COLORS.border } },
      };
    });
  }

  columns.forEach((column, index) => {
    worksheet.getColumn(index + 1).alignment = {
      vertical: "middle",
      horizontal: column.align ?? "left",
      wrapText: column.key === "name" || column.key === "subjects",
    };
  });

  worksheet.autoFilter = `A4:${lastColumn}${lastRow}`;

  return worksheet;
}

export async function buildStudentsWorkbook(
  rows: StudentExportRow[],
  meta: MasterExportMeta,
) {
  const workbook = new Workbook();
  workbook.creator = "SiJAR";
  workbook.created = meta.generatedAt;
  workbook.modified = meta.generatedAt;

  const columns: ExportColumn[] = [
    { header: "No", key: "no", width: 6, align: "center" },
    { header: "NISN", key: "nisn", width: 18 },
    { header: "Nama Lengkap", key: "name", width: 32 },
    { header: "Jenis Kelamin", key: "gender", width: 16 },
    { header: "Tanggal Lahir", key: "birthDate", width: 16, align: "center" },
    { header: "Kelas", key: "className", width: 20 },
    { header: "Status Enrollment", key: "enrollmentStatus", width: 20 },
    { header: "Status Siswa", key: "status", width: 16, align: "center" },
  ];

  const data = rows.map((row, index) => ({
    no: index + 1,
    nisn: row.nisn,
    name: row.name,
    gender: GENDER_LABELS[row.gender],
    birthDate: row.birthDate ?? "-",
    className: row.className ?? "-",
    enrollmentStatus: row.enrollmentStatus
      ? ENROLLMENT_STATUS_LABELS[row.enrollmentStatus]
      : "-",
    status: row.isActive ? "Aktif" : "Nonaktif",
  }));

  addTableSheet(workbook, "Siswa", "DAFTAR SISWA", meta, columns, data);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function buildTeachersWorkbook(
  rows: TeacherExportRow[],
  meta: MasterExportMeta,
) {
  const workbook = new Workbook();
  workbook.creator = "SiJAR";
  workbook.created = meta.generatedAt;
  workbook.modified = meta.generatedAt;

  const columns: ExportColumn[] = [
    { header: "No", key: "no", width: 6, align: "center" },
    { header: "Nama Lengkap", key: "name", width: 32 },
    { header: "Email", key: "email", width: 28 },
    { header: "NIP", key: "nip", width: 20 },
    { header: "Mapel yang Diampu", key: "subjects", width: 36 },
    { header: "Status Akun", key: "status", width: 16, align: "center" },
  ];

  const data = rows.map((row, index) => ({
    no: index + 1,
    name: row.name,
    email: row.email,
    nip: row.nip ?? "-",
    subjects: row.subjectCodes.length > 0 ? row.subjectCodes.join(", ") : "-",
    status: row.isActive ? "Aktif" : "Nonaktif",
  }));

  addTableSheet(workbook, "Guru", "DAFTAR GURU", meta, columns, data);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
