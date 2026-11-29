import type { SidebarPage } from "@avazal/schema/chat/api/read";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { type ChatData, slot } from "@/chat/data/chat-data";
import { sidebarQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat/fixtures/chat-fixture-board";
import type { ChatFixtureState } from "@/components/dev/chat/fixtures/chat-fixtures";
import {
  bumpUnread,
  largeSidebar,
  refetchedRows,
} from "@/components/dev/chat/fixtures/chat-large-fixture";
import { seedQuery } from "@/components/dev/mail/seed-query";

declare global {
  interface Window {
    __largeFixture?: {
      readonly bump: () => void;
      readonly refetch: () => void;
    };
  }
}

const SIDEBAR = sidebarQuery(FIXTURE_WORKSPACE_ID);

export function useFixtureLargeWorkspace(
  state: ChatFixtureState,
  data: ChatData,
  now: Date
): ChatData {
  const queryClient = useQueryClient();
  const large = state === "large";
  const [held] = useState(data);
  useState(() => {
    const page = data.sidebar.data;
    if (!large || page === null) {
      return;
    }
    seedQuery(queryClient, workspacesQuery.queryKey, data.workspaces);
    seedQuery(queryClient, SIDEBAR.queryKey, largeSidebar(page, now));
    const patch = (change: (page: SidebarPage) => SidebarPage) => {
      queryClient.setQueryData(
        SIDEBAR.queryKey,
        (current) => current && change(current)
      );
    };
    let step = 0;
    window.__largeFixture = {
      bump: () => {
        step += 1;
        patch((current) => bumpUnread(current, step));
      },
      refetch: () => patch(refetchedRows),
    };
  });
  const sidebar = useQuery({ ...SIDEBAR, enabled: false }).data;
  return large && sidebar !== undefined
    ? {
        ...data,
        connectable: held.connectable,
        connection: held.connection,
        sidebar: slot(sidebar),
        workspaces: held.workspaces,
      }
    : data;
}
