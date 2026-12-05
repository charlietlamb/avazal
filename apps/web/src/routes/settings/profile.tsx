import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/ledger/features/settings/profile/profile-page";
import {
  authSessionOptions,
  passkeysOptions,
  sessionsOptions,
} from "@/ledger/queries/auth-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/profile")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(authSessionOptions()),
      queryClient.ensureQueryData(passkeysOptions()),
      queryClient.ensureQueryData(sessionsOptions()),
    ]),
  component: ProfilePage,
});
