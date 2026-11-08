import { expect, test } from "bun:test";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { addedWorkspaces } from "@/chat/realtime/workspace-arrivals";

const connection = (id: string) =>
  ({ workspace: { id } }) as unknown as WorkspaceConnection;

test("the first load adds nothing", () => {
  expect(addedWorkspaces(undefined, [connection("chws_a")])).toEqual([]);
});

test("only workspaces missing before count as added", () => {
  expect(
    addedWorkspaces(
      [connection("chws_a")],
      [connection("chws_a"), connection("chws_b")]
    ).map(({ workspace }) => String(workspace.id))
  ).toEqual(["chws_b"]);
});
