import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = process.cwd();
const errors: string[] = [];

function read(file: string) {
  return readFileSync(resolve(root, file), "utf8");
}

function walk(dir: string, out: string[] = []) {
  const absolute = resolve(root, dir);
  if (!existsSync(absolute)) return out;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function fail(message: string) {
  errors.push(message);
}

// 1. Dokumen inti wajib ada.
const requiredDocs = [
  "README.md",
  "AGENTS.md",
  "docs/prd.md",
  "docs/database-concept.md",
  "docs/ui-ux-concept.md",
  "docs/architecture.md",
  "docs/implementation-status.md",
  "docs/ARCHIVE.md",
];
for (const doc of requiredDocs) {
  if (!existsSync(resolve(root, doc))) fail(`Dokumen wajib hilang: ${doc}`);
}

// 2. Tautan markdown lokal tidak rusak.
const markdownFiles = [
  "README.md",
  "AGENTS.md",
  ...walk("docs").filter((file) => file.endsWith(".md")),
];
for (const file of markdownFiles) {
  const content = read(file);
  for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const link = match[1].split("#")[0];
    if (!link || /^(https?:|mailto:)/.test(link)) continue;
    const target = resolve(root, file, "..", link);
    if (!existsSync(target)) fail(`Tautan rusak di ${file}: ${link}`);
  }
}

const prd = read("docs/prd.md");
const dbDoc = read("docs/database-concept.md");
const archDoc = read("docs/architecture.md");

// 3. Semua permission di lib/permissions.ts terdokumentasi di PRD.
const permissionsFile = read("lib/permissions.ts");
const permissions = [
  ...permissionsFile.matchAll(/"([a-z_]+:[a-z_]+)"/g),
].map((match) => match[1]);
for (const permission of new Set(permissions)) {
  if (!prd.includes(permission)) {
    fail(`Permission belum terdokumentasi di docs/prd.md: ${permission}`);
  }
}

// 4. Semua nilai enum di db/schema/enums.ts terdokumentasi.
const enumFiles = walk("db/schema");
let enumCount = 0;
for (const file of enumFiles) {
  if (!file.endsWith(".ts")) continue;
  const content = read(file);
  for (const match of content.matchAll(
    /pgEnum\(\s*"([^"]+)"\s*,\s*\[([^\]]*)\]/g,
  )) {
    for (const value of match[2].matchAll(/"([^"]+)"/g)) {
      enumCount += 1;
      if (!dbDoc.includes(`\`${value[1]}\``)) {
        fail(
          `Nilai enum belum terdokumentasi di docs/database-concept.md: ${match[1]}.${value[1]}`,
        );
      }
    }
  }
}

// 5. Semua tabel di db/schema/*.ts terdokumentasi.
const tableNames = new Set<string>();
for (const file of enumFiles) {
  if (!file.endsWith(".ts")) continue;
  for (const match of read(file).matchAll(/pgTable\(\s*"([^"]+)"/g)) {
    tableNames.add(match[1]);
  }
}
for (const table of tableNames) {
  if (!dbDoc.includes(table)) {
    fail(`Tabel belum terdokumentasi di docs/database-concept.md: ${table}`);
  }
}

// 6. Semua route page/route handler terdokumentasi di docs/architecture.md.
const routeFiles = [...walk("app")].filter(
  (file) => file.endsWith("page.tsx") || file.endsWith("route.ts"),
);
for (const file of routeFiles) {
  const route =
    "/" +
    file
      .replace(/^app\//, "")
      .replace(/\/(page\.tsx|route\.ts)$/, "")
      .replace(/^\(app\)\//, "")
      .replace(/^\(auth\)\//, "");
  const normalized = route === "/" ? "/" : route;
  const covered =
    archDoc.includes(normalized) ||
    archDoc.includes(normalized.slice(1)) ||
    (normalized.startsWith("/admin/") && archDoc.includes("/admin/*")) ||
    (normalized === "/" && archDoc.includes("redirect /dashboard"));
  if (!covered) {
    fail(`Route belum terdokumentasi di docs/architecture.md: ${normalized}`);
  }
}

// 7. Semua audit action yang dipakai kode terdokumentasi di architecture.
const actionFiles = [...walk("data-access"), ...walk("app")].filter(
  (file) => file.endsWith(".ts") || file.endsWith(".tsx"),
);
const auditActions = new Set<string>();
for (const file of actionFiles) {
  const content = read(file);
  for (const match of content.matchAll(
    /["'`]([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+|change_password)["'`]/g,
  )) {
    const action = match[1];
    if (action.startsWith("excluded.")) continue;
    if (
      action.startsWith("academic_year.") ||
      action.startsWith("assessment.") ||
      action.startsWith("assessment_category.") ||
      action.startsWith("audit.") ||
      action.startsWith("calendar_event.") ||
      action.startsWith("class.") ||
      action.startsWith("class_subject.") ||
      action.startsWith("department.") ||
      action.startsWith("enrollment.") ||
      action.startsWith("grade_entries.") ||
      action.startsWith("grading_scheme.") ||
      action.startsWith("journal.") ||
      action.startsWith("nilai.") ||
      action.startsWith("promotion.") ||
      action.startsWith("schedule.") ||
      action.startsWith("semester.") ||
      action.startsWith("semester_days.") ||
      action.startsWith("session_pattern.") ||
      action.startsWith("student.") ||
      action.startsWith("subject.") ||
      action.startsWith("teacher.") ||
      action.startsWith("time_slot.") ||
      action === "change_password"
    ) {
      auditActions.add(action);
    }
  }
}
for (const action of auditActions) {
  if (!archDoc.includes(action)) {
    fail(`Audit action belum terdokumentasi di docs/architecture.md: ${action}`);
  }
}

if (errors.length > 0) {
  console.error("Dokumentasi tidak sinkron dengan kode:\n");
  for (const error of errors) console.error(`- ${error}`);
  console.error(
    `\nPerbaiki dokumen terkait lalu jalankan ulang: npm run docs:check`,
  );
  process.exit(1);
}

console.log(
  `docs:check OK — ${new Set(permissions).size} permission, ${enumCount} nilai enum, ${tableNames.size} tabel, ${routeFiles.length} route, ${auditActions.size} audit action, ${markdownFiles.length} file markdown.`,
);
