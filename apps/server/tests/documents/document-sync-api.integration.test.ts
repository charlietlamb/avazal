import { expect } from "bun:test";
import { ingestPayloads } from "@avazal/chat-sync/repositories/ingest-payload";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { CanvasChanges } from "@avazal/chat-sync/services/surfaces/canvas-changes";
import { Database } from "@avazal/db/client";
import {
  account,
  chatAccount,
  chatMembership,
  chatRateBudget,
  documentAccessConfirmation,
  documentBinding,
} from "@avazal/db/schema";
import { ExternalId } from "@avazal/schema/chat/ids";
import { DocumentNodes } from "@avazal/schema/documents/api";
import { Document } from "@avazal/schema/documents/documents";
import { DocumentOperation } from "@avazal/schema/documents/sync";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { CanvasChangesLive } from "../../src/adapters/canvas-changes";
import { ApiHarness, apiClient } from "../api-client";
import { SLACK } from "../chat/chat-write-harness";
import { openStream } from "../chat/realtime/chat-stream";
import { signUpWithSession } from "../worker/worker-harness";
import { documentFixture } from "./document-feature-harness";

process.env.DOCUMENT_ACCESS_FRESH_SECONDS = "0";

it.live(ApiHarness, 120_000)("Slack document HTTP integration", (it) => {
  it.effect(
    "imports, refreshes, publishes and preserves newer typing with real provider readback",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-roundtrip");
        yield* f.editRemote("Remote edit 東京");
        const refreshed = yield* f.call(`${f.path}/refresh`, {
          method: "POST",
        });
        expect(refreshed.status).toBe(200);
        const imported = yield* Schema.decodeUnknown(Document)(refreshed.body);
        expect(imported.markdown).toBe("Remote edit 東京");
        const drafted = yield* f.draft(imported, "Published from Avazal");
        const publishing = yield* f.publish(1, "roundtrip");
        expect(publishing.status).toBe(200);
        const op = yield* Schema.decodeUnknown(DocumentOperation)(
          publishing.body
        );
        yield* f.draft(drafted, "Typing continued while publishing");
        yield* f.process(op);
        expect((yield* f.operation(op.id)).state).toBe("verified");
        expect(yield* f.readRemote).toBe("Published from Avazal");
        const after = yield* f.read();
        expect(after.markdown).toBe("Published from Avazal");
        expect(after.draft?.markdown).toBe("Typing continued while publishing");
        expect(after.draft?.generation).toBe(2);
        const retried = yield* f.publish(1, "roundtrip");
        expect(
          (yield* Schema.decodeUnknown(DocumentOperation)(retried.body)).id
        ).toBe(op.id);
        expect(
          (yield* f.fake.requests()).filter(
            (request) =>
              request.method === "canvases.edit" &&
              request.params.canvas_id === f.fileId
          )
        ).toHaveLength(2);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a Slack file_change refreshes the canvas and tells open clients who edited it",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-event");
        yield* f.fake.setAutoEvents(false);
        const stream = yield* openStream(
          "/v1/chat/events",
          f.session.jar.header()
        );
        expect(yield* stream.next).toBe(": connected\nretry: 3000");
        yield* f.editRemote("Edited in Slack");
        const deliveryId = "Ev0CANVASCHANGE";
        const envelope = {
          type: "event_callback",
          team_id: "T0FAKE",
          event_id: deliveryId,
          event_time: 1_793_800_000,
          event: {
            type: "file_change",
            file_id: f.fileId,
            user_id: "U0CBEDITOR",
            file: { id: f.fileId },
            event_ts: "1793800000.000100",
          },
        };
        const sealedPayload = yield* (yield* ingestPayloads).seal(
          { workspaceId: f.workspaceId, deliveryId },
          JSON.stringify(envelope)
        );
        const sync = yield* ChatSync;
        yield* sync.handle({
          _tag: "ChatIngest",
          workspaceId: f.workspaceId,
          provider: "slack",
          deliveryId,
          sealedPayload,
        });
        yield* sync
          .handle({
            _tag: "ChatFollowUps",
            workspaceId: f.workspaceId,
            followUps: [
              {
                _tag: "FetchFile",
                fileId: ExternalId.make(f.fileId),
                editorId: ExternalId.make("U0CBEDITOR"),
              },
            ],
          })
          .pipe(Effect.provide(CanvasChangesLive));
        expect((yield* f.read()).markdown).toBe("Edited in Slack");
        let frame = yield* stream.next;
        while (frame !== "" && !frame.startsWith("event: canvas")) {
          frame = yield* stream.next;
        }
        expect(frame).toBe(
          `event: canvas\ndata: ${JSON.stringify({
            workspaceId: f.workspaceId,
            fileId: f.fileId,
            memberId: "U0CBEDITOR",
          })}`
        );
      }).pipe(Effect.scoped)
  );

  it.effect("brings a Slack edit in as soon as Slack says it changed", () =>
    Effect.gen(function* () {
      const f = yield* documentFixture("document-live");
      yield* f.editRemote("Edited in Slack");
      const canvases = yield* CanvasChanges.pipe(
        Effect.provide(CanvasChangesLive)
      );
      yield* canvases.changed({
        workspaceId: f.workspaceId,
        organizationId: f.organizationId,
        fileId: ExternalId.make(f.fileId),
        editorId: ExternalId.make("U0CBEDITOR"),
      });
      expect((yield* f.read()).markdown).toBe("Edited in Slack");
    }).pipe(Effect.scoped)
  );

  it.effect(
    "merges a Slack edit that lands while an Avazal write is queued",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-live-queued");
        yield* f.editRemote("One\n\nTwo");
        const base = yield* Schema.decodeUnknown(Document)(
          (yield* f.call(`${f.path}/refresh`, { method: "POST" })).body
        );
        yield* f.draft(base, "One from Avazal\n\nTwo");
        const posted = yield* f.publish(1, "queued");
        const op = yield* Schema.decodeUnknown(DocumentOperation)(posted.body);
        yield* f.editRemote("One\n\nTwo from Slack");
        const canvases = yield* CanvasChanges.pipe(
          Effect.provide(CanvasChangesLive)
        );
        yield* canvases.changed({
          workspaceId: f.workspaceId,
          organizationId: f.organizationId,
          fileId: ExternalId.make(f.fileId),
          editorId: undefined,
        });
        expect((yield* f.read()).draft?.markdown).toBe(
          "One from Avazal\n\nTwo"
        );
        yield* f.process(op);
        expect((yield* f.operation(op.id)).state).toBe("verified");
        expect((yield* f.read()).markdown).toBe(
          "One from Avazal\n\nTwo from Slack"
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "merges a Slack edit to another paragraph without keeping a replaced version",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-merge");
        yield* f.editRemote("One\n\nTwo\n\nThree");
        const base = yield* Schema.decodeUnknown(Document)(
          (yield* f.call(`${f.path}/refresh`, { method: "POST" })).body
        );
        yield* f.draft(base, "One from Avazal\n\nTwo\n\nThree");
        const posted = yield* f.publish(1, "merge");
        const op = yield* Schema.decodeUnknown(DocumentOperation)(posted.body);
        yield* f.editRemote("One\n\nTwo\n\nThree from Slack");
        yield* f.process(op);
        const settled = yield* f.operation(op.id);
        expect(settled.state).toBe("verified");
        expect(settled.replacedRevisionId ?? null).toBeNull();
        expect(yield* f.readRemote).toBe(
          "One from Avazal\n\nTwo\n\nThree from Slack"
        );
        const after = yield* f.read();
        expect(after.markdown).toBe(
          "One from Avazal\n\nTwo\n\nThree from Slack"
        );
        expect(after.draft).toBeNull();
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a later Avazal edit wins a clash and keeps Slack's version in history",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-conflict");
        yield* f.editRemote("One\n\nTwo");
        const base = yield* Schema.decodeUnknown(Document)(
          (yield* f.call(`${f.path}/refresh`, { method: "POST" })).body
        );
        yield* f.draft(base, "One from Avazal\n\nTwo from Avazal");
        const posted = yield* f.publish(1, "conflict");
        const op = yield* Schema.decodeUnknown(DocumentOperation)(posted.body);
        yield* f.editRemote("One\n\nTwo from Slack");
        yield* f.process(op);
        const settled = yield* f.operation(op.id);
        expect(settled.state).toBe("verified");
        expect(yield* f.readRemote).toBe("One from Avazal\n\nTwo from Avazal");
        const replaced = yield* f.call(
          `${f.path}/revisions/${settled.replacedRevisionId}`
        );
        expect(replaced.status).toBe(200);
        expect(JSON.stringify(replaced.body)).toContain(
          "One from Avazal\\n\\nTwo from Slack"
        );
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a whole-canvas change in Slack still pauses an append-only write",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-append-conflict");
        yield* f.draft(f.document, "Our edit");
        const posted = yield* f.publish(1, "append-conflict", "append-only");
        const op = yield* Schema.decodeUnknown(DocumentOperation)(posted.body);
        yield* f.editRemote("Their edit");
        yield* f.process(op);
        expect((yield* f.operation(op.id)).state).toBe("conflict");
        expect(yield* f.readRemote).toBe("Their edit");
        expect((yield* f.read()).draft?.markdown).toBe("Our edit");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "recovers an applied write with a lost response without resending it",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-unknown", true);
        yield* f.draft(f.document, "Initial\n\nOnly once");
        const posted = yield* f.publish(1, "unknown", "replace-document");
        const op = yield* Schema.decodeUnknown(DocumentOperation)(posted.body);
        yield* f.process(op);
        expect((yield* f.operation(op.id)).state).toBe("unknown");
        expect(yield* f.readRemote).toBe("Initial\n\nOnly once");
        yield* f.process(op);
        expect((yield* f.operation(op.id)).state).toBe("verified");
        expect((yield* f.read()).draft).toBeNull();
        expect(
          (yield* f.fake.requests()).filter(
            (request) =>
              request.method === "canvases.edit" &&
              request.params.canvas_id === f.fileId
          )
        ).toHaveLength(1);
      }).pipe(Effect.scoped)
  );

  it.effect("keeps uncertain appends blocked without replaying them", () =>
    Effect.gen(function* () {
      const f = yield* documentFixture("document-append-unknown", true);
      yield* f.draft(f.document, "Initial\n\nOnly once");
      const posted = yield* f.publish(1, "append-unknown", "append-only");
      const op = yield* Schema.decodeUnknown(DocumentOperation)(posted.body);
      yield* f.process(op);
      yield* f.process(op);
      expect((yield* f.operation(op.id)).state).toBe("unknown");
      expect(yield* f.readRemote).toBe("Initial\n\nOnly once");
      expect((yield* f.read()).draft?.markdown).toBe("Initial\n\nOnly once");
      expect(
        (yield* f.fake.requests()).filter(
          (request) =>
            request.method === "canvases.edit" &&
            request.params.canvas_id === f.fileId
        )
      ).toHaveLength(1);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "fails a definitively rejected edit without locking future publishing",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-read-only", false, true);
        yield* f.draft(f.document, "Must stay private");
        const posted = yield* f.publish(1, "read-only");
        const op = yield* Schema.decodeUnknown(DocumentOperation)(posted.body);
        yield* f.process(op);
        expect((yield* f.operation(op.id)).state).toBe("failed");
        expect(yield* f.readRemote).toBe("Initial");
        expect((yield* f.read()).draft?.markdown).toBe("Must stay private");
        const retry = yield* f.publish(1, "read-only-second-attempt");
        const next = yield* Schema.decodeUnknown(DocumentOperation)(retry.body);
        yield* f.process(next);
        expect((yield* f.operation(next.id)).state).toBe("failed");
        expect(
          (yield* f.fake.requests()).filter(
            (request) =>
              request.method === "canvases.edit" &&
              request.params.canvas_id === f.fileId
          )
        ).toHaveLength(2);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "denies foreign tenants and publishing without current write scope",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-scopes");
        const foreign = yield* apiClient(
          yield* signUpWithSession("document-foreign")
        );
        expect((yield* foreign(f.path)).status).toBe(404);
        expect(
          (yield* foreign(`${f.path}/refresh`, { method: "POST" })).status
        ).toBe(404);
        yield* f.draft(f.document, "Must not write");
        const db = yield* Database;
        const [auth] = yield* Effect.promise(() =>
          db
            .select({ id: account.id })
            .from(account)
            .innerJoin(chatAccount, eq(chatAccount.authAccountId, account.id))
            .where(eq(chatAccount.workspaceId, f.workspaceId))
        );
        if (!auth) {
          return yield* Effect.die("missing test connection");
        }
        yield* Effect.promise(() =>
          db
            .update(account)
            .set({ scope: "canvases:read" })
            .where(eq(account.id, auth.id))
        );
        expect((yield* f.publish(1, "scope-denied")).status).toBe(422);
        expect((yield* f.read()).source?.canWrite).toBe(false);
        expect(yield* f.readRemote).toBe("Initial");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "reopens a canvas when Avazal's channel membership is stale but Slack still allows it",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-stale-membership");
        yield* f.draft(f.document, "Unsaved local edit");
        const general = f.conversationOf(SLACK.general);
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(chatMembership)
            .set({ leftAt: new Date() })
            .where(eq(chatMembership.conversationId, general))
        );
        const reopened = yield* f.call("/v1/documents/slack/connect", {
          method: "POST",
          body: JSON.stringify({ conversationId: general, fileId: f.fileId }),
        });
        expect(reopened.status).toBe(200);
        const document = yield* Schema.decodeUnknown(Document)(reopened.body);
        expect(document.node.id).toBe(f.document.node.id);
        expect(document.draft?.markdown).toBe("Unsaved local edit");
        expect((yield* f.call(f.path)).status).toBe(200);
        const foreign = yield* apiClient(
          yield* signUpWithSession("document-stale-foreign")
        );
        const outsider = yield* foreign("/v1/documents/slack/connect", {
          method: "POST",
          body: JSON.stringify({ conversationId: general, fileId: f.fileId }),
        });
        expect(outsider.status).toBe(404);
        yield* f.fake.revoke(f.memberId);
        const revoked = yield* f.call("/v1/documents/slack/connect", {
          method: "POST",
          body: JSON.stringify({ conversationId: general, fileId: f.fileId }),
        });
        expect(revoked.status).toBe(404);
      }).pipe(Effect.scoped)
  );

  it.effect("lists a connected canvas under its Slack channel", () =>
    Effect.gen(function* () {
      const f = yield* documentFixture("document-channel");
      const listed = yield* f.call("/v1/documents");
      expect(listed.status).toBe(200);
      const { nodes } = yield* Schema.decodeUnknown(DocumentNodes)(listed.body);
      expect(nodes.map((node) => [node.id, node.source])).toEqual([
        [
          f.document.node.id,
          {
            provider: "slack",
            conversationId: f.conversationOf(SLACK.general),
            channel: { name: "general", kind: "channel" },
          },
        ],
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a rate-limited Slack keeps listing a canvas confirmed earlier",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-busy");
        const listedIds = Effect.gen(function* () {
          const listed = yield* f.call("/v1/documents");
          expect(listed.status).toBe(200);
          const { nodes } = yield* Schema.decodeUnknown(DocumentNodes)(
            listed.body
          );
          return nodes.map((node) => node.id);
        });
        expect(yield* listedIds).toEqual([f.document.node.id]);
        const db = yield* Database;
        const [binding] = yield* Effect.promise(() =>
          db
            .select()
            .from(documentBinding)
            .where(eq(documentBinding.documentId, f.document.node.id))
        );
        const confirmations = yield* Effect.promise(() =>
          db
            .select()
            .from(documentAccessConfirmation)
            .where(
              eq(
                documentAccessConfirmation.remoteObjectId,
                binding?.remoteObjectId ?? ""
              )
            )
        );
        expect(confirmations).toHaveLength(1);
        const exhausted = {
          provider: "slack",
          workspaceExternalId: binding?.remoteWorkspaceId ?? "",
          bucket: "tier4:files.info",
          nextAt: new Date(Date.now() + 60 * 60_000),
        };
        yield* Effect.promise(() =>
          db
            .insert(chatRateBudget)
            .values(exhausted)
            .onConflictDoUpdate({
              target: [
                chatRateBudget.provider,
                chatRateBudget.workspaceExternalId,
                chatRateBudget.bucket,
              ],
              set: { nextAt: exhausted.nextAt },
            })
        );
        const listedWhileBusy = yield* listedIds.pipe(
          Effect.ensuring(
            Effect.promise(() =>
              db
                .update(chatRateBudget)
                .set({ nextAt: new Date() })
                .where(eq(chatRateBudget.bucket, exhausted.bucket))
            )
          )
        );
        expect(listedWhileBusy).toEqual([f.document.node.id]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "revoking source access hides cached content, history and file names",
    () =>
      Effect.gen(function* () {
        const f = yield* documentFixture("document-revoked");
        yield* f.fake.revoke(f.memberId);
        expect((yield* f.call(f.path)).status).toBe(404);
        expect((yield* f.call(`${f.path}/history`)).status).toBe(404);
        const listed = yield* f.call("/v1/documents");
        expect(listed.status).toBe(200);
        expect(listed.body.nodes).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
