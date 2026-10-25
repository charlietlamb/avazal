import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { createMemberResolver } from "@/chat/member-resolver";

const workspace = ChatWorkspaceId.make("chws_a");

const harness = (fail = false) => {
  const sent: (readonly string[])[] = [];
  const queued: (() => void)[] = [];
  const request = createMemberResolver(
    (_workspaceId, ids) => {
      sent.push(ids);
      return fail ? Promise.reject(new Error("offline")) : Promise.resolve();
    },
    { schedule: (run) => queued.push(run) }
  );
  const flush = () => {
    for (const run of queued.splice(0)) {
      run();
    }
  };
  return { request, sent, flush };
};

describe("createMemberResolver", () => {
  test("batches and dedupes lookups into one request per flush", () => {
    const { request, sent, flush } = harness();
    request(workspace, "U0A");
    request(workspace, "U0B");
    request(workspace, "U0A");
    flush();
    request(workspace, "U0A");
    flush();
    expect(sent).toEqual([["U0A", "U0B"]]);
  });

  test("splits more than a hundred ids into several requests", () => {
    const { request, sent, flush } = harness();
    for (let index = 0; index < 150; index++) {
      request(workspace, `U${index}`);
    }
    flush();
    expect(sent.map((ids) => ids.length)).toEqual([100, 50]);
  });

  test("asks again after a failed request", async () => {
    const { request, sent, flush } = harness(true);
    request(workspace, "U0A");
    flush();
    await Promise.resolve();
    await Promise.resolve();
    request(workspace, "U0A");
    flush();
    expect(sent).toEqual([["U0A"], ["U0A"]]);
  });
});
