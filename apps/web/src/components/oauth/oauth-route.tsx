import { useLocation } from "@tanstack/react-router";
import { OAuthPage } from "@/components/oauth/oauth-page";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import { readOAuthRequest } from "@/oauth/oauth-request";

export const oauthRoute = (issuer: OAuthIssuer) => ({
  ssr: false as const,
  head: () => ({
    meta: [
      { title: "Connect an app · Avazal" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component() {
    const search = useLocation({ select: (location) => location.searchStr });
    return <OAuthPage issuer={issuer} request={readOAuthRequest(search)} />;
  },
});
