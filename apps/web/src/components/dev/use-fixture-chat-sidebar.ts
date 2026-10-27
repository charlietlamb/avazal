import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sidebarQuery } from "@/chat/chat-queries";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat-fixture-board";
import { chatFixtureData } from "@/components/dev/chat-fixtures";

const FIXTURE_SIDEBAR = chatFixtureData("design", {
  kind: "activity",
  tab: "all",
}).sidebar.data;

export function useFixtureChatSidebar() {
  const queryClient = useQueryClient();
  useState(() => {
    const { queryKey } = sidebarQuery(FIXTURE_WORKSPACE_ID);
    queryClient.setQueryDefaults(queryKey, { enabled: false });
    if (FIXTURE_SIDEBAR !== null) {
      queryClient.setQueryData(queryKey, FIXTURE_SIDEBAR);
    }
  });
}
