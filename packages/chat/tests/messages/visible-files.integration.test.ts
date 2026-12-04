import { expect } from "bun:test";
import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { DatabaseActivity } from "@avazal/db-client/database-activity";
import type { DatabaseConfig } from "@avazal/db-client/database-config";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { Context, Effect, Layer } from "effect";
import type { ChatChange } from "../../src/domain/changes";
import { ChatAccountsLive } from "../../src/repositories/accounts/chat-accounts";
import { ChatStoreLive } from "../../src/repositories/chat-store";
import { viewerIn } from "../../src/repositories/db/viewer";
import {
  MemberNames,
  MemberNamesLive,
} from "../../src/repositories/members/member-names";
import {
  WorkspaceOrgs,
  WorkspaceOrgsLive,
} from "../../src/repositories/members/workspace-orgs";
import {
  ChatSurfaceReads,
  ChatSurfaceReadsLive,
} from "../../src/repositories/surfaces/surfaces";
import {
  conversation,
  joined,
  MAYA,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "../chat-fixtures";

const Live = Layer.mergeAll(
  ChatStoreLive,
  ChatAccountsLive,
  ChatSurfaceReadsLive,
  MemberNamesLive,
  WorkspaceOrgsLive
).pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

const CHANNEL = x("C0FILES");

const file = (
  id: string,
  mode: "canvas" | "hosted" | "list",
  mimeType: string
): ChatChange => ({
  _tag: "FileUpserted",
  file: {
    id: x(id),
    name: `${id.toLowerCase()}.bin`,
    title: null,
    mimeType,
    fileType: null,
    mode,
    size: Number(id.slice(1)),
    imageSize: null,
    access: "ok",
    deletedAt: null,
  },
  source: { url: null, thumbUrl: null },
});

const shared = (at: number, fileId: string) =>
  upsert(message(String(at), "here", { fileIds: [x(fileId)] }), CHANNEL);

const member = (name: string, deleted = false): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId: MAYA,
    orgExternalId: null,
    kind: "person",
    name,
    displayName: null,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted,
    guest: false,
    admin: false,
  },
});

const org = (name: string): ChatChange => ({
  _tag: "OrgUpserted",
  org: {
    externalId: x("E0ORG"),
    name,
    domain: null,
    iconUrl: null,
    isHome: false,
  },
});

const otherInstance = Effect.flatMap(
  Effect.context<Database | DatabaseActivity | DatabaseConfig | SealedTables>(),
  (context) =>
    Layer.build(
      Layer.merge(MemberNamesLive, WorkspaceOrgsLive).pipe(
        Layer.provide(Layer.succeedContext(context))
      )
    )
);

const eventually = (
  read: Effect.Effect<readonly string[]>,
  expected: readonly string[]
) =>
  Effect.delay(read, "50 millis").pipe(
    Effect.repeat({
      until: (rows) => JSON.stringify(rows) === JSON.stringify(expected),
    }),
    Effect.timeoutTo({
      duration: "3 seconds",
      onSuccess: (rows) => rows,
      onTimeout: () => ["timed out"],
    })
  );

const ids = (
  entries: readonly { readonly file: { readonly id: ExternalId } }[]
) => entries.map((entry) => entry.file.id);

it.live(Live)("visible files", (it) => {
  it.effect(
    "ranks recent files before loading them and lists only canvases and lists",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const space = yield* setUpWorkspace("visible-files");
        yield* space.apply([
          conversation(CHANNEL),
          joined(CHANNEL),
          file("F1", "hosted", "image/png"),
          file("F2", "canvas", "application/vnd.slack-docs"),
          file("F3", "hosted", "application/pdf"),
          file("F4", "list", "application/vnd.slack-list"),
          file("F5", "hosted", "image/jpeg"),
          shared(10, "F1"),
          shared(20, "F2"),
          shared(30, "F3"),
          shared(40, "F4"),
          shared(50, "F5"),
          shared(60, "F1"),
        ]);
        const viewer = yield* Effect.promise(() =>
          viewerIn(db, space.owner, space.workspaceId)
        );
        if (viewer === undefined) {
          return yield* Effect.dieMessage("Missing viewer");
        }
        const surfaces = yield* ChatSurfaceReads;
        const recent = yield* surfaces.files(viewer, {
          kind: "all",
          sort: "recent",
        });
        expect(ids(recent.files)).toEqual(
          ["F1", "F5", "F4", "F3", "F2"].map(x)
        );
        expect(recent.files[0]?.sharedAt).toEqual(new Date(60_000));
        const images = yield* surfaces.files(viewer, {
          kind: "images",
          sort: "recent",
        });
        expect(ids(images.files)).toEqual(["F1", "F5"].map(x));
        const bySize = yield* surfaces.files(viewer, {
          kind: "all",
          sort: "size",
        });
        expect(ids(bySize.files)).toEqual(
          ["F5", "F4", "F3", "F2", "F1"].map(x)
        );
        const canvases = yield* surfaces.canvases(viewer);
        expect(
          canvases.canvases.map((entry) => entry.fileId).toSorted()
        ).toEqual(["F2", "F4"].map(x));
      })
  );

  it.effect("patches cached member names and orgs from chat changes", () =>
    Effect.gen(function* () {
      const space = yield* setUpWorkspace("workspace-caches");
      yield* space.apply([member("Maya Chen"), org("Acme")]);
      const names = yield* MemberNames;
      const orgs = yield* WorkspaceOrgs;
      expect(yield* names.of(space.workspaceId)).toEqual([
        { externalId: MAYA, name: "Maya Chen", displayName: null },
      ]);
      expect(
        (yield* orgs.of(space.workspaceId)).map((row) => row.name)
      ).toEqual(["Acme"]);
      yield* space.apply([member("Maya Lopez"), org("Acme Corp")]);
      expect(yield* names.of(space.workspaceId)).toEqual([
        { externalId: MAYA, name: "Maya Lopez", displayName: null },
      ]);
      expect(
        (yield* orgs.of(space.workspaceId)).map((row) => row.name)
      ).toEqual(["Acme Corp"]);
      yield* space.apply([member("Maya Lopez", true)]);
      expect(yield* names.of(space.workspaceId)).toEqual([]);
    })
  );

  it.effect("another instance's cached names and orgs follow commits", () =>
    Effect.gen(function* () {
      const space = yield* setUpWorkspace("workspace-cache-sync");
      yield* space.apply([member("Maya Chen"), org("Acme")]);
      const other = yield* otherInstance;
      const names = Context.get(other, MemberNames);
      const orgs = Context.get(other, WorkspaceOrgs);
      const nameOf = names
        .of(space.workspaceId)
        .pipe(Effect.map((rows) => rows.map((row) => row.name)));
      const orgOf = orgs
        .of(space.workspaceId)
        .pipe(Effect.map((rows) => rows.map((row) => row.name)));
      expect(yield* nameOf).toEqual(["Maya Chen"]);
      expect(yield* orgOf).toEqual(["Acme"]);

      yield* space.apply([member("Maya Lopez"), org("Acme Corp")]);
      expect(yield* eventually(nameOf, ["Maya Lopez"])).toEqual(["Maya Lopez"]);
      expect(yield* eventually(orgOf, ["Acme Corp"])).toEqual(["Acme Corp"]);

      yield* space.apply([member("Maya Lopez", true)]);
      expect(yield* eventually(nameOf, [])).toEqual([]);
    }).pipe(Effect.scoped)
  );
});
