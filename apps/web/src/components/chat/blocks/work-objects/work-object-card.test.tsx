import { expect, test } from "bun:test";
import type { WorkObject } from "@avazal/schema/chat/messages/message";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { WorkObjectCard } from "@/components/chat/blocks/work-objects/work-object-card";
import { withDom } from "@/testing/render-hook";

const first = {
  label: "Open",
  tone: "default",
  url: "https://example.com/first",
} as const;
const second = {
  ...first,
  url: "https://example.com/second",
};

test("a focused card action keeps its destination after actions reorder", () =>
  withDom(async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    document.body.append(host);
    const render = (actions: WorkObject["actions"]) =>
      act(() =>
        root.render(
          <WorkObjectCard
            author={{ _tag: "Unknown" }}
            workObject={{
              _tag: "WorkObject",
              actions,
              appId: null,
              fields: [],
              source: null,
              subtitle: null,
              title: "Work object",
              updatedAt: null,
              url: null,
            }}
          />
        )
      );

    try {
      await render([first, second, first]);
      const action = host.querySelector<HTMLAnchorElement>(
        `a[href="${second.url}"]`
      );
      action?.focus();
      expect(document.activeElement).toBe(action);

      await render([second, first, first]);

      expect(document.activeElement?.getAttribute("href")).toBe(second.url);
    } finally {
      await act(() => root.unmount());
    }
  }));
