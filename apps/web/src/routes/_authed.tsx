import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Landing } from "@/components/landing/landing";
import { authClient } from "@/lib/auth-client";
import { currentSession } from "@/lib/get-session";
import { useDesktopBadge } from "@/lib/use-desktop-badge";
import { useRememberTimeZone } from "@/settings/use-remember-time-zone";

export const Route = createFileRoute("/_authed")({
  beforeLoad: () => currentSession(),
  component: AuthedLayout,
});

function AuthedLayout() {
  const { session } = Route.useRouteContext();
  const live = authClient.useSession();
  useRememberTimeZone(live.data?.user.id);
  useDesktopBadge();
  const endedHere = !(live.isPending || live.error || live.data);
  return session === "signedOut" || endedHere ? <Landing /> : <Outlet />;
}
