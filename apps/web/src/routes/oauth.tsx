import { createFileRoute } from "@tanstack/react-router";
import { oauthHead } from "@/components/oauth/oauth-head";
import { OAuthRoute } from "@/components/oauth/oauth-route";
import { workspaceIssuer } from "@/oauth/workspace-issuer";

export const Route = createFileRoute("/oauth")({
  ssr: false,
  head: oauthHead,
  component: () => <OAuthRoute issuer={workspaceIssuer} />,
});
