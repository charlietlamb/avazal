import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { useFixtureChatSidebar } from "@/components/dev/use-fixture-chat-sidebar";
import { AppCommandMenu } from "@/components/shell/app-command-menu";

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
  return (
    <>
      <Outlet />
      <AppCommandMenu />
    </>
  );
}
