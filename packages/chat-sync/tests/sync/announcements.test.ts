import { describe, expect, test } from "bun:test";
import type { ChatChange, IncomingMessage } from "@avazal/chat/domain/changes";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Effect, Option } from "effect";
import { announcementsOf } from "../../src/services/ingest/announcements";

const channel = ExternalId.make("C0GENERAL");
const member = ExternalId.make("U0ALICE");
const internalId = ConversationId.make("chcv_general");

const workspace = {
  id: ChatWorkspaceId.make("chws_autumn"),
  organizationId: "org-1",
};

const message = (
  id: string,
  extra: Partial<IncomingMessage> = {}
): IncomingMessage => ({
  id: ExternalId.make(id),
  sentAt: new Date(0),
  author: { _tag: "Member", memberId: member },
  kind: "message",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  fileIds: [],
  ...extra,
});

const upsert = (incoming: IncomingMessage): ChatChange => ({
  _tag: "MessageUpserted",
  conversationId: channel,
  message: incoming,
});

const announced = (
  changes: readonly ChatChange[],
  appEvents: Parameters<typeof announcementsOf>[1]["appEvents"] = []
) =>
  Effect.runPromise(
    announcementsOf(workspace, { appEvents, changes }, (externalId) =>
      Effect.succeed(
        externalId === channel ? Option.some(internalId) : Option.none()
      )
    )
  );

describe("announcementsOf", () => {
  test("announces new and edited messages as arrived", async () => {
    const edited = message("2", { editedAt: new Date(5000) });
    const found = await announced([upsert(message("1")), upsert(edited)]);
    expect(found.map((announcement) => announcement._tag)).toEqual([
      "Arrived",
      "Arrived",
    ]);
    expect(found[1]).toMatchObject({
      conversationId: internalId,
      message: edited,
      organizationId: "org-1",
      workspaceId: workspace.id,
    });
  });

  test("skips system messages and unknown conversations", async () => {
    const system = message("1", { system: { _tag: "archived" } });
    const stray: ChatChange = {
      _tag: "MessageUpserted",
      conversationId: ExternalId.make("C0ELSEWHERE"),
      message: message("2"),
    };
    expect(await announced([upsert(system), stray])).toEqual([]);
  });

  test("announces reactions added and removed", async () => {
    const ref = {
      conversationId: channel,
      emoji: "eyes",
      memberId: member,
      messageId: ExternalId.make("1"),
      at: new Date(0),
    };
    const found = await announced([
      { _tag: "ReactionAdded", ...ref },
      { _tag: "ReactionRemoved", ...ref },
    ]);
    expect(found).toMatchObject([
      { _tag: "Reacted", added: true, emoji: "eyes", memberExternalId: member },
      { _tag: "Reacted", added: false, conversationId: internalId },
    ]);
  });

  test("passes app events through", async () => {
    const event = {
      _tag: "HomeOpened",
      tab: "home",
      userExternalId: member,
      workspaceExternalId: ExternalId.make("T0ACME"),
    } as const;
    expect(await announced([], [event])).toEqual([
      {
        _tag: "AppEvent",
        event,
        organizationId: "org-1",
        workspaceId: workspace.id,
      },
    ]);
  });
});
