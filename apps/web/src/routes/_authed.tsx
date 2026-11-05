import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useSlackLinks } from "@/chat/use-slack-links";
import { DesktopSignIn } from "@/components/auth/desktop-sign-in";
import { Waitlist } from "@/components/auth/waitlist";
import { Landing } from "@/components/landing/landing";
import { AppCommandMenu } from "@/components/shell/app-command-menu";
import { authClient } from "@/lib/auth-client";
import { desktop } from "@/lib/desktop";
import { currentSession } from "@/lib/get-session";
import { useDesktopBadge } from "@/lib/use-desktop-badge";
import { useDesktopTabKeys } from "@/lib/use-desktop-tab-keys";
import { usePressNavigation } from "@/lib/use-press-navigation";
import { usePrimaryInputKey } from "@/lib/use-primary-input-key";
import { useRefreshAfterLink } from "@/lib/use-refresh-after-link";
import { useNotices } from "@/notices/use-notices";
import { validatePaneSearch } from "@/objects/object-pane-search";
import { useRememberTimeZone } from "@/settings/use-remember-time-zone";
import { useLaunchNewTab } from "@/tabs/use-launch-new-tab";
import { useTabNavigation } from "@/tabs/use-tab-navigation";

export const Route = createFileRoute("/_authed")({
  beforeLoad: () => currentSession(),
  validateSearch: validatePaneSearch,
  component: AuthedLayout,
});

function AuthedLayout() {
  const { session } = Route.useRouteContext();
  const live = authClient.useSession();
  useRememberTimeZone(live.data?.user.id);
  useSlackLinks();
  useDesktopBadge();
  useNotices(live.data?.user.id ?? null);
  useDesktopTabKeys();
  usePrimaryInputKey();
  usePressNavigation();
  useTabNavigation();
  useRefreshAfterLink();
  useLaunchNewTab(Boolean(live.data) && session !== "waitlisted");
  const endedHere = !(live.isPending || live.error || live.data);
  if (session === "signedOut" || endedHere) {
    return desktop === null ? <Landing /> : <DesktopSignIn />;
  }
  if (session === "waitlisted") {
    return <Waitlist />;
  }
  return (
    <>
      <Outlet />
      <AppCommandMenu />
    </>
  );
}
