import { expect, test } from "bun:test";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { connectFixture } from "@/components/dev/chat/fixtures/connect-fixture";

test("pending Connect fixture loads invitations then holds the reviewed mutation", async () => {
  const backend = connectFixture("pending");
  const workspaceId = ChatWorkspaceId.make("chws_preview");
  expect((await backend.read(workspaceId)).invites).toHaveLength(1);
  const result = backend.write(workspaceId, {
    _tag: "Approve",
    inviteId: ExternalId.make("I1"),
    targetTeam: ExternalId.make("T1"),
  });
  expect(
    await Promise.race([
      result.then(() => "settled"),
      Promise.resolve("pending"),
    ])
  ).toBe("pending");
});
