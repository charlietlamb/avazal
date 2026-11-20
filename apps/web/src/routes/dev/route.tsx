import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { SavedBackendContext } from "@/chat/saved/saved-backend";
import { createFixtureSavedBackend } from "@/components/dev/chat/backends/chat-saved-backend";
import { useFixtureChangeRequests } from "@/components/dev/hooks/use-fixture-change-requests";
import { useFixtureChatSidebar } from "@/components/dev/hooks/use-fixture-chat-sidebar";
import { useFixtureWorkspaceFeatures } from "@/components/dev/hooks/use-fixture-workspace-features";
import { AppCommandMenu } from "@/components/shell/command-menu/app-command-menu";
import { AppKeys } from "@/keyboard/app-keys";
import { useDesktopTabKeys } from "@/lib/desktop/use-desktop-tab-keys";
import { useTabNavigation } from "@/tabs/navigation/use-tab-navigation";

const backend = createFixtureSavedBackend({ drafts: false, later: false });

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
  useFixtureWorkspaceFeatures();
  useDesktopTabKeys();
  useTabNavigation();
  return (
    <SavedBackendContext value={backend}>
      <Outlet />
      <AppKeys />
      <AppCommandMenu />
    </SavedBackendContext>
  );
}
