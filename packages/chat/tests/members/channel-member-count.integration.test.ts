import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import type { ChatChange } from "../../src/domain/changes";
import { viewerIn } from "../../src/repositories/db/viewer";
import { ChatDirectory } from "../../src/repositories/members/chat-directory";
import {
  ChatTestLive,
  conversation,
  joined,
  MAYA,
  ME,
  setUpWorkspace,
  x,
} from "../chat-fixtures";

const BOT = x("U0BOT");

const memberOf = (
  externalId: typeof MAYA,
  kind: "person" | "bot"
): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId,
    orgExternalId: null,
    kind,
    name: externalId.toLowerCase(),
    displayName: null,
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

const present = (conversationId: typeof MAYA, memberId: typeof MAYA) =>
  ({
    _tag: "ConversationMemberSet",
    conversationId,
    memberId,
    present: true,
  }) satisfies ChatChange;

it.layer(ChatTestLive)("ChatDirectory.channels", (it) => {
  it.effect("counts the people in a channel and leaves bots out", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const seeded = yield* setUpWorkspace("member-count");
      const general = x("C0GENERAL");
      yield* seeded.apply([
        memberOf(MAYA, "person"),
        memberOf(BOT, "bot"),
        conversation(general, { name: "general" }),
        joined(general),
        present(general, ME),
        present(general, MAYA),
        present(general, BOT),
      ]);
      const viewer = yield* Effect.promise(() =>
        viewerIn(db, seeded.owner, seeded.workspaceId)
      );
      if (viewer === undefined) {
        return yield* Effect.dieMessage("Missing viewer");
      }

      const channels = yield* (yield* ChatDirectory).channels(viewer);

      expect(
        channels.map((entry) => [entry.conversation.name, entry.memberCount])
      ).toEqual([["general", 2]]);
    })
  );
});
