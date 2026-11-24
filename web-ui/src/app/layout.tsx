import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "HDHomeRun Dashboard",
  description: "SSR frontend for your FastAPI service",
};

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "dev";
const APP_REVISION = process.env.NEXT_PUBLIC_APP_REVISION || "";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} flex min-h-screen flex-col antialiased`}
      >
        {children}
        <footer className="mt-auto px-4 py-4 text-center text-xs text-gray-500">
          HDHomeRun Dashboard {APP_VERSION}
          {APP_REVISION && APP_REVISION !== "local" ? ` (${APP_REVISION})` : ""}
        </footer>
      </body>
    </html>
  );
}
