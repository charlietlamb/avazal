import { createFileRoute } from "@tanstack/react-router";
import { oauthRoute } from "@/components/oauth/oauth-route";
import { workspaceIssuer } from "@/oauth/workspace-issuer";

export const Route = createFileRoute("/oauth")(oauthRoute(workspaceIssuer));
