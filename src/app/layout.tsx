import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Grammar School Sub Campus Shapuk | School Management System",
  description:
    "Official school management system for Smart Grammar School Sub Campus Shapuk (SGST) - students, admissions, fees, challans, results and timetables.",
  icons: { icon: "/branding/school-logo.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
