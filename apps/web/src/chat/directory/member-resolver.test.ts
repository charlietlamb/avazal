import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { createMemberResolver } from "@/chat/directory/member-resolver";

const workspace = ChatWorkspaceId.make("chws_a");

const harness = (fails: (call: number) => boolean = () => false) => {
  const sent: (readonly string[])[] = [];
  const queued: (() => void)[] = [];
  const request = createMemberResolver(
    (_workspaceId, ids) => {
      sent.push(ids);
      return fails(sent.length)
        ? Promise.reject(new Error("offline"))
        : Promise.resolve();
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
    const { request, sent, flush } = harness(() => true);
    request(workspace, "U0A");
    flush();
    await Promise.resolve();
    await Promise.resolve();
    request(workspace, "U0A");
    flush();
    expect(sent).toEqual([["U0A"], ["U0A"]]);
  });

  test("a failed chunk asks again only for its own ids", async () => {
    const { request, sent, flush } = harness((call) => call === 2);
    for (let index = 0; index < 150; index++) {
      request(workspace, `U${index}`);
    }
    flush();
    await Promise.resolve();
    await Promise.resolve();
    request(workspace, "U0");
    request(workspace, "U120");
    flush();
    expect(sent.at(-1)).toEqual(["U120"]);
  });
});
