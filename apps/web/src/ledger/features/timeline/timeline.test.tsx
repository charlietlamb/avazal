import { afterAll, expect, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Chain } from "@/ledger/api/contract/chain";
import type { EventId } from "@/ledger/api/contract/event";
import { buildEvent } from "@/ledger/api/mock/seed/event-builder";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";
import { chainOptions } from "@/ledger/queries/chain-queries";

const { restore, window } = installDom();

afterAll(restore);

const linear = (name: string, day: number, title = `Event ${name}`) =>
  buildEvent(
    {
      id: `evt_${name}` as EventId,
      at: `2026-12-0${day}T10:00:00.000Z`,
      sourceId: "src_linear",
      subject: "linear:ENG-1",
      title,
      type: "linear.issue.updated",
    },
    day
  );

const events = [linear("first", 1), linear("second", 2), linear("third", 3)];

const render = async (
  chain: Pick<Chain, "id" | "items" | "leading" | "omitted" | "state">,
  client = new QueryClient()
) => {
  const { Timeline } = await import("@/ledger/features/timeline/timeline");
  const { useTimeline } = await import(
    "@/ledger/features/timeline/use-timeline"
  );
  const Harness = () => (
    <EventPaneContext value={{ events: [], open: () => undefined }}>
      <Timeline timeline={useTimeline(chain)} />
    </EventPaneContext>
  );
  const root = createRootRoute();
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/" }),
    ]),
  });
  const container = window.document.createElement("div");
  await act(() =>
    createRoot(container as never).render(
      <QueryClientProvider client={client}>
        <RouterContextProvider router={router}>
          <Harness />
        </RouterContextProvider>
      </QueryClientProvider>
    )
  );
  return container;
};

type Container = Awaited<ReturnType<typeof render>>;

const rowsOf = (container: Container) =>
  [...container.querySelectorAll("ol > li")].map(
    (row) => row.textContent ?? ""
  );

const click = (container: Container, selector: string) =>
  (container.querySelector(selector) as { click: () => void } | null)?.click();

const chainOf = (omitted: number, leading = 1) =>
  ({
    id: "ENG-1",
    items: events,
    leading,
    omitted,
    state: "in_progress",
  }) as const;

test("the omitted control sits between the first and second events", async () => {
  const rows = rowsOf(await render(chainOf(3)));
  expect(rows).toHaveLength(4);
  expect(rows[0]).toContain("Event first");
  expect(rows[1]).toBe("Show 3 earlier events");
  expect(rows[2]).toContain("Event second");
});

test("the omitted control follows every leading event the server kept", async () => {
  const rows = rowsOf(await render(chainOf(3, 2)));
  expect(rows[1]).toContain("Event second");
  expect(rows[2]).toBe("Show 3 earlier events");
  expect(rows[3]).toContain("Event third");
});

test("the omitted control follows the last leading event shown when a later one folds away", async () => {
  const sha = "8f675d1a2b3c4d5e6f708192a3b4c5d6e7f80912";
  const mergeCommit = {
    ...linear("commit", 3),
    type: "github.commit.pushed",
    data: { sha, branch: "main" },
  };
  const merged = {
    ...linear("merged", 4, "Event merged"),
    type: "github.pull_request.merged",
    data: { mergeCommitSha: sha, base: "main" },
  };
  const rows = rowsOf(
    await render({
      ...chainOf(3, 3),
      items: [events[0], events[1], mergeCommit, merged] as Chain["items"],
    })
  );
  expect(rows[1]).toContain("Event second");
  expect(rows[2]).toBe("Show 3 earlier events");
});

test("one omitted event reads in the singular", async () => {
  expect(rowsOf(await render(chainOf(1)))[1]).toBe("Show 1 earlier event");
});

test("nothing omitted shows no control", async () => {
  expect(rowsOf(await render(chainOf(0)))).toHaveLength(3);
});

test("back-to-back identical events fold into one counted row that expands", async () => {
  const repeats = ["a", "b", "c"].map((name, index) =>
    linear(name, index + 4, "Same update")
  );
  const container = await render({
    ...chainOf(0),
    items: [...events, ...repeats],
  });
  expect(rowsOf(container)).toHaveLength(4);
  expect(rowsOf(container)[3]).toContain("3 events");
  await act(() => click(container, "ol > li:last-child button"));
  expect(rowsOf(container)).toHaveLength(6);
});

test("the control reveals the hidden events in place and hides them again", async () => {
  const client = new QueryClient();
  const chain = await client.fetchQuery(chainOptions("ENG-433"));
  const container = await render(chain, client);
  const toggle = () =>
    act(async () => {
      click(container, "button[aria-expanded]");
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  const collapsed = rowsOf(container);
  expect(collapsed[1]).toBe(`Show ${chain.omitted} earlier events`);
  await toggle();
  const expanded = rowsOf(container);
  expect(expanded[1]).toBe(`Hide ${chain.omitted} earlier events`);
  expect(expanded.length).toBeGreaterThan(collapsed.length);
  expect(
    expanded.some((row) => row.includes("Charge seat licenses once, step 1"))
  ).toBe(true);
  await toggle();
  expect(rowsOf(container)).toEqual(collapsed);
});
