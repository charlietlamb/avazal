import { createFileRoute } from "@tanstack/react-router";
import { ChooseWorkspacePage } from "@/features/auth/workspaces/choose-workspace-page";
import {
  authSessionOptions,
  invitationsOptions,
  joinableOptions,
} from "@/queries/auth-queries";

export const Route = createFileRoute("/workspaces/")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(authSessionOptions()),
      context.queryClient.ensureQueryData(joinableOptions()),
      context.queryClient.ensureQueryData(invitationsOptions()),
    ]),
  component: ChooseWorkspacePage,
});
