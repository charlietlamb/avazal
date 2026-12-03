import type { QueryClient } from "@tanstack/react-query";
import { changeRequestAccessQuery } from "@/change-requests/change-requests-queries";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { chatFixtureData } from "@/components/dev/chat/fixtures/chat-fixtures";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

const FIXTURE_SIDEBAR = chatFixtureData("design", {
  kind: "activity",
  tab: "all",
}).sidebar.data;

export function seedFixtureLayoutData(queryClient: QueryClient) {
  seedQuery(
    queryClient,
    sidebarQuery(FIXTURE_WORKSPACE_ID).queryKey,
    FIXTURE_SIDEBAR ?? undefined
  );
  seedQuery(queryClient, changeRequestAccessQuery.queryKey, {
    available: true,
  });
  seedQuery(queryClient, workspaceFeaturesQuery.queryKey, {
    gmail: true,
    calendar: true,
  });
}
