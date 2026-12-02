import { expect, spyOn, test } from "bun:test";
import {
  type Document,
  DocumentId,
  DocumentOperationId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import type { DocumentOperation } from "@avazal/schema/documents/sync";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { documentKeys } from "@/documents/api/documents-queries";
import { useCanvasSync } from "@/documents/canvas/live/use-canvas-sync";
import { renderHook, withDom } from "@/testing/render-hook";

test("verified canvas publish refreshes Files and only its own History", () =>
  withDom(async () => {
    const id = DocumentId.make("doc_canvas");
    const base = DocumentRevisionId.make("drev_base");
    const revision = DocumentRevisionId.make("drev_edit");
    const current: Document = {
      node: {
        id,
        parentId: null,
        name: "Canvas",
        kind: "file",
        revisionId: base,
        version: 1,
        updatedAt: "2026-01-01",
      },
      markdown: "Before",
      draft: {
        revisionId: revision,
        baseRevisionId: base,
        generation: 1,
        markdown: "After",
      },
      source: { provider: "slack", remoteId: "F1", url: null, canWrite: true },
    };
    const published: Document = {
      ...current,
      markdown: "After",
      draft: null,
      node: { ...current.node, revisionId: revision, version: 2 },
    };
    const queued: DocumentOperation = {
      id: DocumentOperationId.make("dop_canvas"),
      documentId: id,
      state: "queued",
      nextStep: 0,
      revisionId: revision,
      updatedAt: "2026-01-01",
    };
    const history = documentKeys.history(id);
    const otherHistory = documentKeys.history(DocumentId.make("doc_other"));
    const files = documentKeys.list();
    const client = new QueryClient();
    client.setQueryData(history, []);
    client.setQueryData(otherHistory, []);
    client.setQueryData(files, [current.node]);

    let operation = queued;
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(
        (input: RequestInfo | URL) =>
          Promise.resolve(
            Response.json(
              String(input).endsWith("/refresh") ? published : operation
            )
          ),
        { preconnect: fetch.preconnect }
      )
    );
    const rendered = await renderHook(
      () => useCanvasSync(current, true),
      (children) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      )
    );
    try {
      await act(async () => {
        rendered.current().retry();
        await Bun.sleep(0);
      });
      await rendered.rerender();
      expect(rendered.current().operation?.state).toBe("queued");
      expect(client.getQueryState(history)?.isInvalidated).toBe(false);
      expect(client.getQueryState(files)?.isInvalidated).toBe(false);

      operation = { ...queued, state: "verified" };
      await act(async () => {
        await client.refetchQueries({
          queryKey: documentKeys.operation(id, queued.id),
        });
        await Bun.sleep(0);
      });
      await rendered.rerender();
      await act(async () => {
        await Bun.sleep(0);
      });
      expect(client.getQueryData(documentKeys.detail(id))).toEqual(published);
      expect(client.getQueryState(history)?.isInvalidated).toBe(true);
      expect(client.getQueryState(files)?.isInvalidated).toBe(true);
      expect(client.getQueryState(otherHistory)?.isInvalidated).toBe(false);
    } finally {
      await rendered.unmount();
      client.clear();
      fetchSpy.mockRestore();
    }
  }));
