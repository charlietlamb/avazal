import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/features/settings/profile/profile-page";
import {
  authSessionOptions,
  passkeysOptions,
  sessionsOptions,
} from "@/queries/auth-queries";

export const Route = createFileRoute("/settings/profile")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(authSessionOptions()),
      context.queryClient.ensureQueryData(passkeysOptions()),
      context.queryClient.ensureQueryData(sessionsOptions()),
    ]),
  component: ProfilePage,
});
