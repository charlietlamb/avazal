import { afterAll, describe, expect, test } from "bun:test";
import { person } from "@avazal/fixtures/chat-board-builders";
import type { Member } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { installDom } from "@avazal/ui/lib/test-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { API_DIRECTORY_BACKEND } from "@/chat/directory/directory-backend";
import { peopleDirectoryQuery } from "@/chat/directory/directory-queries";
import { usePeople } from "@/chat/directory/use-directory-data";

const { restore, window } = installDom();

afterAll(restore);

const WORKSPACE = ChatWorkspaceId.make("chws_people");
const PEOPLE = 2000;
const RENDERS = 5;

const countedPeople = (reads: { count: number }): readonly Member[] =>
  Array.from({ length: PEOPLE }, (_, index) => {
    const member: Member = {
      workspaceId: WORKSPACE,
      ...person(`U${index}`, `Person ${index}`, "Title"),
    };
    return Object.defineProperty({ ...member }, "name", {
      enumerable: true,
      get: () => {
        reads.count += 1;
        return member.name;
      },
    });
  });

const renderPeople = async (query: string) => {
  const reads = { count: 0 };
  const client = new QueryClient();
  client.setQueryData(
    peopleDirectoryQuery(API_DIRECTORY_BACKEND, WORKSPACE).queryKey,
    countedPeople(reads)
  );
  const shown: number[] = [];
  function Probe() {
    const people = usePeople(query, WORKSPACE).data ?? [];
    shown.push(people.length);
    return null;
  }
  const container = window.document.createElement("div");
  const root = createRoot(container as never);
  await act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>
    )
  );
  const firstRender = reads.count;
  for (let render = 0; render < RENDERS; render += 1) {
    await act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>
      )
    );
  }
  await act(() => root.unmount());
  return { firstRender, rerenders: reads.count - firstRender, shown };
};

describe("usePeople", () => {
  test("lists everyone without scanning names when nothing is typed", async () => {
    const { firstRender, rerenders, shown } = await renderPeople("");
    expect([firstRender, rerenders]).toEqual([0, 0]);
    expect(new Set(shown)).toEqual(new Set([PEOPLE]));
  });

  test("filters once per query, not on every render", async () => {
    const { firstRender, rerenders, shown } = await renderPeople("Person 199");
    expect(firstRender).toBeGreaterThan(0);
    expect(rerenders).toBe(0);
    const [matched] = new Set(shown);
    expect(new Set(shown).size).toBe(1);
    expect(matched).toBeGreaterThan(0);
    expect(matched).toBeLessThan(PEOPLE);
  });
});
