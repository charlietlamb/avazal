import { carriesSignInError } from "@avazal/schema/public/workspace-path";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Landing } from "@/components/landing/landing";
import { currentSession } from "@/lib/auth/get-session";
import { desktop } from "@/lib/desktop/desktop";
import { homeHead } from "@/lib/site/home-head";

export const Route = createFileRoute("/")({
  head: homeHead,
  beforeLoad: async ({ location }) => {
    if (carriesSignInError(location.searchStr)) {
      return;
    }
    const { session } = await currentSession();
    if (desktop !== null || session !== "signedOut") {
      throw redirect({
        to: "/w",
        search: location.search,
        hash: location.hash,
        replace: true,
      });
    }
  },
  component: Landing,
});
