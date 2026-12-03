import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { SavedBackendContext } from "@/chat/saved/saved-backend";
import { createFixtureSavedBackend } from "@/components/dev/chat/backends/chat-saved-backend";
import { seedFixtureLayoutData } from "@/components/dev/hooks/seed-fixture-layout-data";
import { seedFixtureSidebarData } from "@/components/dev/hooks/seed-fixture-sidebar-data";
import { AppCommandMenu } from "@/components/shell/command-menu/app-command-menu";
import { AppKeys } from "@/keyboard/app-keys";
import { useDesktopTabKeys } from "@/lib/desktop/use-desktop-tab-keys";
import { useTabNavigation } from "@/tabs/navigation/use-tab-navigation";

const fixtureClient = new QueryClient();
const backend = createFixtureSavedBackend({ drafts: false, later: false });

export const Route = createFileRoute("/dev")({
  ssr: false,
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw notFound();
    }
    return { fixtureClient };
  },
  loader: ({ context }) => {
    seedFixtureLayoutData(context.fixtureClient);
    seedFixtureSidebarData(context.fixtureClient);
  },
  component: DevLayout,
});

function DevLayout() {
  useDesktopTabKeys();
  useTabNavigation();
  return (
    <QueryClientProvider client={fixtureClient}>
      <SavedBackendContext value={backend}>
        <Outlet />
        <AppKeys />
        <AppCommandMenu />
      </SavedBackendContext>
    </QueryClientProvider>
  );
}
