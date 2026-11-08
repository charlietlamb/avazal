import { expect, test } from "bun:test";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { isWorkspaceScopedKey } from "@/chat/data/chat-keys";
import {
  activityQuery,
  sidebarQuery,
  workspacesQuery,
} from "@/chat/data/chat-queries";

const workspace = "cw_gone" as ChatWorkspaceId;

test("queries about one workspace are workspace scoped", () => {
  expect([
    isWorkspaceScopedKey(sidebarQuery(workspace).queryKey),
    isWorkspaceScopedKey(activityQuery(workspace, "all").queryKey),
  ]).toEqual([true, true]);
});

test("the workspace list itself is not", () => {
  expect(isWorkspaceScopedKey(workspacesQuery.queryKey)).toBe(false);
});
