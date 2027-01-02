"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CalendarOff,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  History,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  NotebookPen,
  School,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Tags,
  UserCog,
  Users,
  X,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  HelpPopover,
  type HelpContent,
} from "@/components/ui/help-popover";
import { SubmitButton } from "@/components/ui/submit-button";
import { Logo } from "@/components/domain/logo";
import type { Role } from "@/db/schema/enums";
import { hasPermission } from "@/lib/permissions";
import { cn, initials } from "@/lib/utils";
import { logout } from "@/app/(app)/actions";

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  show: (roles: Role[]) => boolean;
};

type NavSection = {
  title: string;
  collapsible?: boolean;
  items: NavItem[];
};

const roleLabels: Record<Role, string> = {
  ADMIN: "Admin",
  GURU: "Guru",
  WAKA_KURIKULUM: "Waka Kurikulum",
};

const teacherNavItems: NavItem[] = [
  {
    href: "/dashboard",
    label: "Hari Ini",
    icon: <LayoutDashboard className="h-5 w-5" />,
    show: () => true,
  },
  {
    href: "/jadwal",
    label: "Jadwal",
    icon: <CalendarDays className="h-5 w-5" />,
    show: (roles) => hasPermission(roles, "read:jadwal_own"),
  },
  {
    href: "/jurnal",
    label: "Jurnal",
    icon: <NotebookPen className="h-5 w-5" />,
    show: () => true,
  },
  {
    href: "/nilai",
    label: "Nilai",
    icon: <ClipboardCheck className="h-5 w-5" />,
    show: (roles) => hasPermission(roles, "read:nilai_own"),
  },
  {
    href: "/rekap/absensi",
    label: "Rekap Absensi",
    icon: <ClipboardList className="h-5 w-5" />,
    show: () => true,
  },
];

const teacherSections: NavSection[] = [
  { title: "Menu", items: teacherNavItems },
];

const commonMobileTabs: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: <LayoutDashboard className="h-5 w-5" />,
    show: () => true,
  },
  {
    href: "/jadwal",
    label: "Jadwal",
    icon: <CalendarDays className="h-5 w-5" />,
    show: (roles) => hasPermission(roles, "read:jadwal_own"),
  },
  {
    href: "/jurnal",
    label: "Jurnal",
    icon: <NotebookPen className="h-5 w-5" />,
    show: () => true,
  },
  {
    href: "/nilai",
    label: "Nilai",
    icon: <ClipboardCheck className="h-5 w-5" />,
    show: (roles) => hasPermission(roles, "read:nilai_own"),
  },
];

const sections: NavSection[] = [
  {
    title: "Operasional",
    items: [
      {
        href: "/dashboard",
        label: "Dashboard",
        icon: <LayoutDashboard className="h-5 w-5" />,
        show: () => true,
      },
      {
        href: "/jurnal",
        label: "Monitoring Jurnal",
        icon: <NotebookPen className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "read:jurnal_all"),
      },
      {
        href: "/rekap/absensi",
        label: "Rekap Absensi",
        icon: <ClipboardList className="h-5 w-5" />,
        show: () => true,
      },
    ],
  },
  {
    title: "Akademik",
    collapsible: true,
    items: [
      {
        href: "/kalender-akademik",
        label: "Kalender Akademik",
        icon: <CalendarOff className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:kalender_akademik"),
      },
      {
        href: "/jadwal/jam",
        label: "Susunan Jam",
        icon: <SlidersHorizontal className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:jadwal"),
      },
      {
        href: "/kurikulum",
        label: "Kurikulum",
        icon: <BookOpenCheck className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:kurikulum"),
      },
      {
        href: "/jadwal",
        label: "Jadwal & Editor",
        icon: <CalendarDays className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:jadwal"),
      },
      {
        href: "/jadwal/generate",
        label: "Generate Jadwal",
        icon: <Sparkles className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:jadwal"),
      },
    ],
  },
  {
    title: "Penilaian",
    collapsible: true,
    items: [
      {
        href: "/nilai/kategori",
        label: "Kategori Nilai",
        icon: <Tags className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:assessment_categories"),
      },
      {
        href: "/nilai/skema",
        label: "Skema Nilai",
        icon: <SlidersHorizontal className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:grading_scheme"),
      },
      {
        href: "/nilai",
        label: "Daftar & Finalisasi Nilai",
        icon: <ClipboardCheck className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "read:nilai_own"),
      },
    ],
  },
  {
    title: "Master & Sistem",
    collapsible: true,
    items: [
      {
        href: "/admin/tahun-ajaran",
        label: "Tahun Ajaran",
        icon: <GraduationCap className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:master_data"),
      },
      {
        href: "/admin/jurusan",
        label: "Jurusan",
        icon: <School className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:master_data"),
      },
      {
        href: "/admin/kelas",
        label: "Kelas",
        icon: <BookOpen className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:master_data"),
      },
      {
        href: "/admin/mapel",
        label: "Mapel",
        icon: <BookOpenCheck className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:master_data"),
      },
      {
        href: "/admin/guru",
        label: "Guru",
        icon: <UserCog className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:master_data"),
      },
      {
        href: "/admin/siswa",
        label: "Siswa",
        icon: <Users className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:master_data"),
      },
      {
        href: "/admin/enrollment",
        label: "Enrollment",
        icon: <ClipboardList className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:master_data"),
      },
      {
        href: "/guru-mapel",
        label: "Mapping Guru–Mapel",
        icon: <Link2 className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:mapping_guru_mapel"),
      },
      {
        href: "/promosi",
        label: "Naik Kelas",
        icon: <Shuffle className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "manage:promotion_rules"),
      },
      {
        href: "/audit",
        label: "Audit Log",
        icon: <History className="h-5 w-5" />,
        show: (roles) => hasPermission(roles, "read:audit_log"),
      },
    ],
  },
];

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/jadwal/jam": "Susunan Jam",
  "/jadwal/generate": "Generate Jadwal",
  "/kurikulum": "Kurikulum Kelas",
  "/kalender-akademik": "Kalender Akademik",
  "/nilai": "Penilaian",
  "/nilai/skema": "Skema Nilai",
  "/nilai/kategori": "Kategori Nilai",
  "/akun/password": "Ubah Password",
};

const navHints: Record<string, string> = {
  "/dashboard": "Ringkasan aktivitas akademik dan pintasan cepat.",
  "/jadwal": "Kalender jadwal, atur jam, dan salin jadwal antar semester.",
  "/jurnal": "Catat jurnal mengajar dan pantau keterisian.",
  "/nilai": "Input dan kelola nilai siswa per kelas dan mapel.",
  "/rekap/absensi": "Rekap kehadiran siswa dari jurnal dan absensi.",
  "/kurikulum": "Atur mapel dan JP per kelas untuk tahun ajaran.",
  "/jadwal/generate": "Susun pratinjau jadwal otomatis lalu commit.",
  "/kalender-akademik": "Atur libur dan kegiatan yang memengaruhi jurnal.",
  "/nilai/skema": "Bobot absensi, formatif, dan sumatif.",
  "/nilai/kategori": "Kategori asesmen untuk pengelompokan nilai.",
  "/guru-mapel": "Petakan guru ke mapel yang boleh diajar.",
  "/promosi": "Atur aturan dan jalankan naik kelas.",
  "/audit": "Riwayat perubahan data penting.",
  "/admin/tahun-ajaran": "Kelola tahun ajaran dan semester aktif.",
  "/admin/jurusan": "Kelola jurusan atau program keahlian.",
  "/admin/kelas": "Kelola kelas per tahun ajaran.",
  "/admin/mapel": "Kelola daftar mata pelajaran.",
  "/admin/guru": "Kelola data guru dan akunnya.",
  "/admin/siswa": "Kelola data siswa.",
  "/admin/enrollment": "Daftarkan siswa ke kelas per tahun ajaran.",
  "/jadwal/jam": "Atur hari aktif dan susunan jam per semester.",
};

const pageHelp: Record<string, HelpContent> = {
  "/dashboard": {
    title: "Dashboard",
    summary: "Ringkasan aktivitas akademik dan pintasan cepat.",
    points: [
      "Menampilkan ringkasan jadwal, jurnal, dan data penting sesuai peran Anda.",
      "Gunakan menu di kiri untuk berpindah ke modul lain.",
    ],
  },
  "/jadwal": {
    title: "Jadwal Mengajar",
    summary: "Kalender jadwal, pengaturan jam, dan salin antar semester.",
    points: [
      "Pilih semester untuk melihat kalender dan jadwal kelas atau guru.",
      "Tombol Salin Jadwal menyalin susunan jam dan/atau jadwal dari semester sebelumnya.",
      "Kelas tujuan dipetakan mengikuti kenaikan tingkat; jalankan Naik Kelas lebih dulu bila perlu.",
    ],
  },
  "/jadwal/jam": {
    title: "Jam Pelajaran & Istirahat",
    summary: "Hari aktif dan susunan jam berlaku per semester.",
    points: [
      "Setiap semester punya hari aktif dan jam sendiri; kurikulum (mapel/JP) tetap per tahun ajaran.",
      "Gunakan Salin Jam dari Semester Lain saat semester ini belum punya jam.",
      "Salin dari Hari Lain menyalin susunan jam dalam semester yang sama.",
      "Jam bertipe Istirahat/Ibadah tidak memakai nomor jam pelajaran.",
    ],
  },
  "/jadwal/generate": {
    title: "Generate Jadwal",
    summary: "Pratinjau jadwal otomatis dari kurikulum dan jam semester.",
    points: [
      "Generator memakai JP mapel, pembagian guru, hari aktif, dan jam semester terpilih.",
      "Draft tidak mengubah jadwal sampai Anda menekan Commit ke Jadwal.",
      "Bila kapasitas 0 JP, atur atau salin jam pelajaran semester tersebut lebih dulu.",
      "Baris yang bentrok saat commit akan dilewati dan dilaporkan.",
    ],
  },
  "/kurikulum": {
    title: "Kurikulum Kelas",
    summary: "Mapel dan JP per kelas, dipakai dua semester dalam tahun ajaran.",
    points: [
      "Kurikulum disimpan per tahun ajaran dan berlaku untuk GANJIL dan GENAP.",
      "Atur JP mapel lalu bagi JP ke guru; total JP guru harus sama dengan JP mapel.",
      "Gunakan impor untuk mengisi banyak baris sekaligus.",
    ],
  },
  "/jurnal": {
    title: "Jurnal",
    summary: "Jurnal mengajar dan monitoring keterisian.",
    points: [
      "Jurnal dicatat per pertemuan berdasarkan jadwal yang berlaku.",
      "Tanggal yang terdampak event kalender dapat dikecualikan dari monitoring.",
    ],
  },
  "/nilai": {
    title: "Penilaian",
    summary: "Input dan kelola nilai siswa.",
    points: [
      "Nilai dihitung dari asesmen dan absensi sesuai skema nilai semester.",
      "Nilai final menyimpan snapshot bobot agar rapor tidak berubah.",
    ],
  },
  "/nilai/rekap": {
    title: "Rekap Nilai Kelas",
    summary: "Matriks nilai akhir seluruh mapel per kelas untuk input rapor.",
    points: [
      "Menampilkan nilai akhir semua mapel satu kelas (baris siswa, kolom mapel).",
      "Nilai diambil dari snapshot finalisasi; sel kuning berarti mapel belum final.",
      "Admin/Waka bisa memilih semua kelas; wali kelas hanya kelasnya.",
      "Unduh Excel berisi sheet Rekap Nilai, Status Finalisasi, dan Detail Komponen.",
    ],
  },
  "/rekap/absensi": {
    title: "Rekap Absensi",
    summary: "Rekap kehadiran siswa.",
    points: [
      "Rekap berasal dari absensi jurnal dan status kehadiran siswa.",
      "Filter kelas dan semester untuk melihat periode tertentu.",
    ],
  },
  "/kalender-akademik": {
    title: "Kalender Akademik",
    summary: "Libur dan kegiatan per semester.",
    points: [
      "Event yang menandai libur tidak dihitung pada monitoring jurnal.",
      "Rentang event harus di dalam semester dan tidak tumpang tindih.",
    ],
  },
  "/nilai/skema": {
    title: "Skema Nilai",
    summary: "Bobot penilaian per semester dan mapel.",
    points: [
      "Total bobot absensi, formatif, dan sumatif harus 100%.",
      "Bila belum diatur, aplikasi memakai bobot default.",
    ],
  },
  "/nilai/kategori": {
    title: "Kategori Nilai",
    summary: "Kategori asesmen.",
    points: [
      "Kategori mengelompokkan asesmen untuk perhitungan nilai.",
      "Nama kategori harus unik untuk setiap mode.",
    ],
  },
  "/guru-mapel": {
    title: "Mapping Guru–Mapel",
    summary: "Menentukan mapel yang boleh diajar tiap guru.",
    points: [
      "Generator dan penambahan jadwal menolak guru yang belum dipetakan ke mapel.",
      "Lengkapi mapping sebelum menyusun jadwal.",
    ],
  },
  "/promosi": {
    title: "Naik Kelas",
    summary: "Aturan dan proses kenaikan kelas antar tahun ajaran.",
    points: [
      "Tentukan aturan promosi dari kelas asal ke kelas tujuan.",
      "Commit batch promosi memindahkan enrollment siswa ke tahun ajaran tujuan.",
    ],
  },
  "/audit": {
    title: "Audit Log",
    summary: "Riwayat perubahan data penting.",
    points: [
      "Setiap aksi mutasi penting dicatat beserta aktor dan ringkasan payload.",
      "Gunakan untuk menelusuri perubahan data.",
    ],
  },
  "/admin/tahun-ajaran": {
    title: "Tahun Ajaran",
    summary: "Tahun ajaran dan semester.",
    points: [
      "Hanya satu tahun ajaran dan satu semester yang aktif.",
      "Semester aktif harus berada pada tahun ajaran aktif.",
      "Kelas dan kurikulum disusun per tahun ajaran.",
    ],
  },
  "/admin/jurusan": {
    title: "Jurusan",
    summary: "Program keahlian atau jurusan.",
    points: [
      "Jurusan dipakai saat membuat kelas dan label kelas.",
      "Nonaktifkan agar histori tetap aman.",
    ],
  },
  "/admin/kelas": {
    title: "Kelas",
    summary: "Kelas per tahun ajaran.",
    points: [
      "Kelas terikat pada satu tahun ajaran dan jurusan.",
      "Kelas menjadi acuan kurikulum, jadwal, dan enrollment.",
    ],
  },
  "/admin/mapel": {
    title: "Mapel",
    summary: "Daftar mata pelajaran.",
    points: [
      "Mapel dipakai di kurikulum, jadwal, dan penilaian.",
      "Nonaktifkan mapel yang tidak dipakai tanpa menghapus histori.",
    ],
  },
  "/admin/guru": {
    title: "Guru",
    summary: "Data guru dan akun.",
    points: [
      "Akun guru dipakai untuk login dan pembagian JP.",
      "Atur peran guru melalui pengelolaan akun.",
    ],
  },
  "/admin/siswa": {
    title: "Siswa",
    summary: "Data siswa.",
    points: [
      "Siswa dihubungkan ke kelas melalui Enrollment per tahun ajaran.",
      "Nonaktifkan siswa agar data historis tetap tersimpan.",
    ],
  },
  "/admin/enrollment": {
    title: "Enrollment",
    summary: "Pendaftaran siswa ke kelas.",
    points: [
      "Satu siswa hanya memiliki satu enrollment aktif per tahun ajaran.",
      "Enrollment menjadi dasar absensi dan nilai.",
    ],
  },
};

function resolvePageHelp(
  pathname: string,
  activeItem?: NavItem,
): HelpContent | null {
  if (pageHelp[pathname]) return pageHelp[pathname];
  const prefix = Object.keys(pageHelp)
    .filter((key) => pathname.startsWith(`${key}/`))
    .sort((a, b) => b.length - a.length)[0];
  if (prefix) return pageHelp[prefix];
  if (activeItem) {
    const hint = navHints[activeItem.href];
    return {
      title: activeItem.label,
      summary: hint,
      points: hint ? [hint] : [],
    };
  }
  return null;
}

function isActive(pathname: string, href: string) {
  if (pathname === href) return true;
  if (href === "/jadwal") {
    return (
      pathname.startsWith("/jadwal/") &&
      !pathname.startsWith("/jadwal/jam") &&
      !pathname.startsWith("/jadwal/generate")
    );
  }
  if (href === "/nilai") {
    return (
      pathname.startsWith("/nilai/") &&
      !pathname.startsWith("/nilai/skema") &&
      !pathname.startsWith("/nilai/kategori")
    );
  }
  return pathname.startsWith(`${href}/`);
}

function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return <Logo collapsed={collapsed} subtitle="Akademik Sekolah" />;
}

export function AppShell({
  user,
  children,
}: {
  user: { name?: string | null; email?: string | null; roles: Role[] };
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const isTeacherOnly =
    user.roles.length > 0 && user.roles.every((role) => role === "GURU");
  const activeSections = isTeacherOnly ? teacherSections : sections;

  const visibleSections = activeSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => item.show(user.roles)),
    }))
    .filter((section) => section.items.length > 0);
  const mobileTabs = (
    isTeacherOnly ? teacherNavItems.slice(0, 4) : commonMobileTabs
  ).filter((item) => item.show(user.roles));

  const activeItem = visibleSections
    .flatMap((section) => section.items)
    .find((item) => isActive(pathname, item.href));

  const displayName = user.name ?? user.email ?? "Pengguna";
  const label = user.roles.map((role) => roleLabels[role]).join(" · ");
  const pageTitle = pageTitles[pathname] ?? activeItem?.label ?? "Dashboard";
  const help = resolvePageHelp(pathname, activeItem);

  useEffect(() => {
    if (!open) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (!userMenuOpen) return;

    function handlePointer(event: MouseEvent) {
      if (!userMenuRef.current?.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setUserMenuOpen(false);
    }

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [userMenuOpen]);

  const isSectionOpen = (section: NavSection) =>
    section.collapsible ? openSections[section.title] !== false : true;

  const toggleSection = (title: string) => {
    setOpenSections((current) => ({
      ...current,
      [title]: !(current[title] !== false),
    }));
  };

  const renderNav = (compact: boolean) => (
    <nav className="flex-1 overflow-y-auto px-4 py-5">
      {visibleSections.map((section) => {
        const sectionOpen = compact ? true : isSectionOpen(section);

        return (
          <div key={section.title} className="mb-6 last:mb-0">
            {compact ? null : section.collapsible ? (
              <button
                type="button"
                onClick={() => toggleSection(section.title)}
                aria-expanded={sectionOpen}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400 transition-colors hover:text-slate-600"
              >
                {section.title}
                <ChevronDown
                  className={cn(
                    "h-4 w-4 transition-transform duration-200",
                    sectionOpen ? "rotate-0" : "-rotate-90",
                  )}
                />
              </button>
            ) : (
              <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {section.title}
              </p>
            )}

            {sectionOpen ? (
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        aria-label={compact ? item.label : undefined}
                        title={navHints[item.href] ?? item.label}
                        className={cn(
                          "group flex items-center rounded-lg text-sm font-medium transition-colors",
                          compact
                            ? "h-11 justify-center px-0"
                            : "min-h-11 gap-3 px-3",
                          active
                            ? "bg-indigo-50 text-indigo-700"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                        )}
                      >
                        <span
                          className={cn(
                            "shrink-0 transition-colors",
                            active
                              ? "text-indigo-600"
                              : "text-slate-400 group-hover:text-slate-600",
                          )}
                        >
                          {item.icon}
                        </span>
                        {compact ? null : (
                          <span className="truncate">{item.label}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        Lewati ke konten
      </a>

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-300 lg:flex",
          isTeacherOnly
            ? "lg:w-60"
            : collapsed
              ? "lg:w-20"
              : "lg:w-60",
        )}
      >
        <div
          className={cn(
            "flex h-[72px] shrink-0 items-center border-b border-slate-200",
            !isTeacherOnly && collapsed ? "justify-center px-0" : "px-5",
          )}
        >
          <Brand collapsed={!isTeacherOnly && collapsed} />
        </div>
        {renderNav(!isTeacherOnly && collapsed)}
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu"
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="relative flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl"
          >
            <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-slate-200 px-5">
              <Brand />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Tutup menu"
                onClick={() => setOpen(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            {renderNav(false)}
            <div className="border-t border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
                  {initials(displayName)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-slate-500">{label}</p>
                </div>
              </div>
              <Link
                href="/akun/password"
                onClick={() => setOpen(false)}
                className={cn(
                  buttonVariants({ variant: "secondary" }),
                  "mt-3 w-full justify-center",
                )}
              >
                <KeyRound className="h-4 w-4" />
                Ubah Password
              </Link>
              <form action={logout} className="mt-2">
                <SubmitButton
                  variant="secondary"
                  pendingText="Keluar..."
                  className="w-full justify-center text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                >
                  <LogOut className="h-4 w-4" />
                  Keluar
                </SubmitButton>
              </form>
            </div>
          </aside>
        </div>
      ) : null}

      <div
        className={cn(
          "transition-[padding] duration-300",
          isTeacherOnly
            ? "lg:pl-60"
            : collapsed
              ? "lg:pl-20"
              : "lg:pl-60",
        )}
      >
        <header className="sticky top-0 z-20 flex h-[72px] items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          {!isTeacherOnly ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700 lg:inline-flex"
              aria-label={collapsed ? "Perluas menu" : "Ringkas menu"}
              onClick={() => setCollapsed((value) => !value)}
            >
              <Menu className="h-5 w-5" />
            </Button>
          ) : null}

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              SiJAR
            </p>
            <div className="flex min-w-0 items-center gap-1.5">
              <p className="truncate text-sm font-semibold text-slate-800">
                {pageTitle}
              </p>
              {help ? <HelpPopover {...help} /> : null}
            </div>
          </div>

          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setUserMenuOpen((value) => !value)}
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-3 rounded-lg p-1.5 transition-colors hover:bg-slate-50"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
                {initials(displayName)}
              </div>
              <div className="hidden text-left sm:block">
                <p className="max-w-[150px] truncate text-sm font-semibold text-slate-800">
                  {displayName}
                </p>
                <p className="text-xs text-slate-500">{label}</p>
              </div>
              <ChevronDown
                className={cn(
                  "hidden h-4 w-4 text-slate-400 transition-transform sm:block",
                  userMenuOpen ? "rotate-180" : "rotate-0",
                )}
              />
            </button>

            {userMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
              >
                <div className="border-b border-slate-100 px-3 py-2.5 sm:hidden">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-slate-500">{label}</p>
                </div>
                <Link
                  href="/akun/password"
                  role="menuitem"
                  onClick={() => setUserMenuOpen(false)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                >
                  <KeyRound className="h-4 w-4" />
                  Ubah Password
                </Link>
                <form action={logout}>
                  <SubmitButton
                    variant="ghost"
                    size="sm"
                    role="menuitem"
                    pendingText="Keluar..."
                    className="w-full justify-start rounded-lg text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </SubmitButton>
                </form>
              </div>
            ) : null}
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1600px] px-3 pb-28 pt-6 sm:px-4 lg:px-6 lg:pb-8 lg:pt-8"
        >
          {children}
        </main>
      </div>

      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {mobileTabs.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-medium transition-colors",
                    active
                      ? "text-indigo-600"
                      : "text-slate-500 hover:text-slate-800",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-full",
                      active
                        ? "bg-indigo-50 text-indigo-600"
                        : "text-slate-400",
                    )}
                  >
                    {item.icon}
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-haspopup="dialog"
              className={cn(
                "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-medium transition-colors",
                open
                  ? "text-indigo-600"
                  : "text-slate-500 hover:text-slate-800",
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full",
                  open ? "bg-indigo-50 text-indigo-600" : "text-slate-400",
                )}
              >
                <Menu className="h-5 w-5" />
              </span>
              Menu
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
