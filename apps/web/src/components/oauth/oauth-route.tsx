import { useLocation } from "@tanstack/react-router";
import { OAuthPage } from "@/components/oauth/oauth-page";
import type { OAuthIssuer } from "@/oauth/oauth-issuer";
import { readOAuthRequest } from "@/oauth/oauth-request";

export function OAuthRoute({ issuer }: { readonly issuer: OAuthIssuer }) {
  const search = useLocation({ select: (location) => location.searchStr });
  return <OAuthPage issuer={issuer} request={readOAuthRequest(search)} />;
}
