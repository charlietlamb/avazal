import { createFileRoute } from "@tanstack/react-router";
import { OAuthPage } from "@/components/oauth/oauth-page";
import { readOAuthRequest } from "@/oauth/oauth-request";

export const Route = createFileRoute("/oauth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Connect an app · Avazal" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: OAuthRoute,
});

function OAuthRoute() {
  return <OAuthPage request={readOAuthRequest(window.location.search)} />;
}
