import { expect } from "bun:test";
import {
  plainRichText,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option } from "effect";
import { ChatLookups } from "../../src/repositories/chat-lookups";
import { ChatDrafts } from "../../src/repositories/messages/chat-drafts";
import {
  ChatTestLive,
  conversation,
  joined,
  message,
  setUpWorkspace,
  upsert,
  x,
} from "../chat-fixtures";

const CHANNEL = x("C0OFFER");
const ROOT = x("100");

const world = (slug: string) =>
  Effect.gen(function* () {
    const { owner, workspaceId, accountId, apply } =
      yield* setUpWorkspace(slug);
    yield* apply([
      conversation(CHANNEL),
      joined(CHANNEL),
      upsert(message("100", "can someone fix the export?"), CHANNEL),
    ]);
    const ids = yield* (yield* ChatLookups).conversationIds(accountId, [
      CHANNEL,
    ]);
    const conversationId = Option.getOrThrow(
      Option.fromNullable(ids.get(CHANNEL))
    );
    const drafts = yield* ChatDrafts;
    const draftsOwner = {
      accountId,
      organizationId: owner.organizationId,
      workspaceId,
    };
    const threadDrafts = Effect.map(drafts.list(owner, workspaceId), (page) =>
      Option.getOrThrow(page).drafts.map((draft) => ({
        source: draft.source,
        text: plainText(draft.content),
        threadRootId: draft.threadRootId,
      }))
    );
    return { owner, conversationId, drafts, draftsOwner, threadDrafts };
  });

it.layer(ChatTestLive)("ChatDrafts.offer", (it) => {
  it.effect(
    "DR-01: a member's own draft in the thread is kept and the offer reports it wasn't placed",
    () =>
      Effect.gen(function* () {
        const { owner, conversationId, drafts, draftsOwner, threadDrafts } =
          yield* world("offer_dr01");
        yield* drafts.save(owner, {
          conversationId,
          threadRootId: ROOT,
          content: plainRichText("half-typed reply"),
          files: [],
        });

        const placed = yield* drafts.offer(draftsOwner, {
          conversationId,
          threadRootId: ROOT,
          content: plainRichText("Fixed, rolling out now."),
        });

        expect(placed).toBe(false);
        expect(yield* threadDrafts).toEqual([
          { source: "avazal", text: "half-typed reply", threadRootId: ROOT },
        ]);
      })
  );

  it.effect(
    "DR-04: a second offer in the same thread is appended after the first, not replacing it",
    () =>
      Effect.gen(function* () {
        const { conversationId, drafts, draftsOwner, threadDrafts } =
          yield* world("offer_once");
        const offer = (text: string) =>
          drafts.offer(draftsOwner, {
            conversationId,
            threadRootId: ROOT,
            content: plainRichText(text),
          });

        const first = yield* offer("Fixed, rolling out now.");
        const second = yield* offer("Another wording");

        expect([first, second]).toEqual([true, true]);
        expect(yield* threadDrafts).toEqual([
          {
            source: "assistant",
            text: "Fixed, rolling out now.\n---\nAnother wording",
            threadRootId: ROOT,
          },
        ]);
      })
  );

  it.effect(
    "DR-05: concurrent offers to one channel all land in the draft",
    () =>
      Effect.gen(function* () {
        const { conversationId, drafts, draftsOwner, threadDrafts } =
          yield* world("offer_dr05");
        const offer = (text: string) =>
          drafts.offer(draftsOwner, {
            conversationId,
            threadRootId: null,
            content: plainRichText(text),
          });

        const placed = yield* Effect.all(
          [offer("alpha report"), offer("beta report"), offer("gamma report")],
          { concurrency: "unbounded" }
        );

        expect(placed).toEqual([true, true, true]);
        const [draft] = yield* threadDrafts;
        expect(draft?.source).toBe("assistant");
        for (const text of ["alpha report", "beta report", "gamma report"]) {
          expect(draft?.text).toContain(text);
        }
      })
  );

  it.effect(
    "DR-02: the member typing after the offer overwrites the assistant draft",
    () =>
      Effect.gen(function* () {
        const { owner, conversationId, drafts, draftsOwner, threadDrafts } =
          yield* world("offer_dr02");
        yield* drafts.offer(draftsOwner, {
          conversationId,
          threadRootId: ROOT,
          content: plainRichText("Fixed, rolling out now."),
        });

        yield* drafts.save(owner, {
          conversationId,
          threadRootId: ROOT,
          content: plainRichText("Fixed! Thanks for flagging"),
          files: [],
        });

        expect(yield* threadDrafts).toEqual([
          {
            source: "avazal",
            text: "Fixed! Thanks for flagging",
            threadRootId: ROOT,
          },
        ]);
      })
  );

  it.effect(
    "DR-03: a Slack draft sync that no longer lists Slack drafts leaves the assistant draft",
    () =>
      Effect.gen(function* () {
        const { conversationId, drafts, draftsOwner, threadDrafts } =
          yield* world("offer_dr03");
        yield* drafts.offer(draftsOwner, {
          conversationId,
          threadRootId: ROOT,
          content: plainRichText("Fixed, rolling out now."),
        });

        const synced = yield* drafts.replaceSlack(
          draftsOwner,
          [],
          new Date(Date.UTC(2100, 0, 1))
        );

        expect(synced.removed).toBe(0);
        expect(yield* threadDrafts).toEqual([
          {
            source: "assistant",
            text: "Fixed, rolling out now.",
            threadRootId: ROOT,
          },
        ]);
      })
  );
});
