import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Landing } from "@/components/landing/landing";
import { getSession } from "@/lib/get-session";

export const Route = createFileRoute("/_authed")({
  beforeLoad: () => getSession(),
  component: AuthedLayout,
});

function AuthedLayout() {
  const { session } = Route.useRouteContext();
  return session === "signedOut" ? <Landing /> : <Outlet />;
}
