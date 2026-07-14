import type { Metadata } from "next";
import { Kanit } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import ToastProvider from "@/components/Toast";

const kanit = Kanit({
  variable: "--font-kanit",
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "ระบบข้อมูลบุคลากร กลุ่มงานพยาบาล - โรงพยาบาลท่าสองยาง",
  description: "ระบบฐานข้อมูลบุคลากร สิทธิ์การเข้าถึง และการจัดการใบอนุญาต/อบรม กลุ่มงานพยาบาล โรงพยาบาลท่าสองยาง",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${kanit.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-sans bg-surface-bg text-slate-800">
        <AuthProvider>
          {children}
          <ToastProvider />
        </AuthProvider>
      </body>
    </html>
  );
}
