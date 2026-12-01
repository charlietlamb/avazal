import {
  PaneScopeContext,
  usePaneScope,
} from "@avazal/ui/lib/state/pane-scope";
import {
  createFileRoute,
  Outlet,
  useLocation,
  useMatch,
} from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { useSlackLinks } from "@/chat/connect/use-slack-links";
import { DesktopSignIn } from "@/components/auth/desktop-sign-in";
import { Waitlist } from "@/components/auth/waitlist";
import { Landing } from "@/components/landing/landing";
import { SlackStep } from "@/components/onboarding/slack-step";
import { SlackSignInCard } from "@/components/shared/slack-sign-in-card";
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
import { ViewableNoAccess } from "@/viewables/viewable-access";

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

function WindowLayout() {
  const { session } = Route.useRouteContext();
  const live = authClient.useSession();
  const viewableId = useMatch({
    from: "/_authed/$workspace/v/$id",
    shouldThrow: false,
    select: (match) => match.params.id,
  });
  const home = useLocation({ select: (location) => location.pathname === "/" });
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
    if (desktop !== null) {
      return <DesktopSignIn />;
    }
    if (home) {
      return <Landing />;
    }
    return viewableId === undefined ? (
      <SlackSignInCard
        body="You’ll land back here after signing in."
        title="Sign in to Avazal"
      />
    ) : (
      <SlackSignInCard
        body="Only people it’s shared with can open it. You’ll land back here after signing in."
        title="Sign in to view this"
      />
    );
  }
  if (session === "waitlisted") {
    return viewableId === undefined || desktop !== null ? (
      <Waitlist />
    ) : (
      <div className="flex h-dvh flex-col">
        <ViewableNoAccess id={viewableId} />
      </div>
    );
  }
  if (needsSlack && viewableId === undefined) {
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
