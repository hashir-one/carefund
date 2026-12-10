"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  HeartPulse,
  Menu,
  X,
  LayoutDashboard,
  ShieldCheck,
  LogOut,
  PlusCircle,
} from "lucide-react";
import type { SessionPayload } from "@/lib/auth";

interface NavbarProps {
  session: SessionPayload | null;
}

export function Navbar({ session }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
      setMobileOpen(false);
    }
  }

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium transition-colors ${
      active ? "text-emerald-700" : "text-slate-600 hover:text-slate-900"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <HeartPulse className="h-5 w-5" />
          </span>
          <div className="min-w-0 leading-tight">
            <span className="block truncate text-lg font-bold tracking-tight text-slate-900">
              CareFund
            </span>
            <span className="block truncate text-[11px] font-medium text-emerald-700">
              Verified Medical Aid
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 md:flex">
          <Link href="/" className={navLinkClass(pathname === "/")}>
            Explore Fundraisers
          </Link>
          <Link
            href="/dashboard/new"
            className={navLinkClass(pathname === "/dashboard/new")}
          >
            Start a Fundraiser
          </Link>

          {session ? (
            <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <LayoutDashboard className="h-4 w-4 text-emerald-600" />
                Dashboard
              </Link>

              {session.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Admin
                </Link>
              )}

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <Link
                href="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                <PlusCircle className="h-4 w-4" />
                Start a Fundraiser
              </Link>
            </div>
          )}
        </nav>

        {/* Mobile Quick Action + Menu Toggle */}
        <div className="flex items-center gap-2 md:hidden">
          <Link
            href={session ? "/dashboard/new" : "/register"}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Start
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 space-y-1.5 md:hidden">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Explore Fundraisers
          </Link>
          <Link
            href="/dashboard/new"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Start a Fundraiser
          </Link>
          {session ? (
            <>
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Organizer Dashboard ({session.name})
              </Link>
              {session.role === "ADMIN" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center rounded-xl bg-slate-900 px-3.5 text-sm font-medium text-white"
                >
                  Admin Moderation Panel
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex min-h-[44px] w-full items-center rounded-xl px-3.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                Logout
              </button>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
