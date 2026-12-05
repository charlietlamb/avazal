import type { ReactNode } from "react";
import { Waitlist } from "@/components/auth/waitlist";
import { SignInCard } from "@/components/shared/sign-in-card";
import { authClient } from "@/lib/auth/auth-client";
import type { SessionResult } from "@/lib/auth/session-state";

const SIGN_IN = (
  <SignInCard
    body="You’ll land back here after signing in."
    title="Sign in to Avazal"
  />
);

export function DashboardGate({
  children,
  session,
  signedOut = SIGN_IN,
}: {
  readonly children: ReactNode;
  readonly session: SessionResult["session"];
  readonly signedOut?: ReactNode;
}) {
  const live = authClient.useSession();
  const confirmed =
    Boolean(live.data) ||
    (live.isPending && (session === "signedIn" || session === "waitlisted"));
  if (!confirmed) {
    return signedOut;
  }
  if (session === "waitlisted") {
    return <Waitlist />;
  }
  return children;
}
