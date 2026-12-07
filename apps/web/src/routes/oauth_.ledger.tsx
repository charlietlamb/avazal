import { createFileRoute } from "@tanstack/react-router";
import { oauthHead } from "@/components/oauth/oauth-head";
import { OAuthRoute } from "@/components/oauth/oauth-route";
import { ledgerIssuer } from "@/oauth/ledger-issuer";

export const Route = createFileRoute("/oauth_/ledger")({
  ssr: false,
  head: oauthHead,
  component: () => <OAuthRoute issuer={ledgerIssuer} />,
});
