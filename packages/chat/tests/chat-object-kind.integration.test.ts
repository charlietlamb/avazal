import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatConversation } from "@avazal/db/schema";
import { ConversationId } from "@avazal/schema/chat-ids";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import type { ChatChange } from "../src/domain/changes";
import { ChatProviders, makeChatProviders } from "../src/ports/chat-provider";
import { makeChatObjectKind } from "../src/repositories/chat-object-kind";
import {
  ChatTestLive,
  conversation,
  joined,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "./chat-fixtures";

const live = Layer.succeed(ChatProviders, makeChatProviders([])).pipe(
  Layer.provideMerge(ChatTestLive)
);

it.effect(
  "chat object kind finds joined conversations by title and resolves them to summaries",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const kind = yield* makeChatObjectKind;
      const seeded = yield* setUpWorkspace("object-kind");
      const launch = x("C0LAUNCH");
      const hidden = x("C0HIDDEN");
      yield* seeded.apply([
        conversation(launch, { name: "launch-plan" }),
        conversation(hidden, { name: "launch-hidden" }),
        joined(launch),
      ]);
      const [row] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(eq(chatConversation.externalId, launch))
      );
      if (row === undefined) {
        return yield* Effect.dieMessage("Missing conversation");
      }
      const id = Schema.decodeUnknownSync(ConversationId)(row.id);

      const found = yield* kind.search(seeded.owner, "launch", 10);
      const resolved = yield* kind.resolve(seeded.owner, [
        { _tag: "ChatRef", conversation: launch, message: null, thread: null },
      ]);

      expect(found).toEqual([id]);
      expect([...resolved.values()]).toEqual([
        {
          _tag: "Conversation",
          id,
          url: objectUrl(id, null),
          title: "launch-plan",
          kind: "channel",
          workspaceId: seeded.workspaceId,
          message: null,
          thread: null,
        },
      ]);
    }).pipe(Effect.provide(live))
);

const canvasFile = (id: string, title: string): ChatChange => ({
  _tag: "FileUpserted",
  file: {
    id: x(id),
    name: `${id}.canvas`,
    title,
    mimeType: "application/vnd.slack-docs",
    fileType: "quip",
    mode: "canvas",
    size: null,
    imageSize: null,
    access: "ok",
    deletedAt: null,
  },
  source: { url: null, thumbUrl: null },
});

const person = (id: string, displayName: string): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId: x(id),
    orgExternalId: null,
    kind: "person",
    name: id.toLowerCase(),
    displayName,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted: false,
    guest: false,
    admin: false,
  },
});

it.effect(
  "chat object kind resolves Slack lists, canvases and profiles the viewer can see",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const kind = yield* makeChatObjectKind;
      const seeded = yield* setUpWorkspace("surface-refs");
      const launch = x("C0SURFACE");
      const hidden = x("C0SECRET");
      yield* seeded.apply([
        conversation(launch, {
          name: "launch",
          tabs: [{ kind: "list", label: "Roadmap", fileId: x("F0ROADMAP") }],
        }),
        conversation(hidden, {
          tabs: [{ kind: "list", label: "Secret", fileId: x("F0SECRET") }],
        }),
        joined(launch),
        canvasFile("F0SPEC", "Launch spec"),
        upsert(
          message("1720000000", "spec", { fileIds: [x("F0SPEC")] }),
          launch
        ),
        person("U0ALICE", "Alice"),
      ]);
      const [row] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(eq(chatConversation.externalId, launch))
      );
      if (row === undefined) {
        return yield* Effect.dieMessage("Missing conversation");
      }
      const id = Schema.decodeUnknownSync(ConversationId)(row.id);

      const resolved = yield* kind.resolve(seeded.owner, [
        { _tag: "ChatList", fileId: "F0ROADMAP", item: "Rec0ONE" },
        { _tag: "ChatList", fileId: "F0SECRET", item: null },
        { _tag: "RemoteFile", provider: "slack", fileId: "F0SPEC" },
        { _tag: "RemoteFile", provider: "slack", fileId: "F0MISSING" },
        { _tag: "ChatMember", member: "U0ALICE" },
        { _tag: "ChatMember", member: "U0NOBODY" },
      ]);

      expect([...resolved.values()]).toEqual([
        {
          _tag: "List",
          url: "https://app.slack.com/lists/T0surface-refs/F0ROADMAP?record_id=Rec0ONE",
          title: "Roadmap",
          workspaceId: seeded.workspaceId,
          conversationId: id,
          fileId: x("F0ROADMAP"),
          item: x("Rec0ONE"),
        },
        {
          _tag: "File",
          url: "https://app.slack.com/docs/T0surface-refs/F0SPEC",
          title: "Launch spec",
          workspaceId: seeded.workspaceId,
          conversationId: id,
          fileId: x("F0SPEC"),
          kind: "canvas",
          messageId: x("1720000000"),
        },
        {
          _tag: "Person",
          url: "slack://user?team=T0surface-refs&id=U0ALICE",
          title: "Alice",
          workspaceId: seeded.workspaceId,
          memberId: x("U0ALICE"),
        },
      ]);
    }).pipe(Effect.provide(live))
);
