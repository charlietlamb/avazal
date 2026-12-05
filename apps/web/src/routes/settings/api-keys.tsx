import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";
import { ApiKeysPage } from "@/ledger/features/settings/api-keys/api-keys-page";
import { searchParams } from "@/ledger/lib/search-params";
import { appsOptions, keysOptions } from "@/ledger/queries/settings-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/api-keys")({
  validateSearch: searchParams({ create: Schema.Boolean }),
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(keysOptions()),
      queryClient.ensureQueryData(appsOptions()),
    ]),
  component: ApiKeysPage,
});
