import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { ChatChange } from "../../src/domain/changes";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "../../src/repositories/accounts/chat-accounts";
import { ChatStore, ChatStoreLive } from "../../src/repositories/chat-store";

const Live = Layer.mergeAll(ChatStoreLive, ChatAccountsLive).pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const PHOTO = ExternalId.make("F0PHOTO");
const FRESH = ExternalId.make("F0FRESH");

const upserted = (file: ChatFile): ChatChange => ({
  _tag: "FileUpserted",
  file,
  source: { url: null, thumbUrl: null },
});

const stub = (id: ExternalId): ChatChange =>
  upserted({
    id,
    name: id,
    title: null,
    mimeType: null,
    fileType: null,
    mode: "hosted",
    size: null,
    imageSize: null,
    preview: null,
    durationMs: null,
    access: "check",
    deletedAt: null,
  });

it.live(Live)("file stubs", (it) => {
  it.effect(
    "a check_file_info stub keeps an uploaded image's details and still adds unknown files",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedOrganization("file-stubs");
        const workspaceId = yield* (yield* ChatAccounts).upsertWorkspace({
          organizationId: owner.organizationId,
          provider: "sandbox",
          externalId: ExternalId.make("T0FILESTUBS"),
          name: "file-stubs",
          domain: null,
          iconUrl: null,
          ownAppId: null,
          plan: null,
          status: "live",
        });
        const store = yield* ChatStore;
        yield* store.apply(workspaceId, [
          upserted({
            id: PHOTO,
            name: "photo.png",
            title: "photo.png",
            mimeType: "image/png",
            fileType: "png",
            mode: "hosted",
            size: 4096,
            imageSize: { width: 800, height: 600 },
            preview: null,
            durationMs: null,
            access: "ok",
            deletedAt: null,
          }),
        ]);
        yield* store.apply(workspaceId, [stub(PHOTO), stub(FRESH)]);
        const db = yield* Database;
        const raw = yield* Effect.promise(() =>
          db.execute(
            sql`SELECT external_id, mime_type, size, width, access FROM chat_files WHERE workspace_id = ${workspaceId} ORDER BY external_id`
          )
        );
        expect(raw.rows).toEqual([
          {
            external_id: FRESH,
            mime_type: null,
            size: null,
            width: null,
            access: "check",
          },
          {
            external_id: PHOTO,
            mime_type: "image/png",
            size: 4096,
            width: 800,
            access: "ok",
          },
        ]);
      })
  );
});
