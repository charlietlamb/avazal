import { createFileRoute } from "@tanstack/react-router";
import { oauthRoute } from "@/components/oauth/oauth-route";
import { ledgerIssuer } from "@/oauth/ledger-issuer";

export const Route = createFileRoute("/oauth_/ledger")(
  oauthRoute(ledgerIssuer)
);
