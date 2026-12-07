import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "StudyPilot — study with a plan",
    template: "%s | StudyPilot",
  },
  description:
    "Turn your syllabus into an adaptive study plan and stay on track for exam day.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
