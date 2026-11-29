import { expect, test } from "bun:test";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { RunActionsOverride } from "@/agents/use-run-actions";
import { liveThreadRun } from "@/agents/use-thread-run";
import { useSteer } from "./use-steer";

const conversationId = ConversationId.make("chcv_steer");
const rootId = ExternalId.make("root");
const run: RunView = {
  id: AgentRunId.make("arun_steer"),
  deviceId: null,
  connectionId: null,
  access: "key",
  harness: "devin",
  title: "Review",
  target: null,
  state: "working",
  externalUrl: null,
  replyId: null,
  source: {
    _tag: "ChatThread",
    conversationId,
    threadRootId: rootId,
    label: "Thread",
  },
  bound: true,
  requesterId: "sam",
  lastSeq: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};
const content = (text: string) => ({
  blocks: [
    { _tag: "Section" as const, inlines: [{ _tag: "Text" as const, text }] },
  ],
});
const steerWith = (send: () => Promise<void>) => {
  let steer: ReturnType<typeof useSteer> | undefined;
  function Probe() {
    steer = useSteer();
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <RunActionsOverride
        value={() => ({
          send,
          answer: async () => undefined,
          cancel: async () => undefined,
        })}
      >
        <Probe />
      </RunActionsOverride>
    </QueryClientProvider>
  );
  if (steer === undefined) {
    throw new Error("Missing steer callback");
  }
  return steer;
};

test("the latest device run does not take over thread replies", () => {
  expect(liveThreadRun([], conversationId, rootId)).toBeUndefined();
  expect(liveThreadRun([run], conversationId, rootId)).toBe(run);
  const device = {
    ...run,
    deviceId: AgentDeviceId.make("adev_mac"),
    createdAt: new Date(100),
  };
  expect(liveThreadRun([run, device], conversationId, rootId)).toBeUndefined();
  expect(
    liveThreadRun([{ ...device, state: "done" }], conversationId, rootId)
  ).toBeUndefined();
});

test("steering waits for acknowledgement and holds rejected replies", async () => {
  const pending = Promise.withResolvers<void>();
  const result = steerWith(() => pending.promise)(run, content("Review again"));
  let settled = false;
  result.then(() => {
    settled = true;
  });
  await Promise.resolve();
  expect(settled).toBe(false);
  pending.resolve();
  expect(await result).toBe("sent");
  expect(
    await steerWith(() => Promise.reject(new Error("Rejected")))(
      run,
      content("Keep this reply")
    )
  ).toBe("held");
});

test("empty replies and device runs are not sent as follow-ups", async () => {
  let sent = 0;
  const steer = steerWith(() => {
    sent += 1;
    return Promise.resolve();
  });
  expect(await steer(run, content("  "))).toBe("held");
  expect(
    await steer(
      { ...run, deviceId: AgentDeviceId.make("adev_mac") },
      content("Reply")
    )
  ).toBe("held");
  expect(sent).toBe(0);
});
