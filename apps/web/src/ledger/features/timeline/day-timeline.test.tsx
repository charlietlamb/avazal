import { afterAll, expect, setSystemTime, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { EventView } from "@/ledger/api/contract/event";

const { restore, window } = installDom();

afterAll(restore);
Object.assign(globalThis, { scrollTo: () => undefined });
setSystemTime(new Date("2026-12-03T12:00:00Z"));

const message = (seq: number, occurredAt: string, text: string) =>
  ({
    id: `evt_${seq}`,
    seq,
    occurredAt,
    type: "slack.message.posted",
    title: text,
    text,
    refs: [],
    data: { parent: "1.0", channelName: "support" },
  }) as unknown as EventView;

const events = [
  message(1, "2026-12-01T16:40:00Z", "retries fire twice"),
  message(2, "2026-12-01T17:00:00Z", "looking"),
  message(3, "2026-12-01T17:10:00Z", "found it"),
  message(4, "2026-12-01T17:20:00Z", "fix in review"),
  message(5, "2026-12-03T10:48:00Z", "@Charlie can you check?"),
];

const render = async () => {
  const { DayTimeline } = await import(
    "@/ledger/features/timeline/day-timeline"
  );
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({
      component: () => (
        <DayTimeline events={events} keepAfterSeq={4} keepFirst={1} />
      ),
    }),
  });
  await router.load();
  const host = window.document.createElement("main");
  window.document.body.append(host);
  await act(() =>
    createRoot(host as never).render(<RouterProvider router={router} />)
  );
  return host;
};

test("days get a header, the middle folds and mentions stand out", async () => {
  const host = await render();
  const text = host.textContent ?? "";
  expect(text).toContain("Today");
  expect(text).toContain("Show 3 more3 replies");
  expect(text).not.toContain("found it");
  const mention = [...host.querySelectorAll("span")].find(
    (span) => span.textContent === "@Charlie"
  );
  expect(mention?.className).toBe("font-medium text-attention");

  const more = [...host.querySelectorAll("button")].find((button) =>
    button.textContent?.startsWith("Show 3 more")
  );
  await act(() => (more as unknown as HTMLElement).click());
  expect(host.textContent).toContain("found it");
  expect(host.textContent).not.toContain("Show 3 more");
});
