import "server-only";

import { Workbook, type Cell, type Worksheet } from "exceljs";

import { DAY_NAMES, type TimeSlotKind } from "@/db/schema/enums";
import { formatDateTimeId } from "@/lib/date";
import { semesterLabel } from "@/lib/utils";

export type TimetableClass = {
  id: string;
  gradeLevel: number;
  section: string;
  departmentCode: string | null;
};

export type TimetableTimeSlot = {
  id: string;
  dayOfWeek: number;
  label: string;
  kind: TimeSlotKind;
  periodNumber: number | null;
  startTime: string;
  endTime: string;
};

export type TimetableSchedule = {
  classId: string;
  dayOfWeek: number;
  periodStart: number;
  periodEnd: number;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
};

export type ScheduleTimetableInput = {
  semester: { name: "GANJIL" | "GENAP"; academicYearName: string };
  classes: TimetableClass[];
  activeDays: number[];
  timeSlots: TimetableTimeSlot[];
  schedules: TimetableSchedule[];
};

export type ScheduleTimetableMeta = {
  generatedAt: Date;
};

const COLORS = {
  title: "FF312E81",
  text: "FF0F172A",
  muted: "FF64748B",
  primary: "FF4338CA",
  border: "FFE2E8F0",
  zebra: "FFF8FAFC",
  break: "FFFDE68A",
  prayer: "FFFBCFE8",
  danger: "FFFFC7CE",
  dangerText: "FF9F1239",
  successText: "FF15803D",
  white: "FFFFFFFF",
};

const IDENTITY_COLUMNS = 3;
const HEADER_ROW = 5;
const SUBHEADER_ROW = 6;
const FIRST_DATA_ROW = 7;

const ROMAN = [
  "",
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
] as const;

function gradeToRoman(gradeLevel: number) {
  return ROMAN[gradeLevel] ?? String(gradeLevel);
}

function columnLetter(index: number) {
  let result = "";
  let value = index;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function className(row: TimetableClass) {
  return `${gradeToRoman(row.gradeLevel)}${row.departmentCode ?? ""}${row.section}`;
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

function timeRange(startTime: string, endTime: string) {
  const format = (value: string) =>
    value.slice(0, 5).replace(":", ".");
  return `${format(startTime)}-${format(endTime)}`;
}

function styleHeaderCell(cell: Cell) {
  cell.font = { bold: true, color: { argb: COLORS.white }, size: 11 };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: COLORS.primary },
  };
  cell.alignment = {
    vertical: "middle",
    horizontal: "center",
    wrapText: true,
  };
  cell.border = {
    top: { style: "thin", color: { argb: COLORS.border } },
    left: { style: "thin", color: { argb: COLORS.border } },
    bottom: { style: "thin", color: { argb: COLORS.border } },
    right: { style: "thin", color: { argb: COLORS.border } },
  };
}

function styleDataCell(cell: Cell, options?: { center?: boolean; bold?: boolean }) {
  cell.font = {
    size: 10,
    bold: options?.bold ?? false,
    color: { argb: COLORS.text },
  };
  cell.alignment = {
    vertical: "middle",
    horizontal: options?.center ? "center" : "left",
    wrapText: true,
  };
  cell.border = {
    top: { style: "thin", color: { argb: COLORS.border } },
    left: { style: "thin", color: { argb: COLORS.border } },
    bottom: { style: "thin", color: { argb: COLORS.border } },
    right: { style: "thin", color: { argb: COLORS.border } },
  };
}

function writeTitleBlock(
  worksheet: Worksheet,
  input: ScheduleTimetableInput,
  meta: ScheduleTimetableMeta,
  columnCount: number,
) {
  worksheet.mergeCells(1, 1, 1, columnCount);
  const titleCell = worksheet.getCell(1, 1);
  titleCell.value = "JADWAL PELAJARAN";
  titleCell.font = { size: 18, bold: true, color: { argb: COLORS.title } };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  worksheet.getRow(1).height = 30;

  worksheet.mergeCells(2, 1, 2, columnCount);
  const subtitle = worksheet.getCell(2, 1);
  subtitle.value = semesterLabel(
    input.semester.name,
    input.semester.academicYearName,
  );
  subtitle.font = { size: 12, bold: true, color: { argb: COLORS.text } };
  subtitle.alignment = { vertical: "middle", horizontal: "center" };

  worksheet.mergeCells(3, 1, 3, columnCount);
  const metaCell = worksheet.getCell(3, 1);
  metaCell.value = `Dibuat: ${formatDateTimeId(meta.generatedAt)}`;
  metaCell.font = { size: 10, color: { argb: COLORS.muted } };
  metaCell.alignment = { vertical: "middle", horizontal: "center" };
}

function teacherCellRefs(classes: TimetableClass[], rowNumber: number) {
  return classes.map((_row, index) =>
    `${columnLetter(IDENTITY_COLUMNS + 2 + index * 2)}${rowNumber}`,
  );
}

function duplicateCheckFormula(
  classes: TimetableClass[],
  rowNumber: number,
) {
  if (classes.length === 0) return null;
  const refs = teacherCellRefs(classes, rowNumber);
  const clauses = refs.map((ref) => {
    const matches = refs.map((other) => `(${other}=${ref})`).join("+");
    return `AND(${ref}<>"",${matches}>1)`;
  });
  return `IF(OR(${clauses.join(",")}),"DUPLIKAT","OK")`;
}

function duplicateConditionalFormula(
  classes: TimetableClass[],
  rowNumber: number,
  selfRef: string,
) {
  const refs = teacherCellRefs(classes, rowNumber);
  const matches = refs.map((other) => `(${other}=${selfRef})`).join("+");
  return `AND(${selfRef}<>"",${matches}>1)`;
}

function buildTimetableSheet(
  workbook: Workbook,
  input: ScheduleTimetableInput,
  meta: ScheduleTimetableMeta,
) {
  const classes = [...input.classes].sort(
    (a, b) =>
      a.gradeLevel - b.gradeLevel ||
      (a.departmentCode ?? "").localeCompare(b.departmentCode ?? "") ||
      a.section.localeCompare(b.section),
  );
  const baseColumns = IDENTITY_COLUMNS + classes.length * 2;
  const checkColumn = baseColumns + 1;
  const columnCount = checkColumn;

  const worksheet = workbook.addWorksheet("Jadwal", {
    views: [{ state: "frozen", ySplit: SUBHEADER_ROW, xSplit: IDENTITY_COLUMNS }],
  });

  worksheet.columns = [
    { width: 9 },
    { width: 6 },
    { width: 13 },
    ...classes.flatMap(() => [{ width: 16 }, { width: 18 }]),
    { width: 13 },
  ];

  writeTitleBlock(worksheet, input, meta, columnCount);

  worksheet.mergeCells(HEADER_ROW, 1, SUBHEADER_ROW, 1);
  worksheet.mergeCells(HEADER_ROW, 2, SUBHEADER_ROW, 2);
  worksheet.mergeCells(HEADER_ROW, 3, SUBHEADER_ROW, 3);
  worksheet.getCell(HEADER_ROW, 1).value = "HARI";
  worksheet.getCell(HEADER_ROW, 2).value = "JAM";
  worksheet.getCell(HEADER_ROW, 3).value = "WAKTU";

  for (let index = 0; index < classes.length; index += 1) {
    const subjectColumn = IDENTITY_COLUMNS + 1 + index * 2;
    worksheet.mergeCells(HEADER_ROW, subjectColumn, HEADER_ROW, subjectColumn + 1);
    worksheet.getCell(HEADER_ROW, subjectColumn).value = className(classes[index]);
    worksheet.getCell(SUBHEADER_ROW, subjectColumn).value = "Mapel";
    worksheet.getCell(SUBHEADER_ROW, subjectColumn + 1).value = "Guru";
  }

  worksheet.mergeCells(HEADER_ROW, checkColumn, SUBHEADER_ROW, checkColumn);
  worksheet.getCell(HEADER_ROW, checkColumn).value = "CEK GURU";

  worksheet.getRow(HEADER_ROW).height = 24;
  worksheet.getRow(SUBHEADER_ROW).height = 20;
  for (let column = 1; column <= columnCount; column += 1) {
    styleHeaderCell(worksheet.getCell(HEADER_ROW, column));
    styleHeaderCell(worksheet.getCell(SUBHEADER_ROW, column));
  }

  const scheduleByClass = new Map<string, TimetableSchedule[]>();
  for (const row of input.schedules) {
    const key = `${row.dayOfWeek}|${row.classId}`;
    const list = scheduleByClass.get(key) ?? [];
    list.push(row);
    scheduleByClass.set(key, list);
  }

  const activeDays = [...new Set(input.activeDays)].sort((a, b) => a - b);
  let rowNumber = FIRST_DATA_ROW;

  for (const dayOfWeek of activeDays) {
    const slots = input.timeSlots
      .filter((slot) => slot.dayOfWeek === dayOfWeek)
      .sort(
        (a, b) =>
          a.startTime.localeCompare(b.startTime) ||
          (a.periodNumber ?? 0) - (b.periodNumber ?? 0),
      );
    if (slots.length === 0) continue;

    const dayStartRow = rowNumber;
    for (const slot of slots) {
      const excelRow = worksheet.getRow(rowNumber);
      excelRow.height = 26;

      if (slot.kind === "LESSON") {
        excelRow.getCell(2).value = slot.periodNumber ?? "";
        excelRow.getCell(3).value = timeRange(slot.startTime, slot.endTime);
        styleDataCell(excelRow.getCell(2), { center: true, bold: true });
        styleDataCell(excelRow.getCell(3), { center: true });

        const teacherNames: string[] = [];
        for (let index = 0; index < classes.length; index += 1) {
          const subjectCell = excelRow.getCell(IDENTITY_COLUMNS + 1 + index * 2);
          const teacherCell = excelRow.getCell(IDENTITY_COLUMNS + 2 + index * 2);
          const classRow = classes[index];
          const match = (scheduleByClass.get(`${dayOfWeek}|${classRow.id}`) ?? []).find(
            (item) =>
              slot.periodNumber !== null &&
              item.periodStart <= slot.periodNumber &&
              item.periodEnd >= slot.periodNumber,
          );
          const teacherName = match ? firstName(match.teacherName) : "";
          subjectCell.value = match ? match.subjectCode : "";
          teacherCell.value = teacherName;
          styleDataCell(subjectCell, { center: true });
          styleDataCell(teacherCell);
          teacherNames.push(teacherName);
        }

        const counts = new Map<string, number>();
        for (const name of teacherNames) {
          if (!name) continue;
          counts.set(name, (counts.get(name) ?? 0) + 1);
        }
        const duplicateNames = new Set(
          [...counts.entries()]
            .filter(([, count]) => count > 1)
            .map(([name]) => name),
        );
        const hasDuplicate = duplicateNames.size > 0;

        if (hasDuplicate) {
          for (let index = 0; index < classes.length; index += 1) {
            if (!duplicateNames.has(teacherNames[index])) continue;
            const cell = excelRow.getCell(IDENTITY_COLUMNS + 2 + index * 2);
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: COLORS.danger },
            };
            cell.font = {
              size: 10,
              bold: true,
              color: { argb: COLORS.dangerText },
            };
          }
        }

        const checkCell = excelRow.getCell(checkColumn);
        const formula = duplicateCheckFormula(classes, rowNumber);
        if (formula) {
          checkCell.value = {
            formula,
            result: hasDuplicate ? "DUPLIKAT" : "OK",
          };
        } else {
          checkCell.value = hasDuplicate ? "DUPLIKAT" : "OK";
        }
        styleDataCell(checkCell, { center: true, bold: true });
        if (hasDuplicate) {
          checkCell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: COLORS.danger },
          };
          checkCell.font = {
            size: 10,
            bold: true,
            color: { argb: COLORS.dangerText },
          };
        } else {
          checkCell.font = {
            size: 10,
            bold: true,
            color: { argb: COLORS.successText },
          };
        }
      } else {
        const fill = slot.kind === "PRAYER" ? COLORS.prayer : COLORS.break;
        const flag = (shade: string) => {
          for (let column = 1; column <= columnCount; column += 1) {
            const cell = excelRow.getCell(column);
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: shade },
            };
            styleDataCell(cell, { center: true, bold: true });
          }
        };
        flag(fill);
        worksheet.mergeCells(rowNumber, 2, rowNumber, checkColumn);
        excelRow.getCell(2).value = slot.label;
      }

      rowNumber += 1;
    }

    const dayEndRow = rowNumber - 1;
    worksheet.mergeCells(dayStartRow, 1, dayEndRow, 1);
    const dayCell = worksheet.getCell(dayStartRow, 1);
    dayCell.value = DAY_NAMES[dayOfWeek - 1] ?? String(dayOfWeek);
    dayCell.font = { bold: true, color: { argb: COLORS.white }, size: 11 };
    dayCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: COLORS.primary },
    };
    dayCell.alignment = {
      vertical: "middle",
      horizontal: "center",
      textRotation: 90,
      wrapText: true,
    };
    for (let row = dayStartRow; row <= dayEndRow; row += 1) {
      const cell = worksheet.getCell(row, 1);
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: COLORS.primary },
      };
      cell.border = {
        top: { style: "thin", color: { argb: COLORS.border } },
        left: { style: "thin", color: { argb: COLORS.border } },
        bottom: { style: "thin", color: { argb: COLORS.border } },
        right: { style: "thin", color: { argb: COLORS.border } },
      };
    }
  }

  const lastRow = Math.max(rowNumber - 1, FIRST_DATA_ROW);

  for (let index = 0; index < classes.length; index += 1) {
    const teacherColumn = IDENTITY_COLUMNS + 2 + index * 2;
    const letter = columnLetter(teacherColumn);
    worksheet.addConditionalFormatting({
      ref: `${letter}${FIRST_DATA_ROW}:${letter}${lastRow}`,
      rules: [
        {
          type: "expression",
          priority: 1,
          formulae: [
            duplicateConditionalFormula(
              classes,
              FIRST_DATA_ROW,
              `${letter}${FIRST_DATA_ROW}`,
            ),
          ],
          style: {
            fill: {
              type: "pattern",
              pattern: "solid",
              bgColor: { argb: COLORS.danger },
            },
            font: { color: { argb: COLORS.dangerText }, bold: true },
          },
        },
      ],
    });
  }

  return lastRow;
}

export async function buildScheduleTimetableWorkbook(
  input: ScheduleTimetableInput,
  meta: ScheduleTimetableMeta,
) {
  const workbook = new Workbook();
  workbook.creator = "SiJAR";
  workbook.created = meta.generatedAt;
  workbook.modified = meta.generatedAt;
  workbook.properties.date1904 = false;
  workbook.calcProperties.fullCalcOnLoad = true;

  buildTimetableSheet(workbook, input, meta);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
