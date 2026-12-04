import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ApiKeysPage } from "@/features/settings/api-keys/api-keys-page";
import { appsOptions, keysOptions } from "@/queries/settings-queries";

export const Route = createFileRoute("/settings/api-keys")({
  validateSearch: z.object({
    create: z.boolean().optional().catch(undefined),
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(keysOptions()),
      context.queryClient.ensureQueryData(appsOptions()),
    ]),
  component: ApiKeysPage,
});
