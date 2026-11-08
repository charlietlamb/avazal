import { expect } from "bun:test";
import {
  insertContactEmails,
  insertContacts,
} from "@avazal/contacts/testing/sealed-seed";
import { MailStore } from "@avazal/mail/repositories/mail-store";
import { MailMessageId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import {
  rescuedThreadIds,
  rescueSince,
} from "../../src/domain/labels/spam-rescue";
import { AiStore } from "../../src/repositories/ai-store";
import { DraftStore } from "../../src/repositories/drafts/draft-store";
import { LabelHarness } from "../labels/label-harness";
import { deliver, seedAccount } from "../mail-seed";

const EPOCH = new Date(0);
const OWNER = "Olive Owner <owner@acme.test>";

const seedContact = (
  owner: { readonly organizationId: string; readonly userId: string },
  address: string,
  typicalReplyHours: number
) =>
  Effect.zipRight(
    insertContacts([
      {
        id: `cnt_${address}`,
        organizationId: owner.organizationId,
        userId: owner.userId,
        threadCount: 1,
        typicalReplyHours,
        createdAt: EPOCH,
        updatedAt: EPOCH,
      },
    ]),
    insertContactEmails([
      {
        organizationId: owner.organizationId,
        userId: owner.userId,
        address,
        contactId: `cnt_${address}`,
      },
    ])
  );

it.live(LabelHarness, 60_000)("mail reads over sealed rows", (it) => {
  it.effect(
    "thread facts open subject, counterpart, the sender override and the waited contact",
    () =>
      Effect.gen(function* () {
        const store = yield* AiStore;
        const owner = yield* seedAccount("facts");
        yield* deliver(owner.accountId, {
          id: "f-in",
          threadId: "t-in",
          from: "Maya <MAYA@fund.example>",
          subject: "Term sheet",
          text: "Can you sign by Friday?",
        });
        yield* store.writeOverride({
          organizationId: owner.organizationId,
          accountId: owner.accountId,
          senderEmail: "maya@fund.example",
          action: { _tag: "Move", tab: "updates" },
          now: EPOCH,
        });
        yield* deliver(owner.accountId, {
          id: "f-sent",
          threadId: "t-sent",
          from: OWNER,
          to: "Sam Lee <sam@client.example>, owner@acme.test",
          subject: "Proposal",
          text: "Here is the proposal.",
          labelIds: ["SENT"],
        });
        yield* seedContact(owner, "sam@client.example", 6);
        yield* deliver(owner.accountId, {
          id: "f-self",
          threadId: "t-self",
          from: OWNER,
          to: OWNER,
          subject: "Note to self",
          text: "Buy milk.",
          labelIds: ["SENT"],
        });

        const facts = (threadId: string) =>
          Effect.map(store.thread(owner, threadId, EPOCH), (thread) =>
            thread === undefined
              ? undefined
              : {
                  subject: thread.subject,
                  snippet: thread.snippet,
                  counterpart: thread.counterpart,
                  override: thread.override,
                  sentLast: thread.ownerSentLastAt !== null,
                  typicalReplyHours: thread.typicalReplyHours,
                }
          );

        expect({
          inbound: yield* facts("mthr_t-in"),
          sent: yield* facts("mthr_t-sent"),
          self: yield* facts("mthr_t-self"),
        }).toEqual({
          inbound: {
            subject: "Term sheet",
            snippet: "Can you sign by Friday?",
            counterpart: "Maya <MAYA@fund.example>",
            override: { _tag: "Move", tab: "updates" },
            sentLast: false,
            typicalReplyHours: null,
          },
          sent: {
            subject: "Proposal",
            snippet: "Here is the proposal.",
            counterpart: "Sam Lee <sam@client.example>",
            override: null,
            sentLast: true,
            typicalReplyHours: 6,
          },
          self: {
            subject: "Note to self",
            snippet: "Buy milk.",
            counterpart: "Olive Owner <owner@acme.test>",
            override: null,
            sentLast: false,
            typicalReplyHours: null,
          },
        });
        expect(
          yield* store.latestInboundFromSender(
            owner.accountId,
            "maya@fund.example"
          )
        ).toEqual([MailMessageId.make("mmsg_f-in")]);
      })
  );

  it.effect(
    "spam from someone already heard from or written to is offered for rescue",
    () =>
      Effect.gen(function* () {
        const store = yield* AiStore;
        const owner = yield* seedAccount("rescue");
        yield* deliver(owner.accountId, {
          id: "r-heard",
          threadId: "t-heard",
          from: "Maya <maya@fund.example>",
          subject: "Dinner",
          text: "Free Thursday?",
        });
        yield* deliver(owner.accountId, {
          id: "r-wrote",
          threadId: "t-wrote",
          from: OWNER,
          to: "Ben <ben@board.example>",
          cc: "Ana <ana@legal.example>",
          subject: "Board pack",
          text: "Attached.",
          labelIds: ["SENT"],
        });
        for (const [id, from] of [
          ["r-spam-maya", "Maya <maya@fund.example>"],
          ["r-spam-ana", "ana@legal.example"],
          ["r-spam-en", "en@board.example"],
        ] as const) {
          yield* deliver(owner.accountId, {
            id,
            threadId: `t-${id}`,
            from,
            subject: "Hello",
            text: "Hello there.",
            labelIds: ["SPAM"],
          });
        }

        const now = new Date();
        const candidates = yield* store.spamCandidates(owner, rescueSince(now));
        const rescued = yield* store.threadsIn(
          owner,
          rescuedThreadIds(candidates, now),
          EPOCH
        );

        expect(rescued.map((thread) => thread.id).sort()).toEqual([
          "mthr_t-r-spam-ana",
          "mthr_t-r-spam-maya",
        ]);
      })
  );

  it.effect(
    "owner replies are the sent messages that answer something, opened",
    () =>
      Effect.gen(function* () {
        const drafts = yield* DraftStore;
        const owner = yield* seedAccount("replies");
        yield* deliver(owner.accountId, {
          id: "o-reply",
          threadId: "t-reply",
          from: OWNER,
          to: "Maya <maya@fund.example>",
          subject: "Re: Term sheet",
          text: "Signed and attached.",
          labelIds: ["SENT"],
          headers: { "in-reply-to": "<ask@fund.example>" },
          minutesAgo: 30,
        });
        yield* deliver(owner.accountId, {
          id: "o-fresh",
          threadId: "t-fresh",
          from: OWNER,
          to: "Sam <sam@client.example>",
          subject: "Intro",
          text: "Meet Maya.",
          labelIds: ["SENT"],
          minutesAgo: 20,
        });
        yield* deliver(owner.accountId, {
          id: "o-current",
          threadId: "t-current",
          from: OWNER,
          to: "Ben <ben@board.example>",
          subject: "Re: Pack",
          text: "Thanks Ben.",
          labelIds: ["SENT"],
          headers: { "in-reply-to": "<pack@board.example>" },
          minutesAgo: 10,
        });

        const replies = yield* drafts.ownerReplies(
          owner.accountId,
          "mthr_t-current"
        );

        expect(
          replies.map(({ text, threadId, to }) => ({ text, threadId, to }))
        ).toEqual([
          {
            text: "Signed and attached.",
            threadId: "mthr_t-reply",
            to: "Maya <maya@fund.example>",
          },
        ]);
      })
  );

  it.effect(
    "known addresses are checked in one query and a busy sender does not crowd out a rare one",
    () =>
      Effect.gen(function* () {
        const mail = yield* MailStore;
        const owner = yield* seedAccount("known");
        yield* Effect.forEach(
          Array.from({ length: 25 }, (_, index) => index),
          (index) =>
            deliver(owner.accountId, {
              id: `k-busy-${index}`,
              threadId: `t-busy-${index}`,
              from: "Busy <busy@news.example>",
              subject: `Digest ${index}`,
              text: "Weekly digest",
            })
        );
        yield* deliver(owner.accountId, {
          id: "k-rare",
          threadId: "t-rare",
          from: "Maya <maya@fund.example>",
          cc: "Rare <Rare@Partner.example>",
          subject: "Intro",
          text: "Meet Rare",
        });
        const known = yield* mail.knownAddresses(
          owner.accountId,
          [
            "busy@news.example",
            "rare@partner.example",
            "never@nowhere.example",
          ],
          new Date()
        );
        const none = yield* mail.knownAddresses(
          owner.accountId,
          [],
          new Date()
        );
        expect([...known].sort()).toEqual([
          "busy@news.example",
          "rare@partner.example",
        ]);
        expect([...none]).toEqual([]);
      })
  );
});
