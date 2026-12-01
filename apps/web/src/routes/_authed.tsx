import { VIEWABLE_PATH } from "@avazal/schema/refs/viewable";
import {
  PaneScopeContext,
  usePaneScope,
} from "@avazal/ui/lib/state/pane-scope";
import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { useSlackLinks } from "@/chat/connect/use-slack-links";
import { DesktopSignIn } from "@/components/auth/desktop-sign-in";
import { Waitlist } from "@/components/auth/waitlist";
import { Landing } from "@/components/landing/landing";
import { SlackStep } from "@/components/onboarding/slack-step";
import { AppCommandMenu } from "@/components/shell/command-menu/app-command-menu";
import { AppKeys } from "@/keyboard/app-keys";
import { authClient } from "@/lib/auth/auth-client";
import { currentSession } from "@/lib/auth/get-session";
import { useRefreshAfterLink } from "@/lib/auth/use-refresh-after-link";
import { desktop } from "@/lib/desktop/desktop";
import { useDesktopBadge } from "@/lib/desktop/use-desktop-badge";
import { useDesktopTabKeys } from "@/lib/desktop/use-desktop-tab-keys";
import { useDownloadToasts } from "@/lib/desktop/use-download-toasts";
import { usePressNavigation } from "@/lib/input/use-press-navigation";
import { useNotices } from "@/notices/use-notices";
import { validatePaneSearch } from "@/objects/object-pane-search";
import { useNeedsSlack } from "@/onboarding/use-needs-slack";
import { PaneDrag } from "@/panes/drag/pane-drag";
import { LinkMenu } from "@/panes/link-menu";
import { PaneKeys } from "@/panes/pane-keys";
import { MAIN_SCOPE } from "@/panes/pane-scopes";
import { useTransferNotices } from "@/settings/agents/use-transfer-notices";
import { useRememberTimeZone } from "@/settings/scheduling/use-remember-time-zone";
import { useForgetHiddenAppTabs } from "@/tabs/navigation/use-forget-hidden-app-tabs";
import { useLaunchNewTab } from "@/tabs/navigation/use-launch-new-tab";
import { useTabNavigation } from "@/tabs/navigation/use-tab-navigation";
import { ViewableSignIn } from "@/viewables/viewable-access";

const DemoOverlay = import.meta.env.DEV
  ? lazy(() => import("@/components/dev/demo/demo-overlay"))
  : null;

export const Route = createFileRoute("/_authed")({
  beforeLoad: () => currentSession(),
  validateSearch: validatePaneSearch,
  component: AuthedLayout,
});

function AuthedLayout() {
  /* Window-wide hooks, the command menu and the auth gate already run in the main surface. */
  return usePaneScope().inPane ? <Outlet /> : <WindowLayout />;
}

function SignedOut({ viewable }: { readonly viewable: boolean }) {
  if (desktop !== null) {
    return <DesktopSignIn />;
  }
  return viewable ? <ViewableSignIn /> : <Landing />;
}

function WindowLayout() {
  const { session } = Route.useRouteContext();
  const live = authClient.useSession();
  const viewable = useLocation({
    select: (location) => VIEWABLE_PATH.test(location.pathname),
  });
  useRememberTimeZone(live.data?.user.id);
  useSlackLinks();
  useDesktopBadge();
  useDownloadToasts();
  useNotices(live.data?.user.id ?? null);
  useTransferNotices(live.data?.user.id ?? null);
  useDesktopTabKeys();
  usePressNavigation();
  useTabNavigation();
  useForgetHiddenAppTabs();
  useRefreshAfterLink();
  useLaunchNewTab(Boolean(live.data) && session !== "waitlisted");
  const needsSlack = useNeedsSlack(
    session === "signedIn" && Boolean(live.data)
  );
  const endedHere = !(live.isPending || live.error || live.data);
  if (session === "signedOut" || endedHere) {
    return <SignedOut viewable={viewable} />;
  }
  if (session === "waitlisted") {
    return <Waitlist />;
  }
  if (needsSlack && !viewable) {
    return <SlackStep />;
  }
  return (
    <>
      <PaneScopeContext value={MAIN_SCOPE}>
        <Outlet />
      </PaneScopeContext>
      <AppKeys />
      <PaneKeys />
      <LinkMenu />
      <PaneDrag />
      <AppCommandMenu />
      {DemoOverlay === null ? null : (
        <Suspense>
          <DemoOverlay />
        </Suspense>
      )}
    </>
  );
}
