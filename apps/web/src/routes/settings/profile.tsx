import { createFileRoute } from "@tanstack/react-router";
import { showsSampleData } from "@/ledger/api/ledger";
import { ProfilePage } from "@/ledger/features/settings/profile/profile-page";
import {
  authSessionOptions,
  passkeysOptions,
  sessionsOptions,
} from "@/ledger/queries/auth-queries";
import { account } from "@/lib/ledger-account/account";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/profile")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(authSessionOptions(account)),
      showsSampleData && queryClient.ensureQueryData(passkeysOptions()),
      queryClient.ensureQueryData(sessionsOptions(account)),
    ]),
  component: ProfilePage,
});
