import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import {
  type Document,
  DocumentId,
  DocumentOperationId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import type { DocumentOperation } from "@avazal/schema/documents/sync";
import {
  defaultScheduler,
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act } from "react";
import { documentKeys } from "@/documents/api/documents-queries";
import { useCanvasSync } from "@/documents/canvas/live/use-canvas-sync";
import { renderHook, withDom } from "@/testing/render-hook";

beforeEach(() => notifyManager.setScheduler(queueMicrotask));
afterEach(() => notifyManager.setScheduler(defaultScheduler));

test.each([
  { state: "verified", readbackFails: false },
  { state: "conflict", readbackFails: false },
  { state: "verified", readbackFails: true },
] as const)("terminal canvas publish refreshes Files and its own History (%j)", ({
  state,
  readbackFails,
}) =>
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
    const refreshed: Document = {
      ...current,
      markdown: state === "verified" ? "After" : "Remote change",
      draft: state === "verified" ? null : current.draft,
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
    const detail = documentKeys.detail(id);
    client.setQueryData(detail, current);
    client.setQueryData(history, []);
    client.setQueryData(otherHistory, []);
    client.setQueryData(files, [current.node]);

    let operation = queued;
    const readback = () =>
      readbackFails
        ? Response.json({}, { status: 503 })
        : Response.json(refreshed);
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(
        (input: RequestInfo | URL) =>
          Promise.resolve(
            String(input).endsWith("/refresh")
              ? readback()
              : Response.json(operation)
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
      await act(() => {
        rendered.current().retry();
        return Promise.resolve();
      });
      expect(rendered.current().operation?.state).toBe("queued");
      expect(client.getQueryState(history)?.isInvalidated).toBe(false);
      expect(client.getQueryState(files)?.isInvalidated).toBe(false);

      operation = { ...queued, state };
      await act(async () => {
        await client.refetchQueries({
          queryKey: documentKeys.operation(id, queued.id),
        });
      });
      expect(rendered.current().operation?.state).toBe(state);
      expect(rendered.current().pending).toBe(false);
      expect(rendered.current().failed).toBe(readbackFails);
      expect(client.getQueryData(detail)).toEqual(
        readbackFails ? current : refreshed
      );
      expect(client.getQueryState(history)?.isInvalidated).toBe(true);
      expect(client.getQueryState(files)?.isInvalidated).toBe(true);
      expect(client.getQueryState(otherHistory)?.isInvalidated).toBe(false);
    } finally {
      await rendered.unmount();
      client.clear();
      fetchSpy.mockRestore();
    }
  }));
