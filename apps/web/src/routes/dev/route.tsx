import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { useFixtureChangeRequests } from "@/components/dev/hooks/use-fixture-change-requests";
import { useFixtureChatSidebar } from "@/components/dev/hooks/use-fixture-chat-sidebar";
import { AppCommandMenu } from "@/components/shell/command-menu/app-command-menu";
import { useDesktopTabKeys } from "@/lib/desktop/use-desktop-tab-keys";
import { useTabNavigation } from "@/tabs/navigation/use-tab-navigation";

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
