import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppFrame } from "@/components/frame/app-frame";
import { AppSidebar } from "@/components/sidebar/app-sidebar";
import { sessionOptions } from "@/queries/settings-queries";

export const Route = createFileRoute("/_app")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(sessionOptions()),
  component: AppLayout,
});

function AppLayout() {
  return (
    <AppFrame>
      <AppSidebar />
      <Outlet />
    </AppFrame>
  );
}
