import { afterAll, afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { ChangeRequestId } from "@avazal/schema/change-requests";
import { installDom } from "@avazal/ui/lib/test-dom";
import {
  defaultScheduler,
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act } from "react";
import { changeRequestAccessQuery } from "@/change-requests/change-requests-queries";
import { rememberChangeRequest } from "@/change-requests/recent-change-requests";

const { restore, window } = installDom();
const previousObserver = Object.getOwnPropertyDescriptor(
  globalThis,
  "MutationObserver"
);
Object.defineProperty(globalThis, "MutationObserver", {
  configurable: true,
  value: window.MutationObserver,
});

afterAll(async () => {
  if (previousObserver) {
    Object.defineProperty(globalThis, "MutationObserver", previousObserver);
  } else {
    Reflect.deleteProperty(globalThis, "MutationObserver");
  }
  await restore();
});

beforeEach(() => notifyManager.setScheduler(queueMicrotask));
afterEach(() => notifyManager.setScheduler(defaultScheduler));

const { createRoot } = await import("react-dom/client");
const { ChangeRequestMenu } = await import("./change-request-menu");

const previousUrl = "https://example.com/previous";
const sessionUrl = "https://example.com/progress";
const prompt = "Add a saved views section";

for (const { name, modifier, moveFocus } of [
  { name: "Cmd+Enter", modifier: { metaKey: true }, moveFocus: false },
  { name: "Ctrl+Enter", modifier: { ctrlKey: true }, moveFocus: false },
  {
    name: "Ctrl+Enter while focus moves",
    modifier: { ctrlKey: true },
    moveFocus: true,
  },
]) {
  test(`${name} preserves keyboard focus through submission`, async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const client = new QueryClient();
    client.setQueryData(changeRequestAccessQuery.queryKey, { available: true });
    if (moveFocus) {
      rememberChangeRequest(
        { id: ChangeRequestId.make("creq_previous"), sessionUrl: previousUrl },
        "Earlier request",
        new Date()
      );
    }

    const pending = Promise.withResolvers<Response>();
    const fetch = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(() => pending.promise, {
        preconnect: globalThis.fetch.preconnect,
      })
    );

    try {
      await act(() =>
        root.render(
          <QueryClientProvider client={client}>
            <ChangeRequestMenu />
          </QueryClientProvider>
        )
      );
      await act(() => host.querySelector("button")?.click());
      const textarea = window.document.querySelector("textarea");
      if (!textarea) {
        throw new Error("Missing change request textarea");
      }
      expect(window.document.activeElement === textarea).toBe(true);

      await act(() => {
        Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          "value"
        )?.set?.call(textarea, prompt);
        textarea.dispatchEvent(new window.Event("input", { bubbles: true }));
      });
      await act(() => {
        textarea.dispatchEvent(
          new window.KeyboardEvent("keydown", {
            ...modifier,
            bubbles: true,
            cancelable: true,
            key: "Enter",
          })
        );
      });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(window.document.activeElement === textarea).toBe(true);

      const earlier = document.querySelector<HTMLAnchorElement>(
        `a[href="${previousUrl}"]`
      );
      if (moveFocus) {
        expect(earlier).not.toBeNull();
        await act(() => earlier?.focus());
        expect(document.activeElement === earlier).toBe(true);
      }

      const sent = Promise.withResolvers<void>();
      const unsubscribe = client.getMutationCache().subscribe((event) => {
        if (event.type === "updated" && event.action.type === "success") {
          sent.resolve();
        }
      });
      try {
        await act(async () => {
          pending.resolve(Response.json({ id: "creq_sent", sessionUrl }));
          await sent.promise;
        });
      } finally {
        unsubscribe();
      }
      const progress = document.querySelector(
        `a[href="${sessionUrl}"]:not([title])`
      );
      expect(progress?.textContent).toBe("View progress");
      expect(window.document.querySelector("textarea")).toBeNull();
      expect(document.activeElement === (moveFocus ? earlier : progress)).toBe(
        true
      );
    } finally {
      await act(() => root.unmount());
      host.remove();
      client.clear();
      fetch.mockRestore();
    }
  });
}
