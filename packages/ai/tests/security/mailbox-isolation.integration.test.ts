import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { googleSyncState, mailAccount } from "@avazal/db/schema";
import { seedMember } from "@avazal/db/testing/fixtures";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { Inbox } from "../../src/services/inbox";
import { ClassifyHarness } from "../classification/classify-harness";
import { deliver, seedAccount } from "../mail-seed";

const EPOCH = new Date(0);
const VIEW = {
  tab: "other",
  folder: undefined,
  limit: 100,
} as const;

const teammateMailbox = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const { userId } = yield* seedMember(organizationId, "iso-mate");
    const accountId = MailAccountId.make("macc_iso-mate");
    yield* Effect.promise(async () => {
      await db.insert(mailAccount).values({
        id: accountId,
        organizationId,
        userId,
        provider: "gmail",
        email: "mate@acme.test",
        status: "Live",
        createdAt: EPOCH,
        updatedAt: EPOCH,
      });
      await db
        .insert(googleSyncState)
        .values({ accountId, organizationId, updatedAt: EPOCH });
    });
    return { accountId, viewer: { organizationId, userId } };
  });

it.live(ClassifyHarness, 60_000)("mailbox isolation", (it) => {
  it.effect("a workspace member only sees their own mailboxes", () =>
    Effect.gen(function* () {
      const owner = yield* seedAccount("iso-owner");
      const ownerViewer = {
        organizationId: owner.organizationId,
        userId: owner.userId,
      };
      const mate = yield* teammateMailbox(owner.organizationId);
      yield* deliver(owner.accountId, {
        id: "iso-own",
        threadId: "t-iso-own",
        from: "Ana <ana@vendor.example>",
        subject: "Owner thread",
        text: "For the owner",
      });
      const theirs = yield* deliver(mate.accountId, {
        id: "iso-mate",
        threadId: "t-iso-mate",
        from: "Bo <bo@vendor.example>",
        subject: "Teammate thread",
        text: "For the teammate",
        to: "mate@acme.test",
      });

      const inbox = yield* Inbox;
      const store = yield* MailStore;
      const ownerPage = yield* inbox.page(ownerViewer, VIEW);
      const matePage = yield* inbox.page(mate.viewer, VIEW);

      expect(ownerPage.mailboxes.map((mailbox) => mailbox.id)).toEqual([
        owner.accountId,
      ]);
      expect(ownerPage.threads.map((thread) => thread.subject)).toEqual([
        "Owner thread",
      ]);
      expect(matePage.mailboxes.map((mailbox) => mailbox.id)).toEqual([
        mate.accountId,
      ]);
      expect(matePage.threads.map((thread) => thread.subject)).toEqual([
        "Teammate thread",
      ]);
      expect(yield* inbox.thread(ownerViewer, "mthr_t-iso-mate")).toBe(
        undefined
      );
      expect(
        (yield* inbox.thread(mate.viewer, "mthr_t-iso-mate"))?.thread.subject
      ).toBe("Teammate thread");
      expect(yield* store.eventsAfter(ownerViewer, mate.accountId, 0, 10)).toBe(
        undefined
      );
      expect(Object.keys(yield* store.eventHeads(ownerViewer))).not.toContain(
        mate.accountId
      );
      expect(Object.keys(yield* store.eventHeads(mate.viewer))).toEqual([
        mate.accountId,
      ]);
      expect((yield* store.messageRef(ownerViewer, theirs))._tag).toBe("None");
      expect((yield* store.messageRef(mate.viewer, theirs))._tag).toBe("Some");
    })
  );
});
