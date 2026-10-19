import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/layout/site-header";

export function DashboardShell({ children }: { readonly children: ReactNode }) {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <SiteHeader />
      <nav className="flex gap-4 border-border border-b px-6 py-3 text-sm lg:px-[72px]">
        <Link activeProps={{ className: "font-medium" }} to="/">
          Overview
        </Link>
        <Link activeProps={{ className: "font-medium" }} to="/inbox">
          Inbox
        </Link>
        <Link activeProps={{ className: "font-medium" }} to="/settings">
          Settings
        </Link>
      </nav>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10 lg:px-[72px]">
        {children}
      </main>
    </div>
  );
}
