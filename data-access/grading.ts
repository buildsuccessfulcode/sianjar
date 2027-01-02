import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  sql,
} from "drizzle-orm";

import {
  academicYears,
  assessmentCategories,
  assessments,
  attendanceRecords,
  classes,
  classSubjects,
  departments,
  finalGrades,
  gradeEntries,
  gradingSchemes,
  journals,
  schedules,
  semesters,
  studentEnrollments,
  students,
  subjects,
  users,
} from "@/db/schema";
import type {
  AssessmentMode,
  AttendancePolicy,
  FinalGradeStatus,
} from "@/db/schema/enums";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import {
  ConflictError,
  ForbiddenError,
  isUniqueViolation,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  calculateStudentGrade,
  DEFAULT_SCHEME,
  type AssessmentForCalculation,
  type AttendanceForCalculation,
  type SchemeConfig,
} from "@/lib/grading/calculate";
import { hasPermission, isAdmin } from "@/lib/permissions";
import type { CurrentUser } from "@/lib/dal";
import type {
  AssessmentCategoryInput,
  AssessmentInput,
  GradeEntryInput,
  GradingSchemeInput,
  UnlockGradesInput,
} from "@/lib/validators/grading";

export type GradingScope = {
  semesterId: string;
  classId: string;
  subjectId: string;
};

export type GradingScopeFilters = {
  semesterId?: string;
};

export type ScopeContext = {
  semesterId: string;
  semesterName: "GANJIL" | "GENAP";
  semesterStart: string;
  semesterEnd: string;
  academicYearId: string;
  academicYearName: string;
  classId: string;
  gradeLevel: number;
  section: string;
  departmentCode: string;
  departmentName: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
};

export type SchemeInfo = {
  scheme: SchemeConfig;
  schemeId: string | null;
  isDefault: boolean;
  kktp: number | null;
};

export type ScopeStudent = {
  id: string;
  nisn: string;
  name: string;
  gender: "L" | "P";
};

export type ScopeAssessment = {
  id: string;
  mode: AssessmentMode;
  title: string;
  categoryId: string;
  categoryName: string;
  date: string | null;
  maxScore: number;
  weight: number | null;
  status: "DRAFT" | "SUBMITTED" | "LOCKED";
  teacherId: string;
  teacherName: string;
  gradedCount: number;
  studentCount: number;
};

export type ScopeListItem = {
  semesterId: string;
  semesterName: "GANJIL" | "GENAP";
  academicYearId: string;
  academicYearName: string;
  classId: string;
  gradeLevel: number;
  section: string;
  departmentCode: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  teacherNames: string;
  assessmentCount: number;
  studentCount: number;
  finalizedCount: number;
};

export type StudentGradeRow = {
  studentId: string;
  nisn: string;
  studentName: string;
  gender: "L" | "P";
  formativeScore: number | null;
  summativeScore: number | null;
  attendanceScore: number | null;
  finalScore: number | null;
  complete: boolean;
  missing: string[];
  attendance: AttendanceForCalculation;
  finalStatus: FinalGradeStatus | null;
  locked: boolean;
};

export type ScopeGradeSummary = {
  context: ScopeContext;
  schemeInfo: SchemeInfo;
  assessments: ScopeAssessment[];
  students: ScopeStudent[];
  rows: StudentGradeRow[];
  totalSessions: number;
  completeCount: number;
  finalCount: number;
  lockedCount: number;
  overallStatus: FinalGradeStatus | "NONE";
  canManage: boolean;
  canFinalize: boolean;
};

export type FinalGradeExportRow = {
  studentId: string;
  nisn: string;
  studentName: string;
  gender: "L" | "P";
  formativeScore: number | null;
  summativeScore: number | null;
  attendanceScore: number | null;
  finalScore: number;
  status: FinalGradeStatus;
  calculatedAt: Date;
  lockedAt: Date | null;
};

export type FinalGradesExportData = {
  context: ScopeContext;
  rows: FinalGradeExportRow[];
  weightsSnapshot: unknown;
  teacherNames: string;
};

export type AssessmentDetail = {
  assessment: {
    id: string;
    semesterId: string;
    classId: string;
    subjectId: string;
    categoryId: string;
    categoryName: string;
    mode: AssessmentMode;
    title: string;
    date: string | null;
    maxScore: number;
    weight: number | null;
    status: "DRAFT" | "SUBMITTED" | "LOCKED";
    teacherId: string;
    teacherName: string;
  };
  context: ScopeContext;
  students: ScopeStudent[];
  entries: {
    studentId: string;
    score: number | null;
    note: string | null;
  }[];
  canManage: boolean;
  editable: boolean;
  kktp: number | null;
};

export type GradingSubjectRow = {
  id: string;
  code: string;
  name: string;
  schemeId: string | null;
  attendanceWeight: number;
  formativeWeight: number;
  summativeWeight: number;
  attendancePolicy: AttendancePolicy;
  kktp: number | null;
  rounding: number;
  isDefault: boolean;
};

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function canReadAll(user: CurrentUser) {
  return hasPermission(user.roles, "read:nilai_all");
}

function canFinalize(user: CurrentUser) {
  return hasPermission(user.roles, "finalize:nilai");
}

async function getScopeContextOrThrow(scope: GradingScope) {
  const rows = await getDb()
    .select({
      semesterId: semesters.id,
      semesterName: semesters.name,
      semesterStart: semesters.startDate,
      semesterEnd: semesters.endDate,
      academicYearId: academicYears.id,
      academicYearName: academicYears.name,
      classId: classes.id,
      gradeLevel: classes.gradeLevel,
      section: classes.section,
      departmentCode: departments.code,
      departmentName: departments.name,
      subjectId: subjects.id,
      subjectCode: subjects.code,
      subjectName: subjects.name,
    })
    .from(classes)
    .innerJoin(departments, eq(classes.departmentId, departments.id))
    .innerJoin(
      semesters,
      eq(classes.academicYearId, semesters.academicYearId),
    )
    .innerJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
    .innerJoin(subjects, eq(subjects.id, scope.subjectId))
    .where(
      and(
        eq(classes.id, scope.classId),
        eq(semesters.id, scope.semesterId),
        isNull(classes.deletedAt),
        isNull(semesters.deletedAt),
        isNull(academicYears.deletedAt),
        isNull(subjects.deletedAt),
      ),
    )
    .limit(1);

  const context = rows[0];
  if (!context) {
    throw new NotFoundError("Kelas, mapel, atau semester tidak ditemukan.");
  }
  return context;
}

async function hasScopeSchedule(scope: GradingScope, userId: string) {
  const [row] = await getDb()
    .select({ id: schedules.id })
    .from(schedules)
    .where(
      and(
        eq(schedules.semesterId, scope.semesterId),
        eq(schedules.classId, scope.classId),
        eq(schedules.subjectId, scope.subjectId),
        eq(schedules.teacherId, userId),
        isNull(schedules.deletedAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}

async function isHomeroomTeacher(scope: GradingScope, userId: string) {
  const [row] = await getDb()
    .select({ id: classes.id })
    .from(classes)
    .where(
      and(
        eq(classes.id, scope.classId),
        eq(classes.homeroomTeacherId, userId),
        isNull(classes.deletedAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}

async function assertScopeReadable(
  scope: GradingScope,
  user: CurrentUser,
) {
  if (canReadAll(user)) return;
  if (await hasScopeSchedule(scope, user.id)) return;
  if (await isHomeroomTeacher(scope, user.id)) return;
  throw new ForbiddenError(
    "Anda tidak memiliki akses ke nilai kelas-mapel ini.",
  );
}

async function canManageScope(scope: GradingScope, user: CurrentUser) {
  if (isAdmin(user.roles)) return true;
  if (!hasPermission(user.roles, "manage:nilai_own")) return false;
  return hasScopeSchedule(scope, user.id);
}

async function assertScopeManageable(
  scope: GradingScope,
  user: CurrentUser,
) {
  if (await canManageScope(scope, user)) return;
  throw new ForbiddenError(
    "Anda hanya dapat mengelola nilai untuk kelas-mapel yang Anda ajar.",
  );
}

async function assertFinalGradesEditable(scope: GradingScope) {
  const [row] = await getDb()
    .select({ status: finalGrades.status })
    .from(finalGrades)
    .where(
      and(
        eq(finalGrades.semesterId, scope.semesterId),
        eq(finalGrades.classId, scope.classId),
        eq(finalGrades.subjectId, scope.subjectId),
        inArray(finalGrades.status, ["FINAL", "LOCKED"]),
      ),
    )
    .limit(1);

  if (row) {
    throw new ValidationError(
      "Nilai untuk kelas-mapel ini sudah difinalisasi. Minta Admin membuka kembali sebelum mengubah data.",
    );
  }
}

async function getSchemeInfo(scope: GradingScope): Promise<SchemeInfo> {
  const [row] = await getDb()
    .select()
    .from(gradingSchemes)
    .where(
      and(
        eq(gradingSchemes.semesterId, scope.semesterId),
        eq(gradingSchemes.subjectId, scope.subjectId),
        isNull(gradingSchemes.deletedAt),
        eq(gradingSchemes.isActive, true),
      ),
    )
    .limit(1);

  if (!row) {
    return {
      scheme: DEFAULT_SCHEME,
      schemeId: null,
      isDefault: true,
      kktp: null,
    };
  }

  return {
    scheme: {
      attendanceWeight: toNumber(row.attendanceWeight) ?? 0,
      formativeWeight: toNumber(row.formativeWeight) ?? 0,
      summativeWeight: toNumber(row.summativeWeight) ?? 0,
      attendancePolicy: row.attendancePolicy,
      rounding: row.rounding,
    },
    schemeId: row.id,
    isDefault: false,
    kktp: toNumber(row.kktp),
  };
}

async function getStudentsForScope(context: ScopeContext) {
  return getDb()
    .select({
      id: students.id,
      nisn: students.nisn,
      name: students.name,
      gender: students.gender,
    })
    .from(studentEnrollments)
    .innerJoin(students, eq(studentEnrollments.studentId, students.id))
    .where(
      and(
        eq(studentEnrollments.classId, context.classId),
        eq(studentEnrollments.academicYearId, context.academicYearId),
        eq(studentEnrollments.status, "ACTIVE"),
        isNull(studentEnrollments.deletedAt),
        eq(students.isActive, true),
        isNull(students.deletedAt),
      ),
    )
    .orderBy(asc(students.name));
}

async function getScopeAssessments(
  scope: GradingScope,
  studentCount: number,
): Promise<ScopeAssessment[]> {
  const rows = await getDb()
    .select({
      id: assessments.id,
      mode: assessments.mode,
      title: assessments.title,
      categoryId: assessments.categoryId,
      categoryName: assessmentCategories.name,
      date: assessments.date,
      maxScore: assessments.maxScore,
      weight: assessments.weight,
      status: assessments.status,
      teacherId: assessments.teacherId,
      teacherName: users.name,
      gradedCount: sql<number>`(
        select count(*)
        from grade_entries ge
        where ge.assessment_id = ${assessments.id}
          and ge.score is not null
      )`,
    })
    .from(assessments)
    .innerJoin(
      assessmentCategories,
      eq(assessments.categoryId, assessmentCategories.id),
    )
    .innerJoin(users, eq(assessments.teacherId, users.id))
    .where(
      and(
        eq(assessments.semesterId, scope.semesterId),
        eq(assessments.classId, scope.classId),
        eq(assessments.subjectId, scope.subjectId),
        isNull(assessments.deletedAt),
      ),
    )
    .orderBy(asc(assessments.mode), asc(assessments.date), asc(assessments.createdAt));

  return rows.map((row) => ({
    ...row,
    maxScore: toNumber(row.maxScore) ?? 100,
    weight: toNumber(row.weight),
    gradedCount: Number(row.gradedCount),
    studentCount,
  }));
}

async function getScoresForAssessments(assessmentIds: string[]) {
  const map = new Map<string, Map<string, number | null>>();
  if (assessmentIds.length === 0) return map;

  const rows = await getDb()
    .select({
      assessmentId: gradeEntries.assessmentId,
      studentId: gradeEntries.studentId,
      score: gradeEntries.score,
    })
    .from(gradeEntries)
    .where(inArray(gradeEntries.assessmentId, assessmentIds));

  for (const row of rows) {
    const studentScores = map.get(row.assessmentId) ?? new Map();
    studentScores.set(row.studentId, toNumber(row.score));
    map.set(row.assessmentId, studentScores);
  }
  return map;
}

async function getAttendanceForScope(
  scope: GradingScope,
  studentIds: string[],
) {
  const [sessionRow] = await getDb()
    .select({ total: count(journals.id) })
    .from(journals)
    .innerJoin(schedules, eq(journals.scheduleId, schedules.id))
    .where(
      and(
        eq(schedules.semesterId, scope.semesterId),
        eq(schedules.classId, scope.classId),
        eq(schedules.subjectId, scope.subjectId),
        isNull(schedules.deletedAt),
      ),
    );

  const totalSessions = Number(sessionRow?.total ?? 0);
  const map = new Map<string, AttendanceForCalculation>();
  for (const studentId of studentIds) {
    map.set(studentId, {
      totalSessions,
      alpa: 0,
      sakit: 0,
      izin: 0,
      dispensasi: 0,
    });
  }

  if (studentIds.length === 0) return { map, totalSessions };

  const rows = await getDb()
    .select({
      studentId: attendanceRecords.studentId,
      alpa: sql<number>`count(*) filter (where ${attendanceRecords.status} = 'ALPA')`,
      sakit: sql<number>`count(*) filter (where ${attendanceRecords.status} = 'SAKIT')`,
      izin: sql<number>`count(*) filter (where ${attendanceRecords.status} = 'IZIN')`,
      dispensasi: sql<number>`count(*) filter (where ${attendanceRecords.status} = 'DISPENSASI')`,
    })
    .from(attendanceRecords)
    .innerJoin(journals, eq(attendanceRecords.journalId, journals.id))
    .innerJoin(schedules, eq(journals.scheduleId, schedules.id))
    .where(
      and(
        eq(schedules.semesterId, scope.semesterId),
        eq(schedules.classId, scope.classId),
        eq(schedules.subjectId, scope.subjectId),
        isNull(schedules.deletedAt),
        inArray(attendanceRecords.studentId, studentIds),
      ),
    )
    .groupBy(attendanceRecords.studentId);

  for (const row of rows) {
    map.set(row.studentId, {
      totalSessions,
      alpa: Number(row.alpa),
      sakit: Number(row.sakit),
      izin: Number(row.izin),
      dispensasi: Number(row.dispensasi),
    });
  }

  return { map, totalSessions };
}

export async function listTeachingScopes(
  user: CurrentUser,
  filters: GradingScopeFilters = {},
): Promise<ScopeListItem[]> {
  const conditions = [
    filters.semesterId ? eq(schedules.semesterId, filters.semesterId) : undefined,
    isNull(schedules.deletedAt),
    isNull(semesters.deletedAt),
    isNull(academicYears.deletedAt),
    isNull(classes.deletedAt),
    isNull(subjects.deletedAt),
    canReadAll(user) ? undefined : eq(schedules.teacherId, user.id),
  ];

  const rows = await getDb()
    .select({
      semesterId: semesters.id,
      semesterName: semesters.name,
      semesterStart: semesters.startDate,
      academicYearId: academicYears.id,
      academicYearName: academicYears.name,
      classId: classes.id,
      gradeLevel: classes.gradeLevel,
      section: classes.section,
      departmentCode: departments.code,
      subjectId: subjects.id,
      subjectCode: subjects.code,
      subjectName: subjects.name,
      teacherNames: sql<string>`string_agg(distinct ${users.name}, ', ')`,
      assessmentCount: sql<number>`(
        select count(*)
        from assessments a
        where a.semester_id = ${semesters.id}
          and a.class_id = ${classes.id}
          and a.subject_id = ${subjects.id}
          and a.deleted_at is null
      )`,
      studentCount: sql<number>`(
        select count(*)
        from student_enrollments se
        where se.class_id = ${classes.id}
          and se.academic_year_id = ${academicYears.id}
          and se.status = 'ACTIVE'
          and se.deleted_at is null
      )`,
      finalizedCount: sql<number>`(
        select count(*)
        from final_grades fg
        where fg.semester_id = ${semesters.id}
          and fg.class_id = ${classes.id}
          and fg.subject_id = ${subjects.id}
          and fg.status <> 'DRAFT'
      )`,
    })
    .from(schedules)
    .innerJoin(semesters, eq(schedules.semesterId, semesters.id))
    .innerJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
    .innerJoin(classes, eq(schedules.classId, classes.id))
    .innerJoin(departments, eq(classes.departmentId, departments.id))
    .innerJoin(subjects, eq(schedules.subjectId, subjects.id))
    .innerJoin(users, eq(schedules.teacherId, users.id))
    .where(and(...conditions))
    .groupBy(
      semesters.id,
      semesters.name,
      semesters.startDate,
      academicYears.id,
      academicYears.name,
      classes.id,
      classes.gradeLevel,
      classes.section,
      departments.code,
      subjects.id,
      subjects.code,
      subjects.name,
    )
    .orderBy(
      desc(semesters.startDate),
      asc(classes.gradeLevel),
      asc(classes.section),
      asc(subjects.name),
    );

  return rows.map((row) => ({
    ...row,
    teacherNames: row.teacherNames ?? "",
    assessmentCount: Number(row.assessmentCount),
    studentCount: Number(row.studentCount),
    finalizedCount: Number(row.finalizedCount),
  }));
}

export async function getScopeContext(
  scope: GradingScope,
  user: CurrentUser,
) {
  const context = await getScopeContextOrThrow(scope);
  await assertScopeReadable(scope, user);
  return context;
}

export async function getClassSubjectGradeSummary(
  scope: GradingScope,
  user: CurrentUser,
): Promise<ScopeGradeSummary> {
  const context = await getScopeContextOrThrow(scope);
  await assertScopeReadable(scope, user);

  const [schemeInfo, students, finalRows] = await Promise.all([
    getSchemeInfo(scope),
    getStudentsForScope(context),
    getDb()
      .select({
        studentId: finalGrades.studentId,
        status: finalGrades.status,
      })
      .from(finalGrades)
      .where(
        and(
          eq(finalGrades.semesterId, scope.semesterId),
          eq(finalGrades.classId, scope.classId),
          eq(finalGrades.subjectId, scope.subjectId),
        ),
      ),
  ]);

  const assessmentRows = await getScopeAssessments(scope, students.length);
  const assessmentIds = assessmentRows.map((row) => row.id);
  const [scores, attendanceResult] = await Promise.all([
    getScoresForAssessments(assessmentIds),
    getAttendanceForScope(
      scope,
      students.map((student) => student.id),
    ),
  ]);

  const calculationAssessments: AssessmentForCalculation[] =
    assessmentRows.map((row) => ({
      id: row.id,
      title: row.title,
      mode: row.mode,
      maxScore: row.maxScore,
      weight: row.weight,
    }));

  const finalByStudent = new Map(
    finalRows.map((row) => [row.studentId, row.status]),
  );

  const rows: StudentGradeRow[] = students.map((student) => {
    const attendance = attendanceResult.map.get(student.id) ?? {
      totalSessions: attendanceResult.totalSessions,
      alpa: 0,
      sakit: 0,
      izin: 0,
      dispensasi: 0,
    };
    const result = calculateStudentGrade({
      scheme: schemeInfo.scheme,
      assessments: calculationAssessments,
      scores,
      attendance,
      studentId: student.id,
    });
    const status = finalByStudent.get(student.id) ?? null;

    return {
      studentId: student.id,
      nisn: student.nisn,
      studentName: student.name,
      gender: student.gender,
      formativeScore: result.formativeScore,
      summativeScore: result.summativeScore,
      attendanceScore: result.attendanceScore,
      finalScore: result.finalScore,
      complete: result.complete,
      missing: result.missing,
      attendance,
      finalStatus: status,
      locked: status === "LOCKED",
    };
  });

  const completeCount = rows.filter((row) => row.complete).length;
  const finalCount = rows.filter(
    (row) => row.finalStatus === "FINAL" || row.finalStatus === "LOCKED",
  ).length;
  const lockedCount = rows.filter((row) => row.locked).length;

  const overallStatus: FinalGradeStatus | "NONE" =
    lockedCount > 0
      ? "LOCKED"
      : finalCount > 0
        ? "FINAL"
        : rows.length > 0
          ? "DRAFT"
          : "NONE";

  return {
    context,
    schemeInfo,
    assessments: assessmentRows,
    students,
    rows,
    totalSessions: attendanceResult.totalSessions,
    completeCount,
    finalCount,
    lockedCount,
    overallStatus,
    canManage: await canManageScope(scope, user),
    canFinalize: canFinalize(user),
  };
}

export async function getAssessmentDetail(
  assessmentId: string,
  user: CurrentUser,
): Promise<AssessmentDetail> {
  const rows = await getDb()
    .select({
      id: assessments.id,
      semesterId: assessments.semesterId,
      classId: assessments.classId,
      subjectId: assessments.subjectId,
      categoryId: assessments.categoryId,
      categoryName: assessmentCategories.name,
      mode: assessments.mode,
      title: assessments.title,
      date: assessments.date,
      maxScore: assessments.maxScore,
      weight: assessments.weight,
      status: assessments.status,
      teacherId: assessments.teacherId,
      teacherName: users.name,
    })
    .from(assessments)
    .innerJoin(
      assessmentCategories,
      eq(assessments.categoryId, assessmentCategories.id),
    )
    .innerJoin(users, eq(assessments.teacherId, users.id))
    .where(and(eq(assessments.id, assessmentId), isNull(assessments.deletedAt)))
    .limit(1);

  const assessment = rows[0];
  if (!assessment) throw new NotFoundError("Asesmen tidak ditemukan.");

  const scope = {
    semesterId: assessment.semesterId,
    classId: assessment.classId,
    subjectId: assessment.subjectId,
  };
  const context = await getScopeContextOrThrow(scope);
  await assertScopeReadable(scope, user);
  const schemeInfo = await getSchemeInfo(scope);

  const [students, entries, finalRows] = await Promise.all([
    getStudentsForScope(context),
    getDb()
      .select({
        studentId: gradeEntries.studentId,
        score: gradeEntries.score,
        note: gradeEntries.note,
      })
      .from(gradeEntries)
      .where(eq(gradeEntries.assessmentId, assessmentId)),
    getDb()
      .select({ status: finalGrades.status })
      .from(finalGrades)
      .where(
        and(
          eq(finalGrades.semesterId, scope.semesterId),
          eq(finalGrades.classId, scope.classId),
          eq(finalGrades.subjectId, scope.subjectId),
          inArray(finalGrades.status, ["FINAL", "LOCKED"]),
        ),
      )
      .limit(1),
  ]);

  const manageable = await canManageScope(scope, user);
  const hasFinalGrades = finalRows.length > 0;

  return {
    assessment: {
      ...assessment,
      maxScore: toNumber(assessment.maxScore) ?? 100,
      weight: toNumber(assessment.weight),
    },
    context,
    students,
    entries: entries.map((entry) => ({
      ...entry,
      score: toNumber(entry.score),
    })),
    canManage: manageable && assessment.status !== "LOCKED" && !hasFinalGrades,
    editable: manageable && assessment.status !== "LOCKED" && !hasFinalGrades,
    kktp: schemeInfo.kktp,
  };
}

export async function getFinalGradesForExport(
  scope: GradingScope,
  user: CurrentUser,
): Promise<FinalGradesExportData> {
  const context = await getScopeContext(scope, user);

  const [rows, teacherRows] = await Promise.all([
    getDb()
      .select({
        studentId: finalGrades.studentId,
        nisn: students.nisn,
        studentName: students.name,
        gender: students.gender,
        formativeScore: finalGrades.formativeScore,
        summativeScore: finalGrades.summativeScore,
        attendanceScore: finalGrades.attendanceScore,
        finalScore: finalGrades.finalScore,
        status: finalGrades.status,
        calculatedAt: finalGrades.calculatedAt,
        lockedAt: finalGrades.lockedAt,
        weightsSnapshot: finalGrades.weightsSnapshot,
      })
      .from(finalGrades)
      .innerJoin(students, eq(finalGrades.studentId, students.id))
      .where(
        and(
          eq(finalGrades.semesterId, scope.semesterId),
          eq(finalGrades.classId, scope.classId),
          eq(finalGrades.subjectId, scope.subjectId),
          inArray(finalGrades.status, ["FINAL", "LOCKED"]),
        ),
      )
      .orderBy(asc(students.name)),
    getDb()
      .select({ name: users.name })
      .from(schedules)
      .innerJoin(users, eq(schedules.teacherId, users.id))
      .where(
        and(
          eq(schedules.semesterId, scope.semesterId),
          eq(schedules.classId, scope.classId),
          eq(schedules.subjectId, scope.subjectId),
          isNull(schedules.deletedAt),
        ),
      ),
  ]);

  const teacherNames = [...new Set(teacherRows.map((row) => row.name))]
    .filter(Boolean)
    .join(", ");

  return {
    context,
    rows: rows.map((row) => ({
      studentId: row.studentId,
      nisn: row.nisn,
      studentName: row.studentName,
      gender: row.gender,
      formativeScore: toNumber(row.formativeScore),
      summativeScore: toNumber(row.summativeScore),
      attendanceScore: toNumber(row.attendanceScore),
      finalScore: toNumber(row.finalScore) ?? 0,
      status: row.status,
      calculatedAt: row.calculatedAt,
      lockedAt: row.lockedAt,
    })),
    weightsSnapshot: rows[0]?.weightsSnapshot ?? null,
    teacherNames,
  };
}

export type ClassMatrixSubject = {
  id: string;
  code: string;
  name: string;
};

export type ClassMatrixCell = {
  finalScore: number | null;
  status: FinalGradeStatus | null;
  formativeScore: number | null;
  summativeScore: number | null;
  attendanceScore: number | null;
};

export type ClassFinalGradesMatrix = {
  context: {
    semesterId: string;
    semesterName: "GANJIL" | "GENAP";
    academicYearId: string;
    academicYearName: string;
    classId: string;
    gradeLevel: number;
    section: string;
    departmentCode: string;
    departmentName: string;
    homeroomTeacherName: string | null;
  };
  subjects: ClassMatrixSubject[];
  students: ScopeStudent[];
  cells: Map<string, Map<string, ClassMatrixCell>>;
  weightsBySubject: Map<string, unknown>;
  summary: {
    subjectCount: number;
    studentCount: number;
    incompleteSubjectCount: number;
    missingCellCount: number;
    totalCellCount: number;
  };
};

export async function getClassFinalGradesMatrix(
  scope: { semesterId: string; classId: string },
  user: CurrentUser,
): Promise<ClassFinalGradesMatrix> {
  const [contextRow] = await getDb()
    .select({
      semesterId: semesters.id,
      semesterName: semesters.name,
      academicYearId: academicYears.id,
      academicYearName: academicYears.name,
      classId: classes.id,
      gradeLevel: classes.gradeLevel,
      section: classes.section,
      departmentCode: departments.code,
      departmentName: departments.name,
      homeroomTeacherId: classes.homeroomTeacherId,
      homeroomTeacherName: users.name,
    })
    .from(classes)
    .innerJoin(departments, eq(classes.departmentId, departments.id))
    .innerJoin(semesters, eq(classes.academicYearId, semesters.academicYearId))
    .innerJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
    .leftJoin(users, eq(classes.homeroomTeacherId, users.id))
    .where(
      and(
        eq(classes.id, scope.classId),
        eq(semesters.id, scope.semesterId),
        isNull(classes.deletedAt),
        isNull(semesters.deletedAt),
        isNull(academicYears.deletedAt),
        isNull(departments.deletedAt),
      ),
    )
    .limit(1);

  if (!contextRow) {
    throw new NotFoundError("Kelas atau semester tidak ditemukan.");
  }

  if (!canReadAll(user) && contextRow.homeroomTeacherId !== user.id) {
    throw new ForbiddenError(
      "Anda tidak memiliki akses ke rekap nilai kelas ini.",
    );
  }

  const [subjectRows, studentRows, gradeRows] = await Promise.all([
    getDb()
      .select({
        id: subjects.id,
        code: subjects.code,
        name: subjects.name,
      })
      .from(classSubjects)
      .innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
      .where(
        and(
          eq(classSubjects.classId, scope.classId),
          eq(classSubjects.isActive, true),
          isNull(subjects.deletedAt),
        ),
      )
      .orderBy(asc(subjects.code)),
    getDb()
      .select({
        id: students.id,
        nisn: students.nisn,
        name: students.name,
        gender: students.gender,
      })
      .from(studentEnrollments)
      .innerJoin(students, eq(studentEnrollments.studentId, students.id))
      .where(
        and(
          eq(studentEnrollments.classId, scope.classId),
          eq(studentEnrollments.academicYearId, contextRow.academicYearId),
          eq(studentEnrollments.status, "ACTIVE"),
          isNull(studentEnrollments.deletedAt),
          eq(students.isActive, true),
          isNull(students.deletedAt),
        ),
      )
      .orderBy(asc(students.name)),
    getDb()
      .select({
        studentId: finalGrades.studentId,
        subjectId: finalGrades.subjectId,
        finalScore: finalGrades.finalScore,
        status: finalGrades.status,
        formativeScore: finalGrades.formativeScore,
        summativeScore: finalGrades.summativeScore,
        attendanceScore: finalGrades.attendanceScore,
        weightsSnapshot: finalGrades.weightsSnapshot,
      })
      .from(finalGrades)
      .where(
        and(
          eq(finalGrades.semesterId, scope.semesterId),
          eq(finalGrades.classId, scope.classId),
          inArray(finalGrades.status, ["FINAL", "LOCKED"]),
        ),
      ),
  ]);

  const subjectsList = subjectRows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
  }));
  const studentsList = studentRows.map((row) => ({
    id: row.id,
    nisn: row.nisn,
    name: row.name,
    gender: row.gender,
  }));

  const cells = new Map<string, Map<string, ClassMatrixCell>>();
  const weightsBySubject = new Map<string, unknown>();
  for (const row of gradeRows) {
    const subjectCells =
      cells.get(row.studentId) ?? new Map<string, ClassMatrixCell>();
    subjectCells.set(row.subjectId, {
      finalScore: toNumber(row.finalScore),
      status: row.status,
      formativeScore: toNumber(row.formativeScore),
      summativeScore: toNumber(row.summativeScore),
      attendanceScore: toNumber(row.attendanceScore),
    });
    cells.set(row.studentId, subjectCells);
    if (!weightsBySubject.has(row.subjectId)) {
      weightsBySubject.set(row.subjectId, row.weightsSnapshot);
    }
  }

  const totalCellCount = subjectsList.length * studentsList.length;
  let missingCellCount = 0;
  let incompleteSubjectCount = 0;
  for (const subject of subjectsList) {
    let subjectMissing = 0;
    for (const student of studentsList) {
      if (!cells.get(student.id)?.get(subject.id)) {
        subjectMissing += 1;
      }
    }
    missingCellCount += subjectMissing;
    if (subjectMissing > 0) incompleteSubjectCount += 1;
  }

  return {
    context: {
      semesterId: contextRow.semesterId,
      semesterName: contextRow.semesterName,
      academicYearId: contextRow.academicYearId,
      academicYearName: contextRow.academicYearName,
      classId: contextRow.classId,
      gradeLevel: contextRow.gradeLevel,
      section: contextRow.section,
      departmentCode: contextRow.departmentCode,
      departmentName: contextRow.departmentName,
      homeroomTeacherName: contextRow.homeroomTeacherName,
    },
    subjects: subjectsList,
    students: studentsList,
    cells,
    weightsBySubject,
    summary: {
      subjectCount: subjectsList.length,
      studentCount: studentsList.length,
      incompleteSubjectCount,
      missingCellCount,
      totalCellCount,
    },
  };
}

export async function listAssessmentCategories(includeInactive = false) {
  return getDb()
    .select()
    .from(assessmentCategories)
    .where(
      includeInactive
        ? isNull(assessmentCategories.deletedAt)
        : and(
            isNull(assessmentCategories.deletedAt),
            eq(assessmentCategories.isActive, true),
          ),
    )
    .orderBy(asc(assessmentCategories.sortOrder), asc(assessmentCategories.name));
}

export async function createAssessmentCategory(
  input: AssessmentCategoryInput,
  user: CurrentUser,
) {
  if (!hasPermission(user.roles, "manage:assessment_categories")) {
    throw new ForbiddenError();
  }
  try {
    const db = getDbPool();
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(assessmentCategories)
        .values({
          name: input.name,
          defaultMode: input.defaultMode,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        })
        .returning();
      await writeAudit(tx, {
        actorId: user.id,
        action: "assessment_category.create",
        entityType: "assessment_category",
        entityId: row.id,
        payload: { name: row.name },
      });
      return row;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "Nama kategori sudah dipakai untuk mode ini.",
      );
    }
    throw error;
  }
}

export async function updateAssessmentCategory(
  input: AssessmentCategoryInput,
  user: CurrentUser,
) {
  if (!hasPermission(user.roles, "manage:assessment_categories")) {
    throw new ForbiddenError();
  }
  if (!input.id) throw new ValidationError("Kategori tidak ditemukan.");
  const categoryId = input.id;
  try {
    const [existing] = await getDb()
      .select({ defaultMode: assessmentCategories.defaultMode })
      .from(assessmentCategories)
      .where(
        and(
          eq(assessmentCategories.id, categoryId),
          isNull(assessmentCategories.deletedAt),
        ),
      )
      .limit(1);
    if (!existing) throw new NotFoundError("Kategori tidak ditemukan.");

    if (existing.defaultMode !== input.defaultMode) {
      const [used] = await getDb()
        .select({ total: count(assessments.id) })
        .from(assessments)
        .where(
          and(
            eq(assessments.categoryId, categoryId),
            isNull(assessments.deletedAt),
          ),
        );
      if (Number(used?.total ?? 0) > 0) {
        throw new ValidationError(
          "Mode kategori tidak dapat diubah karena sudah dipakai asesmen.",
        );
      }
    }

    const db = getDbPool();
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(assessmentCategories)
        .set({
          name: input.name,
          defaultMode: input.defaultMode,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(assessmentCategories.id, categoryId),
            isNull(assessmentCategories.deletedAt),
          ),
        )
        .returning();
      if (!row) throw new NotFoundError("Kategori tidak ditemukan.");
      await writeAudit(tx, {
        actorId: user.id,
        action: "assessment_category.update",
        entityType: "assessment_category",
        entityId: row.id,
        payload: { name: row.name },
      });
      return row;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "Nama kategori sudah dipakai untuk mode ini.",
      );
    }
    throw error;
  }
}

export async function setAssessmentCategoryActive(
  id: string,
  isActive: boolean,
  user: CurrentUser,
) {
  if (!hasPermission(user.roles, "manage:assessment_categories")) {
    throw new ForbiddenError();
  }
  const db = getDbPool();
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(assessmentCategories)
      .set({ isActive, updatedAt: new Date() })
      .where(
        and(
          eq(assessmentCategories.id, id),
          isNull(assessmentCategories.deletedAt),
        ),
      )
      .returning();
    if (!row) throw new NotFoundError("Kategori tidak ditemukan.");
    await writeAudit(tx, {
      actorId: user.id,
      action: isActive
        ? "assessment_category.activate"
        : "assessment_category.deactivate",
      entityType: "assessment_category",
      entityId: row.id,
      payload: { name: row.name },
    });
  });
}

export async function deleteAssessmentCategory(
  id: string,
  user: CurrentUser,
) {
  if (!hasPermission(user.roles, "manage:assessment_categories")) {
    throw new ForbiddenError();
  }
  const db = getDbPool();
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(assessmentCategories)
      .where(
        and(
          eq(assessmentCategories.id, id),
          isNull(assessmentCategories.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new NotFoundError("Kategori tidak ditemukan.");

    const [assessmentCount] = await tx
      .select({ total: count() })
      .from(assessments)
      .where(eq(assessments.categoryId, id));
    if (Number(assessmentCount?.total ?? 0) > 0) {
      throw new ConflictError(
        "Kategori tidak dapat dihapus permanen karena sudah dipakai asesmen. Gunakan Nonaktifkan.",
      );
    }

    await tx
      .delete(assessmentCategories)
      .where(eq(assessmentCategories.id, id));
    await writeAudit(tx, {
      actorId: user.id,
      action: "assessment_category.delete",
      entityType: "assessment_category",
      entityId: id,
      payload: { name: row.name },
    });
  });
}

export async function listGradingSubjects(
  semesterId: string,
  user: CurrentUser,
): Promise<GradingSubjectRow[]> {
  if (!hasPermission(user.roles, "manage:grading_scheme")) {
    throw new ForbiddenError();
  }

  const rows = await getDb()
    .select({
      id: subjects.id,
      code: subjects.code,
      name: subjects.name,
      schemeId: gradingSchemes.id,
      attendanceWeight: gradingSchemes.attendanceWeight,
      formativeWeight: gradingSchemes.formativeWeight,
      summativeWeight: gradingSchemes.summativeWeight,
      attendancePolicy: gradingSchemes.attendancePolicy,
      kktp: gradingSchemes.kktp,
      rounding: gradingSchemes.rounding,
    })
    .from(subjects)
    .leftJoin(
      gradingSchemes,
      and(
        eq(gradingSchemes.subjectId, subjects.id),
        eq(gradingSchemes.semesterId, semesterId),
        isNull(gradingSchemes.deletedAt),
      ),
    )
    .where(and(isNull(subjects.deletedAt), eq(subjects.isActive, true)))
    .orderBy(asc(subjects.name));

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    schemeId: row.schemeId,
    attendanceWeight: toNumber(row.attendanceWeight) ?? 0,
    formativeWeight: toNumber(row.formativeWeight) ?? 0,
    summativeWeight: toNumber(row.summativeWeight) ?? 0,
    attendancePolicy: row.attendancePolicy ?? DEFAULT_SCHEME.attendancePolicy,
    kktp: toNumber(row.kktp),
    rounding: row.rounding ?? 0,
    isDefault: !row.schemeId,
  }));
}

export async function upsertGradingScheme(
  input: GradingSchemeInput,
  user: CurrentUser,
) {
  if (!hasPermission(user.roles, "manage:grading_scheme")) {
    throw new ForbiddenError();
  }

  const db = getDbPool();
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: gradingSchemes.id })
      .from(gradingSchemes)
      .where(
        and(
          eq(gradingSchemes.semesterId, input.semesterId),
          eq(gradingSchemes.subjectId, input.subjectId),
          isNull(gradingSchemes.deletedAt),
        ),
      )
      .limit(1);

    let row;
    if (existing) {
      [row] = await tx
        .update(gradingSchemes)
        .set({
          attendanceWeight: String(input.attendanceWeight),
          formativeWeight: String(input.formativeWeight),
          summativeWeight: String(input.summativeWeight),
          attendancePolicy: input.attendancePolicy,
          kktp: input.kktp === null ? null : String(input.kktp),
          rounding: input.rounding,
          updatedAt: new Date(),
        })
        .where(eq(gradingSchemes.id, existing.id))
        .returning();
    } else {
      [row] = await tx
        .insert(gradingSchemes)
        .values({
          semesterId: input.semesterId,
          subjectId: input.subjectId,
          attendanceWeight: String(input.attendanceWeight),
          formativeWeight: String(input.formativeWeight),
          summativeWeight: String(input.summativeWeight),
          attendancePolicy: input.attendancePolicy,
          kktp: input.kktp === null ? null : String(input.kktp),
          rounding: input.rounding,
          createdBy: user.id,
        })
        .returning();
    }

    await writeAudit(tx, {
      actorId: user.id,
      action: "grading_scheme.upsert",
      entityType: "grading_scheme",
      entityId: row.id,
      payload: {
        semesterId: input.semesterId,
        subjectId: input.subjectId,
        attendanceWeight: input.attendanceWeight,
        formativeWeight: input.formativeWeight,
        summativeWeight: input.summativeWeight,
        attendancePolicy: input.attendancePolicy,
      },
    });

    return row;
  });
}

export async function deleteGradingScheme(
  semesterId: string,
  subjectId: string,
  user: CurrentUser,
) {
  if (!hasPermission(user.roles, "manage:grading_scheme")) {
    throw new ForbiddenError();
  }
  const db = getDbPool();
  await db.transaction(async (tx) => {
    const [scheme] = await tx
      .select({ id: gradingSchemes.id })
      .from(gradingSchemes)
      .where(
        and(
          eq(gradingSchemes.semesterId, semesterId),
          eq(gradingSchemes.subjectId, subjectId),
          isNull(gradingSchemes.deletedAt),
        ),
      )
      .limit(1);
    if (!scheme) throw new NotFoundError("Skema nilai tidak ditemukan.");

    const [finalGradeCount] = await tx
      .select({ total: count() })
      .from(finalGrades)
      .where(eq(finalGrades.schemeId, scheme.id));
    if (Number(finalGradeCount?.total ?? 0) > 0) {
      throw new ConflictError(
        "Skema tidak dapat dihapus karena sudah dipakai nilai final. Unlock nilai terlebih dahulu bila perlu.",
      );
    }

    await tx.delete(gradingSchemes).where(eq(gradingSchemes.id, scheme.id));
    await writeAudit(tx, {
      actorId: user.id,
      action: "grading_scheme.delete",
      entityType: "grading_scheme",
      entityId: scheme.id,
      payload: { semesterId, subjectId },
    });
  });
}

async function resolveScopeTeacher(scope: GradingScope, user: CurrentUser) {
  const rows = await getDb()
    .select({ teacherId: schedules.teacherId })
    .from(schedules)
    .where(
      and(
        eq(schedules.semesterId, scope.semesterId),
        eq(schedules.classId, scope.classId),
        eq(schedules.subjectId, scope.subjectId),
        isNull(schedules.deletedAt),
      ),
    )
    .limit(20);

  if (rows.length === 0) {
    throw new ValidationError(
      "Belum ada jadwal untuk kelas-mapel ini. Buat jadwal terlebih dahulu.",
    );
  }

  if (rows.some((row) => row.teacherId === user.id)) return user.id;
  return rows[0].teacherId;
}

async function getAssessmentRecord(assessmentId: string) {
  const [row] = await getDb()
    .select()
    .from(assessments)
    .where(and(eq(assessments.id, assessmentId), isNull(assessments.deletedAt)))
    .limit(1);
  if (!row) throw new NotFoundError("Asesmen tidak ditemukan.");
  return row;
}

async function assertCategoryExists(
  categoryId: string,
  mode: AssessmentMode,
  allowInactiveId?: string,
) {
  const [row] = await getDb()
    .select({ id: assessmentCategories.id })
    .from(assessmentCategories)
    .where(
      and(
        eq(assessmentCategories.id, categoryId),
        eq(assessmentCategories.defaultMode, mode),
        allowInactiveId === categoryId
          ? undefined
          : and(
              isNull(assessmentCategories.deletedAt),
              eq(assessmentCategories.isActive, true),
            ),
      ),
    )
    .limit(1);
  if (!row) {
    throw new ValidationError(
      "Kategori asesmen tidak ditemukan atau tidak sesuai dengan mode asesmen.",
    );
  }
}

export async function createAssessment(
  input: AssessmentInput,
  user: CurrentUser,
) {
  const scope = {
    semesterId: input.semesterId,
    classId: input.classId,
    subjectId: input.subjectId,
  };
  await getScopeContextOrThrow(scope);
  await assertScopeManageable(scope, user);
  await assertCategoryExists(input.categoryId, input.mode);

  const teacherId = await resolveScopeTeacher(scope, user);
  const db = getDbPool();

  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(assessments)
        .values({
          semesterId: input.semesterId,
          classId: input.classId,
          subjectId: input.subjectId,
          teacherId,
          categoryId: input.categoryId,
          mode: input.mode,
          title: input.title,
          date: input.date ?? null,
          maxScore: String(input.maxScore),
          weight: input.weight === null ? null : String(input.weight),
          status: "DRAFT",
          createdBy: user.id,
        })
        .returning();

      await writeAudit(tx, {
        actorId: user.id,
        action: "assessment.create",
        entityType: "assessment",
        entityId: row.id,
        payload: {
          semesterId: input.semesterId,
          classId: input.classId,
          subjectId: input.subjectId,
          mode: input.mode,
          title: input.title,
        },
      });

      return row;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "Judul asesmen sudah dipakai pada kelas-mapel-semester ini.",
      );
    }
    throw error;
  }
}

export async function updateAssessment(
  assessmentId: string,
  input: AssessmentInput,
  user: CurrentUser,
) {
  const existing = await getAssessmentRecord(assessmentId);
  const scope = {
    semesterId: existing.semesterId,
    classId: existing.classId,
    subjectId: existing.subjectId,
  };
  await assertScopeManageable(scope, user);
  await assertFinalGradesEditable(scope);
  await assertCategoryExists(
    input.categoryId,
    input.mode,
    existing.categoryId,
  );

  const [maxRow] = await getDb()
    .select({ max: sql<number>`max(${gradeEntries.score})` })
    .from(gradeEntries)
    .where(eq(gradeEntries.assessmentId, assessmentId));
  const maxExisting = toNumber(maxRow?.max);
  if (maxExisting !== null && input.maxScore < maxExisting) {
    throw new ValidationError(
      `Nilai maksimum tidak boleh lebih kecil dari nilai tertinggi yang sudah diinput (${maxExisting}).`,
    );
  }

  try {
    const db = getDbPool();
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(assessments)
        .set({
          categoryId: input.categoryId,
          mode: input.mode,
          title: input.title,
          date: input.date ?? null,
          maxScore: String(input.maxScore),
          weight: input.weight === null ? null : String(input.weight),
          updatedAt: new Date(),
        })
        .where(eq(assessments.id, assessmentId))
        .returning();

      if (!row) throw new NotFoundError("Asesmen tidak ditemukan.");

      await writeAudit(tx, {
        actorId: user.id,
        action: "assessment.update",
        entityType: "assessment",
        entityId: row.id,
        payload: { title: row.title, mode: row.mode },
      });
      return row;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "Judul asesmen sudah dipakai pada kelas-mapel-semester ini.",
      );
    }
    throw error;
  }
}

export async function softDeleteAssessment(
  assessmentId: string,
  user: CurrentUser,
) {
  const existing = await getAssessmentRecord(assessmentId);
  const scope = {
    semesterId: existing.semesterId,
    classId: existing.classId,
    subjectId: existing.subjectId,
  };
  await assertScopeManageable(scope, user);
  await assertFinalGradesEditable(scope);

  const db = getDbPool();
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(assessments)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(assessments.id, assessmentId))
      .returning();

    if (!row) throw new NotFoundError("Asesmen tidak ditemukan.");

    await writeAudit(tx, {
      actorId: user.id,
      action: "assessment.delete",
      entityType: "assessment",
      entityId: row.id,
      payload: { title: row.title, mode: row.mode },
    });
  });
}

export async function saveGradeEntries(
  assessmentId: string,
  entries: GradeEntryInput[],
  user: CurrentUser,
) {
  const assessment = await getAssessmentRecord(assessmentId);
  const scope = {
    semesterId: assessment.semesterId,
    classId: assessment.classId,
    subjectId: assessment.subjectId,
  };
  await assertScopeManageable(scope, user);
  await assertFinalGradesEditable(scope);

  const context = await getScopeContextOrThrow(scope);
  const students = await getStudentsForScope(context);
  const activeStudentIds = new Set(students.map((student) => student.id));
  const maxScore = toNumber(assessment.maxScore) ?? 100;

  const seen = new Set<string>();
  for (const entry of entries) {
    if (!activeStudentIds.has(entry.studentId)) {
      throw new ValidationError(
        "Ada siswa yang tidak terdaftar aktif pada kelas ini.",
      );
    }
    if (seen.has(entry.studentId)) {
      throw new ValidationError("Siswa yang sama muncul lebih dari sekali.");
    }
    seen.add(entry.studentId);
    if (entry.score !== null && (entry.score < 0 || entry.score > maxScore)) {
      throw new ValidationError(
        `Nilai harus berada antara 0 dan ${maxScore}.`,
      );
    }
  }

  if (entries.length === 0) return 0;

  const db = getDbPool();
  await db.transaction(async (tx) => {
    await tx
      .insert(gradeEntries)
      .values(
        entries.map((entry) => ({
          assessmentId,
          studentId: entry.studentId,
          score: entry.score === null ? null : String(entry.score),
          note: entry.note,
          updatedBy: user.id,
        })),
      )
      .onConflictDoUpdate({
        target: [gradeEntries.assessmentId, gradeEntries.studentId],
        set: {
          score: sql`excluded.score`,
          note: sql`excluded.note`,
          updatedBy: sql`excluded.updated_by`,
          updatedAt: new Date(),
        },
      });

    const missingCount = entries.filter(
      (entry) => entry.score === null,
    ).length;
    await tx
      .update(assessments)
      .set({
        status: missingCount === 0 ? "SUBMITTED" : "DRAFT",
        updatedAt: new Date(),
      })
      .where(eq(assessments.id, assessmentId));

    await writeAudit(tx, {
      actorId: user.id,
      action: "grade_entries.save",
      entityType: "assessment",
      entityId: assessmentId,
      payload: {
        students: entries.length,
        missing: missingCount,
      },
    });
  });

  return entries.length;
}

export async function finalizeClassSubjectGrades(
  scope: GradingScope,
  user: CurrentUser,
) {
  if (!canFinalize(user)) throw new ForbiddenError();

  const summary = await getClassSubjectGradeSummary(scope, user);
  if (summary.students.length === 0) {
    throw new ValidationError("Belum ada siswa aktif pada kelas ini.");
  }

  const incomplete = summary.rows.filter((row) => !row.complete);
  if (incomplete.length > 0) {
    const names = incomplete
      .slice(0, 5)
      .map((row) => `${row.studentName}: ${row.missing.join(", ")}`)
      .join("; ");
    throw new ValidationError(
      `Finalisasi diblokir karena nilai belum lengkap. ${names}${
        incomplete.length > 5 ? "; dan lainnya" : ""
      }.`,
    );
  }

  if (summary.overallStatus === "LOCKED") {
    throw new ValidationError(
      "Nilai sudah terkunci. Minta Admin membuka kunci terlebih dahulu.",
    );
  }

  const weightsSnapshot = {
    attendanceWeight: summary.schemeInfo.scheme.attendanceWeight,
    formativeWeight: summary.schemeInfo.scheme.formativeWeight,
    summativeWeight: summary.schemeInfo.scheme.summativeWeight,
    attendancePolicy: summary.schemeInfo.scheme.attendancePolicy,
    rounding: summary.schemeInfo.scheme.rounding,
  };

  const db = getDbPool();
  await db.transaction(async (tx) => {
    for (const row of summary.rows) {
      if (row.finalScore === null) continue;

      await tx
        .insert(finalGrades)
        .values({
          studentId: row.studentId,
          semesterId: scope.semesterId,
          subjectId: scope.subjectId,
          classId: scope.classId,
          schemeId: summary.schemeInfo.schemeId,
          formativeScore:
            row.formativeScore === null ? null : String(row.formativeScore),
          summativeScore:
            row.summativeScore === null ? null : String(row.summativeScore),
          attendanceScore:
            row.attendanceScore === null ? null : String(row.attendanceScore),
          finalScore: String(row.finalScore),
          weightsSnapshot,
          status: "FINAL",
          calculatedAt: new Date(),
          lockedAt: null,
          lockedBy: null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            finalGrades.studentId,
            finalGrades.semesterId,
            finalGrades.subjectId,
          ],
          set: {
            classId: scope.classId,
            schemeId: summary.schemeInfo.schemeId,
            formativeScore:
              row.formativeScore === null
                ? null
                : String(row.formativeScore),
            summativeScore:
              row.summativeScore === null
                ? null
                : String(row.summativeScore),
            attendanceScore:
              row.attendanceScore === null
                ? null
                : String(row.attendanceScore),
            finalScore: String(row.finalScore),
            weightsSnapshot,
            status: "FINAL",
            calculatedAt: new Date(),
            lockedAt: null,
            lockedBy: null,
            updatedAt: new Date(),
          },
        });
    }

    await writeAudit(tx, {
      actorId: user.id,
      action: "nilai.finalize",
      entityType: "class_subject",
      entityId: scope.classId,
      payload: {
        ...scope,
        students: summary.rows.length,
        schemeId: summary.schemeInfo.schemeId,
      },
    });
  });

  return summary.rows.length;
}

export async function lockClassSubjectGrades(
  scope: GradingScope,
  user: CurrentUser,
) {
  if (!canFinalize(user)) throw new ForbiddenError();

  const [row] = await getDb()
    .select({ total: count(finalGrades.studentId) })
    .from(finalGrades)
    .where(
      and(
        eq(finalGrades.semesterId, scope.semesterId),
        eq(finalGrades.classId, scope.classId),
        eq(finalGrades.subjectId, scope.subjectId),
        eq(finalGrades.status, "FINAL"),
      ),
    );

  if (Number(row?.total ?? 0) === 0) {
    throw new ValidationError("Finalisasi nilai terlebih dahulu sebelum mengunci.");
  }

  const db = getDbPool();
  await db.transaction(async (tx) => {
    await tx
      .update(finalGrades)
      .set({
        status: "LOCKED",
        lockedAt: new Date(),
        lockedBy: user.id,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(finalGrades.semesterId, scope.semesterId),
          eq(finalGrades.classId, scope.classId),
          eq(finalGrades.subjectId, scope.subjectId),
        ),
      );

    await tx
      .update(assessments)
      .set({ status: "LOCKED", updatedAt: new Date() })
      .where(
        and(
          eq(assessments.semesterId, scope.semesterId),
          eq(assessments.classId, scope.classId),
          eq(assessments.subjectId, scope.subjectId),
          isNull(assessments.deletedAt),
        ),
      );

    await writeAudit(tx, {
      actorId: user.id,
      action: "nilai.lock",
      entityType: "class_subject",
      entityId: scope.classId,
      payload: scope,
    });
  });
}

export async function unlockClassSubjectGrades(
  input: UnlockGradesInput,
  user: CurrentUser,
) {
  if (!isAdmin(user.roles)) {
    throw new ForbiddenError("Hanya Admin yang dapat membuka kunci nilai.");
  }

  const scope: GradingScope = {
    semesterId: input.semesterId,
    classId: input.classId,
    subjectId: input.subjectId,
  };

  const [row] = await getDb()
    .select({ total: count(finalGrades.studentId) })
    .from(finalGrades)
    .where(
      and(
        eq(finalGrades.semesterId, scope.semesterId),
        eq(finalGrades.classId, scope.classId),
        eq(finalGrades.subjectId, scope.subjectId),
      ),
    );

  if (Number(row?.total ?? 0) === 0) {
    throw new ValidationError("Belum ada nilai yang difinalisasi.");
  }

  const db = getDbPool();
  await db.transaction(async (tx) => {
    await tx
      .update(finalGrades)
      .set({
        status: "DRAFT",
        lockedAt: null,
        lockedBy: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(finalGrades.semesterId, scope.semesterId),
          eq(finalGrades.classId, scope.classId),
          eq(finalGrades.subjectId, scope.subjectId),
        ),
      );

    await tx
      .update(assessments)
      .set({ status: "SUBMITTED", updatedAt: new Date() })
      .where(
        and(
          eq(assessments.semesterId, scope.semesterId),
          eq(assessments.classId, scope.classId),
          eq(assessments.subjectId, scope.subjectId),
          isNull(assessments.deletedAt),
        ),
      );

    await writeAudit(tx, {
      actorId: user.id,
      action: "nilai.unlock",
      entityType: "class_subject",
      entityId: scope.classId,
      payload: { ...scope, reason: input.reason },
    });
  });
}
