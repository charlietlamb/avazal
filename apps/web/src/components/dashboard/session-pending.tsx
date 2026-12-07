import type { ReactNode } from "react";
import { SIGN_IN } from "@/components/dashboard/session-gate";
import { DashboardPending } from "@/ledger/components/shell/dashboard-pending";
import { useSessionCookie } from "@/lib/auth/session-cookie";

export function SessionPending({ nav }: { readonly nav: ReactNode }) {
  return useSessionCookie() ? <DashboardPending nav={nav} /> : SIGN_IN;
}
