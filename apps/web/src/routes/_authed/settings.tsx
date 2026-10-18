import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/settings")({
  component: Settings,
});

function Settings() {
  return <Outlet />;
}
