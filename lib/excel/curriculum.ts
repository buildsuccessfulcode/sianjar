import "server-only";

import { Workbook, type Cell, type DataValidation } from "exceljs";

import type { CurriculumSeedRow } from "@/db/seed-data/kurikulum-2026-2027";
import { ValidationError } from "@/lib/errors";
import { curriculumImportRowSchema } from "@/lib/validators/curriculum";

export const MAX_CURRICULUM_IMPORT_ROWS = 2000;
export const MAX_CURRICULUM_IMPORT_FILE_SIZE = 5 * 1024 * 1024;

export type CurriculumWorkbookRow = {
  rowNumber: number;
  classLabel: string;
  subjectCode: string;
  weeklyPeriods: number;
  sessionPeriods: number | null;
};

export type CurriculumParseResult = {
  rows: CurriculumWorkbookRow[];
  errors: { rowNumber: number; message: string }[];
};

type ColumnKey =
  | "classLabel"
  | "subjectCode"
  | "subjectName"
  | "weeklyPeriods"
  | "sessionPeriods";

const COLUMN_ALIASES: Record<ColumnKey, string[]> = {
  classLabel: ["kelas", "class", "rombel", "namakelas"],
  subjectCode: [
    "kodemapel",
    "kode",
    "kodesubject",
    "kodesubjek",
    "kodemataajaran",
    "kodemtk",
  ],
  subjectName: [
    "namamapel",
    "mapel",
    "matapelajaran",
    "namamataajaran",
    "nama",
  ],
  weeklyPeriods: [
    "jp",
    "jpm",
    "jpminggu",
    "jumperminggu",
    "jpperminggu",
    "jpperrminggu",
    "jpdalamminggu",
    "jumlahjp",
    "jumlahjam",
    "jam",
  ],
  sessionPeriods: [
    "jppertemuan",
    "jp/pertemuan",
    "jumper",
    "jampertemuan",
    "jpsekalipertemuan",
    "session",
  ],
};

const TEMPLATE_HEADERS = [
  "Kelas",
  "Kode Mapel",
  "Nama Mapel",
  "JP per Minggu",
  "JP per Pertemuan",
];

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function normalizeClassLabel(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function normalizeSubjectCode(value: string) {
  return value.trim().toUpperCase();
}

function cellText(cell: Cell): string {
  const value = cell.value;
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
    }
    if ("result" in value && value.result != null) {
      return String(value.result).trim();
    }
  }
  return String(cell.text ?? "").trim();
}

function parsePeriods(value: string): number | undefined {
  const normalized = value.trim();
  if (!normalized) return undefined;
  const parsed = Number(normalized.replace(",", "."));
  if (!Number.isFinite(parsed)) return undefined;
  return parsed;
}

export async function parseCurriculumWorkbook(
  buffer: Buffer,
): Promise<CurriculumParseResult> {
  if (buffer.byteLength > MAX_CURRICULUM_IMPORT_FILE_SIZE) {
    throw new ValidationError("Ukuran file maksimal 5 MB.");
  }

  const workbook = new Workbook();
  try {
    await workbook.xlsx.load(
      buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
  } catch {
    throw new ValidationError(
      "File Excel tidak dapat dibaca. Gunakan file .xlsx dari template.",
    );
  }

  const worksheet =
    workbook.getWorksheet("Kurikulum") ?? workbook.worksheets[0] ?? null;
  if (!worksheet) {
    throw new ValidationError("File Excel tidak memiliki sheet data.");
  }

  const headerCells = new Map<ColumnKey, number>();
  worksheet.getRow(1).eachCell({ includeEmpty: false }, (cell, column) => {
    const header = normalizeHeader(cellText(cell));
    for (const [key, aliases] of Object.entries(COLUMN_ALIASES) as [
      ColumnKey,
      string[],
    ][]) {
      if (!headerCells.has(key) && aliases.includes(header)) {
        headerCells.set(key, column);
      }
    }
  });

  if (
    !headerCells.has("classLabel") ||
    !headerCells.has("subjectCode") ||
    !headerCells.has("weeklyPeriods")
  ) {
    throw new ValidationError(
      "Header file tidak sesuai. Sertakan kolom Kelas, Kode Mapel, dan JP per Minggu.",
    );
  }

  const lastRow = worksheet.actualRowCount;
  if (lastRow - 1 > MAX_CURRICULUM_IMPORT_ROWS) {
    throw new ValidationError(
      `Maksimal ${MAX_CURRICULUM_IMPORT_ROWS} baris per import.`,
    );
  }

  const rows: CurriculumWorkbookRow[] = [];
  const errors: CurriculumParseResult["errors"] = [];

  for (let rowNumber = 2; rowNumber <= lastRow; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const classLabel = cellText(row.getCell(headerCells.get("classLabel")!));
    const subjectCode = cellText(row.getCell(headerCells.get("subjectCode")!));
    const subjectName = headerCells.has("subjectName")
      ? cellText(row.getCell(headerCells.get("subjectName")!))
      : "";
    const periodsText = cellText(
      row.getCell(headerCells.get("weeklyPeriods")!),
    );
    const sessionText = headerCells.has("sessionPeriods")
      ? cellText(row.getCell(headerCells.get("sessionPeriods")!))
      : "";

    if (
      !classLabel &&
      !subjectCode &&
      !subjectName &&
      !periodsText &&
      !sessionText
    ) {
      continue;
    }

    const weeklyPeriods = parsePeriods(periodsText);
    const sessionPeriods = parsePeriods(sessionText) ?? null;
    const parsed = curriculumImportRowSchema.safeParse({
      classLabel,
      subjectCode,
      weeklyPeriods,
      sessionPeriods,
    });
    if (!parsed.success) {
      errors.push({
        rowNumber,
        message:
          parsed.error.issues[0]?.message ?? "Data kurikulum tidak valid.",
      });
      continue;
    }

    rows.push({
      rowNumber,
      classLabel: parsed.data.classLabel,
      subjectCode: parsed.data.subjectCode,
      weeklyPeriods: parsed.data.weeklyPeriods,
      sessionPeriods: parsed.data.sessionPeriods,
    });
  }

  return { rows, errors };
}

export async function buildCurriculumImportTemplate({
  classes,
  subjects,
  rows = [],
}: {
  classes: { label: string }[];
  subjects: { code: string; name: string }[];
  rows?: CurriculumSeedRow[];
}) {
  const workbook = new Workbook();
  workbook.creator = "SiJAR";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Kurikulum", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  worksheet.columns = [
    { header: TEMPLATE_HEADERS[0], key: "classLabel", width: 18 },
    { header: TEMPLATE_HEADERS[1], key: "subjectCode", width: 18 },
    { header: TEMPLATE_HEADERS[2], key: "subjectName", width: 38 },
    { header: TEMPLATE_HEADERS[3], key: "weeklyPeriods", width: 16 },
    { header: TEMPLATE_HEADERS[4], key: "sessionPeriods", width: 18 },
  ];

  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF4F46E5" },
  };
  headerRow.alignment = { vertical: "middle" };
  headerRow.height = 24;

  const subjectNameByCode = new Map(
    subjects.map((subject) => [
      normalizeSubjectCode(subject.code),
      subject.name,
    ]),
  );
  if (rows.length > 0) {
    worksheet.addRows(
      rows.map((row) => ({
        classLabel: row.classLabel,
        subjectCode: row.subjectCode,
        subjectName:
          subjectNameByCode.get(normalizeSubjectCode(row.subjectCode)) ?? "",
        weeklyPeriods: row.weeklyPeriods,
        sessionPeriods: null,
      })),
    );
  }

  worksheet.getColumn("classLabel").numFmt = "@";
  worksheet.getColumn("subjectCode").numFmt = "@";
  worksheet.getColumn("weeklyPeriods").numFmt = "0";
  worksheet.getColumn("sessionPeriods").numFmt = "0";
  worksheet.autoFilter = "A1:E1";

  const validations = worksheet as unknown as {
    dataValidations: {
      add(range: string, validation: DataValidation): void;
    };
  };

  const reference = workbook.addWorksheet("Referensi");
  reference.columns = [
    { header: "Kelas", key: "label", width: 24 },
    { header: "Kode Mapel", key: "code", width: 18 },
    { header: "Nama Mapel", key: "name", width: 38 },
  ];
  reference.getRow(1).font = { bold: true };
  reference.addRows(
    Array.from({
      length: Math.max(classes.length, subjects.length),
    }).map((_, index) => ({
      label: classes[index]?.label ?? "",
      code: subjects[index]?.code ?? "",
      name: subjects[index]?.name ?? "",
    })),
  );

  const dataRowCount = Math.max(
    rows.length,
    MAX_CURRICULUM_IMPORT_ROWS,
  );
  const dataRangeEnd = dataRowCount + 1;
  if (classes.length > 0) {
    validations.dataValidations.add(`A2:A${dataRangeEnd}`, {
      type: "list",
      allowBlank: false,
      formulae: [`'Referensi'!$A$2:$A$${classes.length + 1}`],
      showErrorMessage: true,
      errorTitle: "Kelas tidak valid",
      error: "Pilih kelas yang tersedia pada sheet Referensi.",
    });
  }
  if (subjects.length > 0) {
    validations.dataValidations.add(`B2:B${dataRangeEnd}`, {
      type: "list",
      allowBlank: false,
      formulae: [`'Referensi'!$B$2:$B$${subjects.length + 1}`],
      showErrorMessage: true,
      errorTitle: "Kode mapel tidak valid",
      error: "Pilih kode mapel yang tersedia pada sheet Referensi.",
    });
  }
  validations.dataValidations.add(`D2:D${dataRangeEnd}`, {
    type: "whole",
    operator: "between",
    allowBlank: false,
    formulae: [1, 40],
    showErrorMessage: true,
    errorTitle: "JP tidak valid",
    error: "JP per minggu harus bilangan bulat 1 sampai 40.",
  });
  validations.dataValidations.add(`E2:E${dataRangeEnd}`, {
    type: "whole",
    operator: "between",
    allowBlank: true,
    formulae: [1, 40],
    showErrorMessage: true,
    errorTitle: "JP per pertemuan tidak valid",
    error:
      "JP per pertemuan harus bilangan bulat 1 sampai 40, atau kosongkan untuk otomatis.",
  });

  const guide = workbook.addWorksheet("Petunjuk");
  guide.getColumn(1).width = 110;
  guide.addRows([
    ["PETUNJUK IMPORT KURIKULUM SIJAR"],
    [""],
    ["1. Isi sheet Kurikulum mulai baris ke-2. Jangan mengubah nama header."],
    [
      "2. Kelas harus sama dengan nama kelas pada tahun ajaran terpilih (lihat sheet Referensi).",
    ],
    [
      "3. Kode Mapel harus sama dengan kode pada sheet Referensi. Mapel baru tidak dibuat otomatis.",
    ],
    [
      "4. JP per Minggu adalah bilangan bulat 1 sampai 40. Baris dengan kelas dan mapel yang sama akan dijumlahkan.",
    ],
    [
      "5. JP per Pertemuan (opsional) membuat JP dijadwalkan sebagai blok utuh yang tidak dipecah, mis. 4 berarti 4 JP berurutan sekali pertemuan; sisa JP menjadi sesi terakhir lebih pendek. Kosongkan untuk pertemuan otomatis.",
    ],
    [
      "6. Jika mapel sudah ada di kelas tersebut, JP akan diperbarui selama tidak lebih kecil dari total JP guru.",
    ],
    ["7. Import dibatalkan seluruhnya bila ada baris yang tidak valid."],
    [
      `8. Maksimal ${MAX_CURRICULUM_IMPORT_ROWS} baris dan ukuran file maksimal 5 MB.`,
    ],
  ]);
  guide.getRow(1).font = { bold: true, size: 14 };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
