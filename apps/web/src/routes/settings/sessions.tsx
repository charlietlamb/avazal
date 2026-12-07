import { createFileRoute } from "@tanstack/react-router";
import { SessionsPage } from "@/ledger/features/settings/sessions/sessions-page";
import { SessionsPageSkeleton } from "@/ledger/features/settings/sessions/sessions-page-skeleton";
import {
  authSessionOptions,
  sessionsOptions,
} from "@/ledger/queries/auth-queries";
import { account } from "@/lib/ledger-account/account";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/sessions")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(authSessionOptions(account)),
      queryClient.ensureQueryData(sessionsOptions(account)),
    ]),
  pendingComponent: SessionsPageSkeleton,
  component: SessionsPage,
});
