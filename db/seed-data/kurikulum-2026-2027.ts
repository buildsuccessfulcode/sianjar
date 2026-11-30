export const KURIKULUM_TARGET_YEAR = "2026/2027";

export type CurriculumSeedRow = {
  classLabel: string;
  subjectCode: string;
  weeklyPeriods: number;
};

type SubjectPeriod = readonly [code: string, periods: number];

const COMMON_SUBJECTS: Record<number, readonly SubjectPeriod[]> = {
  10: [
    ["PKN", 2],
    ["PABP", 3],
    ["BIN", 4],
    ["SENI", 2],
    ["PJOK", 3],
    ["MTK", 4],
    ["IPAS", 6],
    ["SEJ", 2],
    ["BJW", 2],
    ["CODING", 2],
    ["BIG", 4],
    ["INF", 4],
    ["BK", 1],
  ],
  11: [
    ["PKN", 2],
    ["PABP", 3],
    ["BIN", 3],
    ["PJOK", 2],
    ["PKK", 5],
    ["BIG", 4],
    ["MTK", 3],
    ["SEJ", 2],
    ["BJW", 2],
    ["BK", 1],
  ],
  12: [
    ["PKN", 2],
    ["PABP", 3],
    ["BIN", 3],
    ["BIG", 4],
    ["MTK", 3],
    ["BJE", 2],
    ["BJW", 2],
    ["MAPIL", 2],
    ["BK", 1],
  ],
};

const PRODUCTIVE_SUBJECTS: Record<string, readonly SubjectPeriod[]> = {
  "10 TSM": [["DDPK", 12]],
  "10 TKJ": [["DDPK", 12]],
  "10 LPB": [["DDPK", 12]],
  "11 TSM": [
    ["MESIN", 6],
    ["SASIS", 4],
    ["MAPIL", 4],
    ["LISTRIK", 6],
    ["HYBRID", 2],
  ],
  "11 TKJ": [
    ["PKPJ", 6],
    ["PPJ", 6],
    ["MAPIL", 8],
    ["TJKN", 6],
  ],
  "11 LPB": [
    ["PENGKAS", 6],
    ["ADPJ", 6],
    ["LLPKM", 6],
  ],
  "12 TSM": [
    ["SPT", 8],
    ["EMS", 8],
    ["PBSM", 6],
  ],
  "12 TKJ": [
    ["PKK", 10],
    ["KJ", 11],
    ["ASJ", 11],
  ],
  "12 LPB": [
    ["PKK", 5],
    ["KAK", 10],
    ["APKM", 12],
    ["MAPIL", 2],
  ],
};

export const CURRICULUM_CLASS_LABELS = [
  "10 TSM",
  "10 TKJ",
  "10 LPB",
  "11 TSM",
  "11 TKJ",
  "11 LPB",
  "12 TSM",
  "12 TKJ",
  "12 LPB",
] as const;

export function buildCurriculumSeedRows(): CurriculumSeedRow[] {
  const rows: CurriculumSeedRow[] = [];
  for (const classLabel of CURRICULUM_CLASS_LABELS) {
    const gradeLevel = Number(classLabel.split(" ")[0]);
    const merged = new Map<string, number>();
    for (const [code, periods] of [
      ...(COMMON_SUBJECTS[gradeLevel] ?? []),
      ...(PRODUCTIVE_SUBJECTS[classLabel] ?? []),
    ]) {
      merged.set(code, (merged.get(code) ?? 0) + periods);
    }
    for (const [subjectCode, weeklyPeriods] of merged) {
      rows.push({ classLabel, subjectCode, weeklyPeriods });
    }
  }
  return rows;
}

export const KURIKULUM_2026_2027 = buildCurriculumSeedRows();
