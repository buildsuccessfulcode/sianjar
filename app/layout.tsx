import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";

import { FlashToast } from "@/components/ui/flash-toast";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  applicationName: "SiJAR",
  title: {
    default: "SiJAR",
    template: "%s · SiJAR",
  },
  description:
    "Sistem Informasi Akademik Sekolah untuk mengelola jurnal mengajar, jadwal, absensi, dan penilaian siswa dalam satu tempat.",
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#4f46e5",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <ToastProvider>
          <Suspense fallback={null}>
            <FlashToast />
          </Suspense>
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
