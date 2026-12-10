import type { Metadata, Viewport } from "next";
import { getSession } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { BrowserGuard } from "@/components/BrowserGuard";
import "./globals.css";

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "CareFund — Verified Medical & Hospital Fundraising",
    template: "%s | CareFund",
  },
  description:
    "Support verified hospital treatments, surgeries, and critical medical care across India with transparent bills and instant UPI donations.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getSession();

  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased overflow-x-clip">
        <BrowserGuard />
        <Navbar session={session} />
        <main className="flex-1 min-w-0 overflow-x-clip">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
