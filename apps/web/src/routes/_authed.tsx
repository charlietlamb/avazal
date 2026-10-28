import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useSlackLinks } from "@/chat/use-slack-links";
import { DesktopSignIn } from "@/components/auth/desktop-sign-in";
import { Landing } from "@/components/landing/landing";
import { AppCommandMenu } from "@/components/shell/app-command-menu";
import { authClient } from "@/lib/auth-client";
import { desktop } from "@/lib/desktop";
import { DISPLAY_FONT_PRELOAD } from "@/lib/fonts";
import { currentSession } from "@/lib/get-session";
import { useDesktopBadge } from "@/lib/use-desktop-badge";
import { useDesktopTabKeys } from "@/lib/use-desktop-tab-keys";
import { useRefreshAfterLink } from "@/lib/use-refresh-after-link";
import { useRememberTimeZone } from "@/settings/use-remember-time-zone";

export const Route = createFileRoute("/_authed")({
  beforeLoad: () => currentSession(),
  head: () => ({ links: [DISPLAY_FONT_PRELOAD] }),
  component: AuthedLayout,
});

function AuthedLayout() {
  const { session } = Route.useRouteContext();
  const live = authClient.useSession();
  useRememberTimeZone(live.data?.user.id);
  useSlackLinks();
  useDesktopBadge();
  useDesktopTabKeys();
  useRefreshAfterLink();
  const endedHere = !(live.isPending || live.error || live.data);
  if (session === "signedOut" || endedHere) {
    return desktop === null ? <Landing /> : <DesktopSignIn />;
  }
  return (
    <>
      <Outlet />
      <AppCommandMenu />
    </>
  );
}
