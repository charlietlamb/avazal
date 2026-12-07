import { afterAll, expect, test } from "bun:test";
import { installDom } from "@avazal/ui/lib/test-dom";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { EventId } from "@/ledger/api/contract/event";
import { buildEvent } from "@/ledger/api/mock/seed/event-builder";

const { restore, window } = installDom();

afterAll(restore);

const events = ["first", "second", "third"].map((name, index) =>
  buildEvent(
    {
      id: `evt_${name}` as EventId,
      at: `2026-12-0${index + 1}T10:00:00.000Z`,
      sourceId: "src_linear",
      subject: "linear:ENG-1",
      title: `Event ${name}`,
      type: "linear.issue.updated",
    },
    index + 1
  )
);

const render = async (omitted: number) => {
  const { Timeline } = await import("@/ledger/features/timeline/timeline");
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
      <RouterContextProvider router={router}>
        <Timeline events={events} omitted={omitted} />
      </RouterContextProvider>
    )
  );
  return [...container.querySelectorAll("ol > li")].map(
    (row) => row.textContent ?? ""
  );
};

test("the omitted marker sits between the first and second events", async () => {
  const rows = await render(3);
  expect(rows).toHaveLength(4);
  expect(rows[0]).toContain("Event first");
  expect(rows[1]).toBe("3 earlier events not shown");
  expect(rows[2]).toContain("Event second");
});

test("one omitted event reads in the singular", async () => {
  expect((await render(1))[1]).toBe("1 earlier event not shown");
});

test("nothing omitted shows no marker", async () => {
  expect(await render(0)).toHaveLength(3);
});
