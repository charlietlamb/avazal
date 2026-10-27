import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FIXTURE_LINKED_THREAD } from "@/components/dev/chat-type-fixtures";
import { NO_EDITS } from "@/components/dev/mail-fixture-edits";
import { fixtureDetails } from "@/components/dev/mail-fixtures";
import { useFixtureSidebarData } from "@/components/dev/use-fixture-sidebar-data";
import { threadQuery } from "@/mail/mail-queries";

export function useFixtureCrossLinks() {
  const queryClient = useQueryClient();
  useFixtureSidebarData();
  useState(() => {
    const key = threadQuery(FIXTURE_LINKED_THREAD).queryKey;
    queryClient.setQueryDefaults(key, { enabled: false });
    const detail = fixtureDetails(NO_EDITS).find(
      (candidate) => candidate.thread.id === FIXTURE_LINKED_THREAD
    );
    if (detail !== undefined) {
      queryClient.setQueryData(key, detail);
    }
  });
}
