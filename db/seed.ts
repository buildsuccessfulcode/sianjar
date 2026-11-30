import "@/scripts/load-env";

import bcrypt from "bcryptjs";
import { and, eq, isNull } from "drizzle-orm";

import {
  academicYears,
  assessmentCategories,
  attendanceRecords,
  classes,
  classSubjects,
  departments,
  gradingSchemes,
  journals,
  schedules,
  semesterDays,
  semesters,
  studentEnrollments,
  students,
  subjects,
  teacherProfiles,
  teacherSubjects,
  teachingAssignments,
  timeSlots,
  userRoles,
  users,
} from "@/db/schema";
import {
  ACADEMIC_YEAR,
  ACTIVE_DAYS,
  CLASSES,
  DEPARTMENTS,
  HOMEROOM_STAFF,
  SCHEDULES,
  SEMESTER,
  SUBJECTS,
  TEACHERS,
  timeSlotsForDay,
} from "@/db/seed-data/jadwal-2026-2027";
import { getDbPool } from "@/lib/db";

const DEFAULT_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Admin123!";
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@sekolah.sch.id";
const WAKA_EMAIL = "waka@sekolah.sch.id";

const STUDENT_SEEDS: { name: string; gender: "L" | "P" }[] = [
  { name: "Ahmad Fauzi", gender: "L" },
  { name: "Budi Santoso", gender: "L" },
  { name: "Citra Dewi", gender: "P" },
  { name: "Dewi Lestari", gender: "P" },
  { name: "Eko Saputra", gender: "L" },
  { name: "Fitri Handayani", gender: "P" },
  { name: "Gilang Ramadhan", gender: "L" },
  { name: "Hana Permata", gender: "P" },
  { name: "Indra Gunawan", gender: "L" },
  { name: "Jihan Aulia", gender: "P" },
  { name: "Kevin Pratama", gender: "L" },
  { name: "Lina Marlina", gender: "P" },
  { name: "Muhammad Rizky", gender: "L" },
  { name: "Nabila Putri", gender: "P" },
  { name: "Oscar Mahendra", gender: "L" },
  { name: "Putri Anjani", gender: "P" },
  { name: "Qori Ramadhan", gender: "L" },
  { name: "Rina Wulandari", gender: "P" },
  { name: "Sinta Dewi", gender: "P" },
  { name: "Taufik Hidayat", gender: "L" },
  { name: "Umar Faruq", gender: "L" },
  { name: "Vina Oktaviani", gender: "P" },
  { name: "Wahyu Setiawan", gender: "L" },
  { name: "Xena Amelia", gender: "P" },
  { name: "Yogi Pratama", gender: "L" },
  { name: "Zahra Nabila", gender: "P" },
  { name: "Arif Budiman", gender: "L" },
  { name: "Bunga Citra", gender: "P" },
  { name: "Candra Wijaya", gender: "L" },
  { name: "Dina Ayu", gender: "P" },
];

const ASSESSMENT_CATEGORY_SEEDS = [
  { name: "Tugas", defaultMode: "FORMATIF" as const, sortOrder: 1 },
  { name: "Kuis", defaultMode: "FORMATIF" as const, sortOrder: 2 },
  { name: "Praktik", defaultMode: "FORMATIF" as const, sortOrder: 3 },
  { name: "Praktik", defaultMode: "SUMATIF" as const, sortOrder: 4 },
  { name: "Proyek", defaultMode: "FORMATIF" as const, sortOrder: 5 },
  { name: "Proyek", defaultMode: "SUMATIF" as const, sortOrder: 6 },
  { name: "Ulangan Harian", defaultMode: "SUMATIF" as const, sortOrder: 7 },
  { name: "ASTS", defaultMode: "SUMATIF" as const, sortOrder: 8 },
  { name: "ASAT", defaultMode: "SUMATIF" as const, sortOrder: 9 },
  { name: "Lainnya", defaultMode: "FORMATIF" as const, sortOrder: 10 },
  { name: "Lainnya", defaultMode: "SUMATIF" as const, sortOrder: 11 },
];

async function main() {
  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
  const db = getDbPool();

  await db.transaction(async (tx) => {
    const existing = await tx.select({ id: users.id }).from(users).limit(1);
    if (existing.length > 0) {
      const [activeSemester] = await tx
        .select({ id: semesters.id })
        .from(semesters)
        .innerJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
        .where(
          and(
            eq(semesters.isActive, true),
            eq(academicYears.isActive, true),
            isNull(semesters.deletedAt),
            isNull(academicYears.deletedAt),
          ),
        )
        .limit(1);

      if (activeSemester) {
        const [admin] = await tx
          .select({ id: users.id })
          .from(users)
          .innerJoin(userRoles, eq(userRoles.userId, users.id))
          .where(
            and(
              eq(userRoles.role, "ADMIN"),
              isNull(users.deletedAt),
              eq(users.isActive, true),
            ),
          )
          .limit(1);

        if (admin) {
          const existingCategories = await tx
            .select({
              name: assessmentCategories.name,
              defaultMode: assessmentCategories.defaultMode,
            })
            .from(assessmentCategories)
            .where(isNull(assessmentCategories.deletedAt));
          const categoryKeys = new Set(
            existingCategories.map(
              (row) => `${row.name}|${row.defaultMode}`,
            ),
          );
          const missingCategories = ASSESSMENT_CATEGORY_SEEDS.filter(
            (row) => !categoryKeys.has(`${row.name}|${row.defaultMode}`),
          );
          if (missingCategories.length > 0) {
            await tx.insert(assessmentCategories).values(missingCategories);
          }

          const subjectRows = await tx
            .select({ id: subjects.id })
            .from(subjects)
            .where(
              and(isNull(subjects.deletedAt), eq(subjects.isActive, true)),
            );
          const existingSchemes = await tx
            .select({ subjectId: gradingSchemes.subjectId })
            .from(gradingSchemes)
            .where(
              and(
                eq(gradingSchemes.semesterId, activeSemester.id),
                isNull(gradingSchemes.deletedAt),
              ),
            );
          const schemeSubjects = new Set(
            existingSchemes.map((row) => row.subjectId),
          );
          const missingSchemes = subjectRows
            .filter((row) => !schemeSubjects.has(row.id))
            .map((row) => ({
              semesterId: activeSemester.id,
              subjectId: row.id,
              attendanceWeight: "10",
              formativeWeight: "40",
              summativeWeight: "50",
              attendancePolicy: "ALPA_ONLY" as const,
              rounding: 0,
              createdBy: admin.id,
            }));
          if (missingSchemes.length > 0) {
            await tx.insert(gradingSchemes).values(missingSchemes);
          }
        }
      }

      console.log(
        "Seed pengguna dilewati: database sudah memiliki pengguna. Kategori asesmen dan skema nilai default dipastikan tersedia.",
      );
      return;
    }

    const [year] = await tx
      .insert(academicYears)
      .values({
        name: ACADEMIC_YEAR.name,
        startDate: ACADEMIC_YEAR.startDate,
        endDate: ACADEMIC_YEAR.endDate,
        isActive: true,
      })
      .returning();

    const [semester] = await tx
      .insert(semesters)
      .values({
        academicYearId: year.id,
        name: SEMESTER.name,
        startDate: SEMESTER.startDate,
        endDate: SEMESTER.endDate,
        isActive: true,
      })
      .returning();

    await tx.insert(semesterDays).values(
      Array.from({ length: 7 }, (_, index) => ({
        semesterId: semester.id,
        dayOfWeek: index + 1,
        isActive: (ACTIVE_DAYS as readonly number[]).includes(index + 1),
      })),
    );

    const departmentRows = await tx
      .insert(departments)
      .values(DEPARTMENTS)
      .returning();
    const departmentByCode = new Map(
      departmentRows.map((row) => [row.code, row]),
    );

    const subjectRows = await tx.insert(subjects).values(SUBJECTS).returning();
    const subjectByCode = new Map(subjectRows.map((row) => [row.code, row]));

    const [admin] = await tx
      .insert(users)
      .values({
        name: "Admin Sekolah",
        email: ADMIN_EMAIL,
        passwordHash,
      })
      .returning();

    await tx.insert(assessmentCategories).values(ASSESSMENT_CATEGORY_SEEDS);

    await tx.insert(gradingSchemes).values(
      subjectRows.map((subject) => ({
        semesterId: semester.id,
        subjectId: subject.id,
        attendanceWeight: "10",
        formativeWeight: "40",
        summativeWeight: "50",
        attendancePolicy: "ALPA_ONLY" as const,
        rounding: 0,
        createdBy: admin.id,
      })),
    );

    const [waka] = await tx
      .insert(users)
      .values({
        name: "Waka Kurikulum",
        email: WAKA_EMAIL,
        passwordHash,
      })
      .returning();

    const teacherAccounts = [...TEACHERS, ...HOMEROOM_STAFF];
    const teacherRows = await tx
      .insert(users)
      .values(
        teacherAccounts.map((teacher) => ({
          name: teacher.name,
          email: teacher.email,
          passwordHash,
        })),
      )
      .returning();
    const userByEmail = new Map(teacherRows.map((row) => [row.email, row]));
    const teacherByKey = new Map(
      teacherAccounts.map((teacher) => [
        teacher.key,
        userByEmail.get(teacher.email)!,
      ]),
    );

    await tx.insert(userRoles).values([
      { userId: admin.id, role: "ADMIN" },
      { userId: waka.id, role: "WAKA_KURIKULUM" },
      { userId: waka.id, role: "GURU" },
      ...teacherRows.map((row) => ({ userId: row.id, role: "GURU" as const })),
    ]);

    await tx.insert(teacherProfiles).values([
      { userId: waka.id },
      ...teacherRows.map((row) => ({ userId: row.id })),
    ]);

    const teacherSubjectValues = TEACHERS.flatMap((teacher) =>
      teacher.subjects.map((subjectCode) => ({
        teacherId: teacherByKey.get(teacher.key)!.id,
        subjectId: subjectByCode.get(subjectCode)!.id,
      })),
    );
    await tx.insert(teacherSubjects).values(teacherSubjectValues);

    const classRows = await tx
      .insert(classes)
      .values(
        CLASSES.map((item) => ({
          academicYearId: year.id,
          departmentId: departmentByCode.get(item.departmentCode)!.id,
          gradeLevel: item.gradeLevel,
          section: item.section,
          homeroomTeacherId: item.homeroomTeacherKey
            ? teacherByKey.get(item.homeroomTeacherKey)!.id
            : null,
        })),
      )
      .returning();
    const classBySlot = new Map(
      classRows.map((row) => [
        `${row.departmentId}|${row.gradeLevel}|${row.section}`,
        row,
      ]),
    );
    const classByKey = new Map(
      CLASSES.map((item) => [
        item.key,
        classBySlot.get(
          `${departmentByCode.get(item.departmentCode)!.id}|${item.gradeLevel}|${item.section}`,
        )!,
      ]),
    );

    await tx.insert(timeSlots).values(
      (ACTIVE_DAYS as readonly number[]).flatMap((dayOfWeek) =>
        timeSlotsForDay(dayOfWeek).map((slot) => ({
          semesterId: semester.id,
          dayOfWeek,
          label: slot.label,
          kind: slot.kind,
          periodNumber: slot.kind === "LESSON" ? slot.periodNumber : null,
          startTime: slot.startTime,
          endTime: slot.endTime,
        })),
      ),
    );

    const classSubjectPeriods = new Map<
      string,
      { classId: string; subjectId: string; weeklyPeriods: number }
    >();
    const assignmentPeriods = new Map<
      string,
      {
        classId: string;
        subjectId: string;
        teacherId: string;
        weeklyPeriods: number;
      }
    >();
    for (const item of SCHEDULES) {
      const classId = classByKey.get(item.classKey)!.id;
      const subjectId = subjectByCode.get(item.subjectCode)!.id;
      const teacherId = teacherByKey.get(item.teacherKey)!.id;
      const periods = item.periodEnd - item.periodStart + 1;

      const classSubjectKey = `${classId}|${subjectId}`;
      const classSubject = classSubjectPeriods.get(classSubjectKey);
      if (classSubject) classSubject.weeklyPeriods += periods;
      else
        classSubjectPeriods.set(classSubjectKey, {
          classId,
          subjectId,
          weeklyPeriods: periods,
        });

      const assignmentKey = `${classId}|${subjectId}|${teacherId}`;
      const assignment = assignmentPeriods.get(assignmentKey);
      if (assignment) assignment.weeklyPeriods += periods;
      else
        assignmentPeriods.set(assignmentKey, {
          classId,
          subjectId,
          teacherId,
          weeklyPeriods: periods,
        });
    }

    const classSubjectRows = await tx
      .insert(classSubjects)
      .values([...classSubjectPeriods.values()])
      .returning();
    const classSubjectByKey = new Map(
      classSubjectRows.map((row) => [`${row.classId}|${row.subjectId}`, row]),
    );
    await tx.insert(teachingAssignments).values(
      [...assignmentPeriods.values()].map((row) => ({
        classSubjectId: classSubjectByKey.get(
          `${row.classId}|${row.subjectId}`,
        )!.id,
        teacherId: row.teacherId,
        weeklyPeriods: row.weeklyPeriods,
      })),
    );

    const studentRows = await tx
      .insert(students)
      .values(
        STUDENT_SEEDS.map((student, index) => ({
          nisn: `00610000${String(index + 1).padStart(2, "0")}`,
          name: student.name,
          gender: student.gender,
        })),
      )
      .returning();
    const studentByNisn = new Map(studentRows.map((row) => [row.nisn, row]));

    const enrollmentValues = CLASSES.flatMap((item, classIndex) =>
      STUDENT_SEEDS.slice(classIndex * 5, classIndex * 5 + 5).map(
        (student, studentIndex) => {
          const nisn = `00610000${String(classIndex * 5 + studentIndex + 1).padStart(2, "0")}`;
          return {
            studentId: studentByNisn.get(nisn)!.id,
            classId: classByKey.get(item.key)!.id,
            academicYearId: year.id,
          };
        },
      ),
    );
    await tx.insert(studentEnrollments).values(enrollmentValues);

    const scheduleValues = SCHEDULES.map((item) => ({
      semesterId: semester.id,
      teacherId: teacherByKey.get(item.teacherKey)!.id,
      subjectId: subjectByCode.get(item.subjectCode)!.id,
      classId: classByKey.get(item.classKey)!.id,
      dayOfWeek: item.dayOfWeek,
      periodStart: item.periodStart,
      periodEnd: item.periodEnd,
    }));
    await tx.insert(schedules).values(scheduleValues);

    const firstSchedule = SCHEDULES[0];
    const [sampleSchedule] = await tx
      .select()
      .from(schedules)
      .where(
        and(
          eq(schedules.semesterId, semester.id),
          eq(schedules.classId, classByKey.get(firstSchedule.classKey)!.id),
          eq(schedules.dayOfWeek, firstSchedule.dayOfWeek),
          eq(schedules.periodStart, firstSchedule.periodStart),
        ),
      )
      .limit(1);

    const [journal] = await tx
      .insert(journals)
      .values({
        scheduleId: sampleSchedule.id,
        date: SEMESTER.startDate,
        teacherId: sampleSchedule.teacherId,
        material: "Orientasi dan kontrak belajar",
        activity: "Pengenalan materi dan kesepakatan kelas",
        notes: "Contoh jurnal dari seed.",
        createdBy: sampleSchedule.teacherId,
      })
      .returning();

    await tx.insert(attendanceRecords).values({
      journalId: journal.id,
      studentId: studentByNisn.get("0061000001")!.id,
      status: "IZIN",
      note: "Contoh ketidakhadiran.",
    });

    console.log("Seed selesai.");
    console.log(`Admin: ${ADMIN_EMAIL} / ${DEFAULT_PASSWORD}`);
    console.log(`Waka: ${WAKA_EMAIL} / ${DEFAULT_PASSWORD}`);
    console.log(
      `Guru: ${TEACHERS.length} akun mengajar + ${HOMEROOM_STAFF.length} wali kelas @sekolah.sch.id / ${DEFAULT_PASSWORD}`,
    );
    console.log(
      `Jadwal: ${ACADEMIC_YEAR.name} ${SEMESTER.name}, ${CLASSES.length} kelas, ${SCHEDULES.length} blok.`,
    );
  });
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
