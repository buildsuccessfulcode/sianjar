import type {
  AssessmentMode,
  AttendancePolicy,
} from "@/db/schema/enums";

export type SchemeConfig = {
  attendanceWeight: number;
  formativeWeight: number;
  summativeWeight: number;
  attendancePolicy: AttendancePolicy;
  rounding: number;
};

export type AssessmentForCalculation = {
  id: string;
  title: string;
  mode: AssessmentMode;
  maxScore: number;
  weight: number | null;
};

export type AttendanceForCalculation = {
  totalSessions: number;
  alpa: number;
  sakit: number;
  izin: number;
  dispensasi: number;
};

export type StudentGradeCalculation = {
  formativeScore: number | null;
  summativeScore: number | null;
  attendanceScore: number | null;
  finalScore: number | null;
  complete: boolean;
  missing: string[];
};

export const DEFAULT_SCHEME: SchemeConfig = {
  attendanceWeight: 10,
  formativeWeight: 40,
  summativeWeight: 50,
  attendancePolicy: "ALPA_ONLY",
  rounding: 0,
};

export function normalizeScore(
  score: number | null | undefined,
  maxScore: number,
): number | null {
  if (score === null || score === undefined) return null;
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) {
    return null;
  }
  return Math.min(100, Math.max(0, (score / maxScore) * 100));
}

export function roundScore(value: number, decimals: number): number {
  const factor = 10 ** Math.max(0, Math.min(2, decimals));
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculateAttendanceScore(
  summary: AttendanceForCalculation,
  policy: AttendancePolicy,
): number | null {
  if (summary.totalSessions <= 0) return null;

  const absent =
    policy === "ALPA_ONLY"
      ? summary.alpa
      : summary.sakit +
        summary.izin +
        summary.alpa +
        summary.dispensasi;

  const present = Math.max(0, summary.totalSessions - absent);
  return (present / summary.totalSessions) * 100;
}

export function calculateModeAverage({
  mode,
  assessments,
  scores,
  studentId,
}: {
  mode: AssessmentMode;
  assessments: AssessmentForCalculation[];
  scores: Map<string, Map<string, number | null>>;
  studentId: string;
}): { score: number | null; missing: string[] } {
  const relevant = assessments.filter((assessment) => assessment.mode === mode);
  if (relevant.length === 0) {
    return { score: null, missing: [mode === "FORMATIF" ? "asesmen formatif" : "asesmen sumatif"] };
  }

  let totalWeight = 0;
  let totalScore = 0;
  const missing: string[] = [];

  for (const assessment of relevant) {
    const assessmentScores = scores.get(assessment.id);
    const rawScore = assessmentScores?.get(studentId) ?? null;
    const normalized = normalizeScore(rawScore, assessment.maxScore);

    if (normalized === null) {
      missing.push(assessment.title);
      continue;
    }

    const weight = assessment.weight ?? 1;
    if (weight <= 0) continue;

    totalWeight += weight;
    totalScore += normalized * weight;
  }

  if (totalWeight <= 0) {
    return {
      score: null,
      missing:
        missing.length > 0
          ? missing
          : [`bobot asesmen ${mode === "FORMATIF" ? "formatif" : "sumatif"} belum diatur`],
    };
  }

  return { score: totalScore / totalWeight, missing };
}

export function calculateStudentGrade({
  scheme,
  assessments,
  scores,
  attendance,
  studentId,
}: {
  scheme: SchemeConfig;
  assessments: AssessmentForCalculation[];
  scores: Map<string, Map<string, number | null>>;
  attendance: AttendanceForCalculation;
  studentId: string;
}): StudentGradeCalculation {
  const missing: string[] = [];

  const formative = calculateModeAverage({
    mode: "FORMATIF",
    assessments,
    scores,
    studentId,
  });
  const summative = calculateModeAverage({
    mode: "SUMATIF",
    assessments,
    scores,
    studentId,
  });
  const attendanceScore = calculateAttendanceScore(
    attendance,
    scheme.attendancePolicy,
  );

  if (scheme.formativeWeight > 0) {
    if (formative.missing.length > 0) {
      missing.push(...formative.missing);
    } else if (formative.score === null) {
      missing.push("asesmen formatif");
    }
  }
  if (scheme.summativeWeight > 0) {
    if (summative.missing.length > 0) {
      missing.push(...summative.missing);
    } else if (summative.score === null) {
      missing.push("asesmen sumatif");
    }
  }
  if (scheme.attendanceWeight > 0 && attendanceScore === null) {
    missing.push("data absensi/jurnal");
  }

  const uniqueMissing = [...new Set(missing)];
  const complete = uniqueMissing.length === 0;

  let finalScore: number | null = null;
  if (complete) {
    finalScore =
      (scheme.attendanceWeight * (attendanceScore ?? 0) +
        scheme.formativeWeight * (formative.score ?? 0) +
        scheme.summativeWeight * (summative.score ?? 0)) /
      100;
    finalScore = roundScore(finalScore, scheme.rounding);
  }

  return {
    formativeScore:
      formative.score === null
        ? null
        : roundScore(formative.score, scheme.rounding),
    summativeScore:
      summative.score === null
        ? null
        : roundScore(summative.score, scheme.rounding),
    attendanceScore:
      attendanceScore === null
        ? null
        : roundScore(attendanceScore, scheme.rounding),
    finalScore,
    complete,
    missing: uniqueMissing,
  };
}
