import { expect } from "bun:test";
import { Document, FileNode } from "@avazal/schema/documents/documents";
import { it } from "@avazal/testing/effect-test";
import { Effect, Schema } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { signUpWithSession } from "../worker/worker-harness";

it.live(ApiHarness, 60_000)("documents API", (it) => {
  it.effect("resolves a document link for its organization only", () =>
    Effect.gen(function* () {
      const request = yield* apiClient(
        yield* signUpWithSession("document-refs")
      );
      const created = yield* request("/v1/documents", {
        method: "POST",
        body: JSON.stringify({
          parentId: null,
          kind: "file",
          name: "Launch plan.md",
          markdown: "# Launch\n",
        }),
      });
      const node = yield* Schema.decodeUnknown(FileNode)(created.body);
      const body = JSON.stringify({
        urls: [`https://www.avazal.com/files?document=${node.id}`],
      });
      const resolved = yield* request("/v1/refs/resolve", {
        method: "POST",
        body,
      });
      expect(Object.values(resolved.body)).toEqual([
        {
          _tag: "Document",
          id: node.id,
          url: `https://www.avazal.com/o/${node.id}`,
          title: "Launch plan.md",
          source: "avazal",
        },
      ]);
      const stranger = yield* apiClient(
        yield* signUpWithSession("document-refs-stranger")
      );
      const leaked = yield* stranger("/v1/refs/resolve", {
        method: "POST",
        body,
      });
      expect(leaked.body).toEqual({});
      const searched = yield* request("/v1/refs/search?q=launch%20pl");
      expect(searched.body.map(({ id }: { id: string }) => id)).toEqual([
        node.id,
      ]);
      expect((yield* stranger("/v1/refs/search?q=launch")).body).toEqual([]);
    }).pipe(Effect.scoped)
  );
  it.effect("persists Markdown, rejects stale saves and isolates tenants", () =>
    Effect.gen(function* () {
      const session = yield* signUpWithSession("document-owner");
      const request = yield* apiClient(session);
      const created = yield* request("/v1/documents", {
        method: "POST",
        body: JSON.stringify({
          parentId: null,
          kind: "file",
          name: "QA.md",
          markdown: "# Exact source\n\n- [ ] Preserve me\n",
        }),
      });
      expect(created.status).toBe(201);
      const node = yield* Schema.decodeUnknown(FileNode)(created.body);
      const loaded = yield* request(`/v1/documents/${node.id}`);
      expect(loaded.status).toBe(200);
      const document = yield* Schema.decodeUnknown(Document)(loaded.body);
      expect(document.markdown).toBe("# Exact source\n\n- [ ] Preserve me\n");
      const save = {
        method: "PUT",
        body: JSON.stringify({
          expectedRevisionId: node.revisionId,
          markdown: "# Updated\n\nUnicode café 🦫\n",
        }),
      };
      const saved = yield* request(`/v1/documents/${node.id}/content`, save);
      expect(saved.status).toBe(200);
      expect((yield* Schema.decodeUnknown(Document)(saved.body)).markdown).toBe(
        "# Updated\n\nUnicode café 🦫\n"
      );
      const stale = yield* request(`/v1/documents/${node.id}/content`, save);
      expect(stale.status).toBe(409);
      const other = yield* signUpWithSession("document-stranger");
      const foreign = yield* (yield* apiClient(other))(
        `/v1/documents/${node.id}`
      );
      expect(foreign.status).toBe(404);
      const history = yield* request(`/v1/documents/${node.id}/history`);
      expect(history.status).toBe(200);
      expect(history.body.revisions).toHaveLength(2);
    }).pipe(Effect.scoped)
  );
});
