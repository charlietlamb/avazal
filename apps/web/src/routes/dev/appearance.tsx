import { createFileRoute } from "@tanstack/react-router";
import { SavedBackendContext } from "@/chat/saved/saved-backend";
import { createFixtureSavedBackend } from "@/components/dev/chat/backends/chat-saved-backend";
import { AppearanceSection } from "@/components/settings/appearance/appearance-section";

const backend = createFixtureSavedBackend({ drafts: false, later: false });
export const Route = createFileRoute("/dev/appearance")({
  component: AppearancePreview,
});

function AppearancePreview() {
  return (
    <SavedBackendContext value={backend}>
      <main className="mx-auto w-full max-w-180 p-6">
        <AppearanceSection />
      </main>
    </SavedBackendContext>
  );
}
