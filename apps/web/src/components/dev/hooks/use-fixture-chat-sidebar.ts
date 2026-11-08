import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { chatFixtureData } from "@/components/dev/chat/fixtures/chat-fixtures";
import { seedQuery } from "@/components/dev/mail/seed-query";

const FIXTURE_SIDEBAR = chatFixtureData("design", {
  kind: "activity",
  tab: "all",
}).sidebar.data;

export function useFixtureChatSidebar() {
  const queryClient = useQueryClient();
  useState(() => {
    seedQuery(
      queryClient,
      sidebarQuery(FIXTURE_WORKSPACE_ID).queryKey,
      FIXTURE_SIDEBAR ?? undefined
    );
  });
}
