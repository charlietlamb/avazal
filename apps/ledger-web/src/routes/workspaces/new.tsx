import { createFileRoute } from "@tanstack/react-router";
import { CreateWorkspacePage } from "@/features/auth/workspaces/create-workspace-page";
import { authSessionOptions } from "@/queries/auth-queries";

export const Route = createFileRoute("/workspaces/new")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(authSessionOptions()),
  component: CreateWorkspacePage,
});
