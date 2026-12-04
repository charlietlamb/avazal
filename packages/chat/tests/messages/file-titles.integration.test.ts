import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import type { ChatChange } from "../../src/domain/changes";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "../../src/repositories/accounts/chat-accounts";
import { ChatStore, ChatStoreLive } from "../../src/repositories/chat-store";
import {
  ChatSurfaceReads,
  ChatSurfaceReadsLive,
} from "../../src/repositories/surfaces/surfaces";

const Live = Layer.mergeAll(
  ChatStoreLive,
  ChatAccountsLive,
  ChatSurfaceReadsLive
).pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const x = (value: string) => ExternalId.make(value);
const PLAN = x("F0PLAN");
const NAMED = x("F0NAMED");
const BARE = x("F0BARE");
const GONE = x("F0GONE");
const NEVER = x("F0NEVER");

const canvas = (
  id: ExternalId,
  name: string,
  title: string | null,
  deletedAt: Date | null = null
): ChatChange => ({
  _tag: "FileUpserted",
  file: {
    id,
    name,
    title,
    mimeType: "application/vnd.slack-docs",
    fileType: "quip",
    mode: "canvas",
    size: null,
    imageSize: null,
    access: "ok",
    deletedAt,
  },
  source: { url: null, thumbUrl: null },
});

it.live(Live)("file titles", (it) => {
  it.effect(
    "reads saved canvas titles, sealed at rest, skipping gone and bare ones",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedOrganization("file-titles");
        const workspaceId = yield* (yield* ChatAccounts).upsertWorkspace({
          organizationId: owner.organizationId,
          provider: "sandbox",
          externalId: x("T0FILETITLES"),
          name: "file-titles",
          domain: null,
          iconUrl: null,
          ownAppId: null,
          plan: null,
          status: "live",
        });
        yield* (yield* ChatStore).apply(workspaceId, [
          canvas(PLAN, "plan.canvas", "Planning"),
          canvas(NAMED, "Sales tooling", null),
          canvas(BARE, BARE, null),
          canvas(GONE, "Old", "Old", new Date(0)),
        ]);
        const titles = yield* (yield* ChatSurfaceReads).fileTitles(
          workspaceId,
          [PLAN, NAMED, BARE, GONE, NEVER]
        );
        expect(Object.fromEntries(titles)).toEqual({
          [PLAN]: "Planning",
          [NAMED]: "Sales tooling",
        });
        const db = yield* Database;
        const raw = yield* Effect.promise(() =>
          db.execute(
            sql`SELECT title FROM chat_files WHERE workspace_id = ${workspaceId} AND external_id = ${PLAN}`
          )
        );
        expect(JSON.stringify(raw.rows)).not.toContain("Planning");
      })
  );
});
