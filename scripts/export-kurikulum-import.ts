import "./load-env";

import { writeFile } from "node:fs/promises";
import { Workbook } from "exceljs";

import { KURIKULUM_2026_2027 } from "@/db/seed-data/kurikulum-2026-2027";

const SUBJECT_NAMES: Record<string, string> = {
  ADPJ: "ADM PAJAK",
  APKM: "APKM",
  ASJ: "ADMINISTRASI SISTEM JARINGAN",
  BIG: "BHS INGGRIS",
  BIN: "BHS INDONESIA",
  BJE: "BAHASA JEPANG",
  BJW: "BHS JAWA",
  BK: "BK",
  CODING: "CODING",
  DDPK: "DDPK",
  EMS: "EMS",
  HYBRID: "HYBRID",
  INF: "INFORMATIKA",
  IPAS: "IPAS",
  KAK: "KOMPUTER AKUNTANSI",
  KJ: "KEAMANAN JARINGAN",
  LISTRIK: "LISTRIK",
  LLPKM: "LLPKM",
  MAPIL: "MAPIL",
  MESIN: "MESIN",
  MTK: "MATEMATIKA",
  PABP: "PABP",
  PBSM: "PBSM",
  PENGKAS: "PENG. KAS",
  PJOK: "PJOK",
  PKK: "PKK",
  PKN: "PKN",
  PKPJ: "PKPJ",
  PPJ: "PPJ",
  SASIS: "SASIS",
  SEJ: "SEJARAH",
  SENI: "SENI",
  SPT: "SPT",
  TJKN: "TJKN",
};

async function main() {
  const workbook = new Workbook();
  workbook.creator = "SiJAR";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Kurikulum", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  worksheet.columns = [
    { header: "Kelas", key: "classLabel", width: 18 },
    { header: "Kode Mapel", key: "subjectCode", width: 18 },
    { header: "Nama Mapel", key: "subjectName", width: 38 },
    { header: "JP per Minggu", key: "weeklyPeriods", width: 16 },
    { header: "JP per Pertemuan", key: "sessionPeriods", width: 18 },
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

  worksheet.addRows(
    KURIKULUM_2026_2027.map((row) => ({
      classLabel: row.classLabel,
      subjectCode: row.subjectCode,
      subjectName: SUBJECT_NAMES[row.subjectCode] ?? "",
      weeklyPeriods: row.weeklyPeriods,
      sessionPeriods: null,
    })),
  );
  worksheet.getColumn("classLabel").numFmt = "@";
  worksheet.getColumn("subjectCode").numFmt = "@";
  worksheet.getColumn("weeklyPeriods").numFmt = "0";
  worksheet.getColumn("sessionPeriods").numFmt = "0";
  worksheet.autoFilter = "A1:E1";

  const guide = workbook.addWorksheet("Petunjuk");
  guide.getColumn(1).width = 110;
  guide.addRows([
    ["FILE IMPORT KURIKULUM 2026/2027"],
    [""],
    ["1. File ini berisi hasil normalisasi JUMLAH MAPEL per kelas."],
    ["2. Unggah melalui menu Kurikulum Kelas > Import Excel."],
    [
      "3. Tahun ajaran yang dipilih harus 2026/2027 dan kelas 10/11/12 TSM/TKJ/LPB harus tersedia.",
    ],
    [
      "4. Baris dengan kelas dan mapel yang sama sudah dijumlahkan (DDPK, PKK, MAPIL).",
    ],
    ["5. Mapel baru tidak dibuat otomatis; kode mapel harus ada di master."],
    [
      "6. JP per Pertemuan (opsional) membuat JP dijadwalkan sebagai blok utuh yang tidak dipecah; sisa JP menjadi sesi terakhir lebih pendek. Kosongkan untuk pertemuan otomatis.",
    ],
  ]);
  guide.getRow(1).font = { bold: true, size: 14 };

  const buffer = await workbook.xlsx.writeBuffer();
  const output = "docs/import-kurikulum-2026-2027.xlsx";
  await writeFile(output, Buffer.from(buffer));
  console.log(`Wrote ${output} (${KURIKULUM_2026_2027.length} baris).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
