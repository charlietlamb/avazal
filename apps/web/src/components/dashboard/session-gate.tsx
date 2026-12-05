import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Waitlist } from "@/components/auth/waitlist";
import { SignInCard } from "@/components/shared/sign-in-card";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { SignOutContext } from "@/ledger/components/shell/sign-out-context";
import { authClient } from "@/lib/auth/auth-client";
import { signOut } from "@/lib/auth/auth-session-actions";
import type { SessionResult } from "@/lib/auth/session-state";

const SIGN_IN = (
  <SignInCard
    body="You’ll land back here after signing in."
    title="Sign in to Avazal"
  />
);

export type Session = SessionResult["session"];

interface LiveSession {
  readonly data: unknown;
  readonly isPending: boolean;
}

export const dashboardView = (session: Session, live: LiveSession) => {
  if (session === "signedOut") {
    return "signedOut";
  }
  const confirmed =
    Boolean(live.data) ||
    (live.isPending && (session === "signedIn" || session === "waitlisted"));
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
  const view = dashboardView(session, authClient.useSession());
  const { isPending, mutate } = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: () => signOut(),
    onError: () => {
      showFailureToast({
        action: { label: "Retry", run: () => mutate() },
        id: "dashboard-sign-out",
        title: "Couldn't sign out",
      });
    },
  });
  if (view === "signedOut") {
    return signedOut;
  }
  if (view === "waitlisted") {
    return <Waitlist />;
  }
  return (
    <SignOutContext value={{ isPending, run: () => mutate() }}>
      {children}
    </SignOutContext>
  );
}
