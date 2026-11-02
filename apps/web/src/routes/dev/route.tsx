import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { useFixtureChangeRequests } from "@/components/dev/use-fixture-change-requests";
import { useFixtureChatSidebar } from "@/components/dev/use-fixture-chat-sidebar";
import { AppCommandMenu } from "@/components/shell/app-command-menu";
import { useDesktopTabKeys } from "@/lib/use-desktop-tab-keys";
import { useTabNavigation } from "@/tabs/use-tab-navigation";

export const Route = createFileRoute("/dev")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw notFound();
    }
  },
  component: DevLayout,
});

function DevLayout() {
  useFixtureChatSidebar();
  useFixtureChangeRequests();
  useDesktopTabKeys();
  useTabNavigation();
  return (
    <>
      <Outlet />
      <AppCommandMenu />
    </>
  );
}
