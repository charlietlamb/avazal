import { expect, test } from "bun:test";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import type { RunState } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { RunComposer } from "./run-composer";

const run: RunView = {
  id: AgentRunId.make("arun_composer"),
  harness: "claude",
  connectionId: null,
  deviceId: AgentDeviceId.make("adev_composer"),
  access: "device",
  title: "Review",
  target: null,
  state: "queued",
  externalUrl: null,
  replyId: null,
  source: { _tag: "Direct" },
  bound: false,
  requesterId: "user_owner",
  lastSeq: 0,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const render = (value: RunView, state: RunState = value.state) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <RunComposer onStop={() => undefined} run={value} state={state} />
    </QueryClientProvider>
  );

test.each([
  "queued",
  "working",
] as const)("device %s runs retain Stop without offering unsupported follow-ups", (state) => {
  const html = render(run, state);
  expect(html).toContain("Stop");
  expect(html).toContain("Follow-ups aren&#x27;t available for this run.");
  expect(html).not.toContain("textarea");
  expect(html).not.toContain('type="submit"');
});

test("a missing route retains Stop without rendering an empty delivery", () => {
  const html = render({
    ...run,
    deviceId: null,
    harness: "codex",
    access: "oauth",
  });
  expect(html).toContain("Stop");
  expect(html).not.toContain("textarea");
});

test("supported cloud routes keep the follow-up composer", () => {
  const html = render({ ...run, deviceId: null, access: "key" });
  expect(html).toContain("textarea");
  expect(html).toContain('type="submit"');
  expect(html).toContain("Stop");
});

test("a route without deliveries retains Stop without a follow-up input", () => {
  const html = render({ ...run, deviceId: null, access: "routine" });
  expect(html).toContain("Stop");
  expect(html).not.toContain("textarea");
});
