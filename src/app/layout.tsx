import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import DisclaimerFooter from "@/components/DisclaimerFooter";

export const metadata: Metadata = {
  title: "ClinicaAI - Your Clinical Learning Companion",
  description:
    "An AI-powered learning companion for nursing students. Learn. Understand. Practise. Excel.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1e3a8a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-800 antialiased">
        <div className="flex min-h-dvh flex-col md:flex-row">
          <Suspense
            fallback={<div className="h-12 bg-blue-900 md:h-screen md:w-64 md:shrink-0" />}
          >
            <Sidebar />
          </Suspense>
          <div className="flex min-w-0 flex-1 flex-col">
            <main className="flex-1 p-4 md:p-8">{children}</main>
            <DisclaimerFooter />
          </div>
        </div>
      </body>
    </html>
  );
}