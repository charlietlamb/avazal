import { createFileRoute } from "@tanstack/react-router";
import { AddPasskeyPage } from "@/features/auth/passkey/add-passkey-page";
import { authSessionOptions } from "@/queries/auth-queries";

export const Route = createFileRoute("/passkey")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(authSessionOptions()),
  component: AddPasskeyPage,
});
