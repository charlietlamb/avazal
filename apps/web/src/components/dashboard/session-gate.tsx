import type { ReactNode } from "react";
import { SignInCard } from "@/components/shared/sign-in-card";
import { AccountSwitcher } from "@/components/shell/account/account-switcher";
import {
  type AccountActions,
  AccountContext,
} from "@/ledger/components/shell/account-context";
import { useProductActivity } from "@/lib/analytics/product-activity";
import { authClient } from "@/lib/auth/auth-client";
import { signOut } from "@/lib/auth/auth-session-actions";
import { useSessionCookie } from "@/lib/auth/session-cookie";
import type { SessionResult } from "@/lib/auth/session-state";
import { lazyComponent } from "@/lib/lazy-component";

const Waitlist = lazyComponent(() =>
  import("@/components/auth/waitlist").then(({ Waitlist }) => Waitlist)
);

const ACCOUNT_ACTIONS: AccountActions = {
  signOut: () => signOut(),
  Switcher: AccountSwitcher,
};

export const SIGN_IN = (
  <SignInCard
    body="You’ll land back here after signing in."
    title="Sign in to Avazal"
  />
);

export type Session = SessionResult["session"];

interface LiveSession {
  readonly data: unknown;
  readonly error?: unknown;
  readonly isPending: boolean;
}

export const dashboardView = (
  session: Session,
  live: LiveSession,
  sessionCookie: boolean
) => {
  if (session === "signedOut") {
    return "signedOut";
  }
  const unsettled = live.isPending || Boolean(live.error);
  const believed = session !== "unreachable" || sessionCookie;
  const confirmed = Boolean(live.data) || (unsettled && believed);
  if (!confirmed) {
    return "signedOut";
  }
  return session === "waitlisted" ? "waitlisted" : "dashboard";
};

export function SessionGate({
  children,
  session,
  signedOut = SIGN_IN,
}: {
  readonly children: ReactNode;
  readonly session: Session;
  readonly signedOut?: ReactNode;
}) {
  const live = authClient.useSession();
  const view = dashboardView(session, live, useSessionCookie());
  useProductActivity("ledger", session === "signedIn", live);
  if (view === "signedOut") {
    return signedOut;
  }
  if (view === "waitlisted") {
    return <Waitlist />;
  }
  return <AccountContext value={ACCOUNT_ACTIONS}>{children}</AccountContext>;
}
