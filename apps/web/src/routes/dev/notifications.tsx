import { createFileRoute } from "@tanstack/react-router";
import { SavedBackendContext } from "@/chat/saved/saved-backend";
import { createFixtureSavedBackend } from "@/components/dev/chat/backends/chat-saved-backend";
import { NotificationsSection } from "@/components/settings/notifications/notifications-section";

const backend = createFixtureSavedBackend({ drafts: false, later: false });
export const Route = createFileRoute("/dev/notifications")({
  component: NotificationsPreview,
});

function NotificationsPreview() {
  return (
    <SavedBackendContext value={backend}>
      <main className="mx-auto w-full max-w-180 p-6">
        <NotificationsSection />
      </main>
    </SavedBackendContext>
  );
}
