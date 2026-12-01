import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { SavedBackendContext } from "@/chat/saved/saved-backend";
import { createFixtureSavedBackend } from "@/components/dev/chat/backends/chat-saved-backend";
import { chatFixtureData } from "@/components/dev/chat/fixtures/chat-fixtures";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { NotificationsSection } from "@/components/settings/notifications/notifications-section";

const backend = createFixtureSavedBackend({ drafts: false, later: false });
const { workspaces } = chatFixtureData("design", {
  kind: "activity",
  tab: "all",
});

export const Route = createFileRoute("/dev/notifications")({
  component: NotificationsPreview,
});

function NotificationsPreview() {
  const queryClient = useQueryClient();
  useState(() => seedQuery(queryClient, workspacesQuery.queryKey, workspaces));
  return (
    <SavedBackendContext value={backend}>
      <main className="mx-auto w-full max-w-180 p-6">
        <NotificationsSection />
      </main>
    </SavedBackendContext>
  );
}
