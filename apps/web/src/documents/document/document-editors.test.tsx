import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { act, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { RichDocumentEditor } from "@/documents/document/document-editors";
import { loadRichEditor } from "@/documents/editor/editor-preload";
import { withDom } from "@/testing/render-hook";

const value = "---\ntitle: Example\n---\n\n# Example";
const noChange = () => undefined;

test("the lazy rich editor keeps its mounted surface on the warm path", () =>
  withDom(async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const client = new QueryClient();
    const router = createRouter({
      routeTree: createRootRoute(),
      history: createMemoryHistory(),
    });
    await router.load();
    const render = (onChange: (markdown: string) => void) =>
      root.render(
        <RouterContextProvider router={router}>
          <QueryClientProvider client={client}>
            <Suspense fallback="Loading">
              <RichDocumentEditor onChange={onChange} value={value} />
            </Suspense>
          </QueryClientProvider>
        </RouterContextProvider>
      );
    try {
      await act(() => render(noChange));
      await act(async () => {
        await loadRichEditor();
      });
      const mounted = host.querySelector('[role="status"]');
      expect(mounted?.textContent).toContain("frontmatter");
      await act(() => render(() => undefined));
      expect(host.querySelector('[role="status"]')).toBe(mounted);

      await act(() => root.render(null));
      await act(() => render(noChange));
      expect(host.querySelector('[role="status"]')).not.toBeNull();
    } finally {
      await act(() => root.unmount());
    }
  }));
