import { describe, expect, test } from "bun:test";
import { SendRefused, SendUnconfirmed } from "@avazal/mail/domain/errors";
import { OutboxEntry } from "@avazal/mail/domain/outbox/outbox";
import { SendGuard } from "@avazal/mail/ports/send-guard";
import { DraftId, type DraftStatus } from "@avazal/schema/mail/ai";
import { MailAccountId } from "@avazal/schema/mail/events";
import type { Acknowledgement } from "@avazal/schema/mail/sending/deliverability";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Schema } from "effect";
import { draftHeldReason } from "../../src/domain/outbox/held-reason";
import { guardHeldReason } from "../../src/services/outbox/outbox-holds";

const DRAFT = DraftId.make("mdrf_1");
const READY: DraftStatus = {
  _tag: "Ready",
  draft: { body: "Signed.", gaps: [] },
};

const draft = { id: DRAFT, messageId: "mmsg_in", status: READY };
const inbound = { id: "mmsg_in", fromOwner: false };

const entry = (acknowledged: readonly Acknowledgement[]) =>
  Schema.decodeUnknownSync(OutboxEntry)({
    id: "mout_1",
    organizationId: "org_1",
    userId: "usr_1",
    accountId: MailAccountId.make("macc_1"),
    source: "compose",
    sourceId: "mcmp_1",
    message: {
      from: { email: "olive@acme.test" },
      to: [{ email: "maya@fund.example" }],
      cc: [],
      bcc: [],
      subject: "Pilot",
      body: { text: "Signed." },
      messageId: "<mmid_1@acme.test>",
      attachments: [],
    },
    acknowledged,
    status: "sending",
    sendAt: new Date(0),
    attempts: 1,
    claimedAt: new Date(0),
    lastError: null,
    providerMessageId: null,
    providerThreadId: null,
    settledAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  });

const block = {
  id: "unsafe_link",
  message: "Unsafe",
  overridable: true,
} as const;

describe("draftHeldReason", () => {
  test("holds a reply the owner already answered, or whose draft is gone or changed", () => {
    expect([
      draftHeldReason(DRAFT, {
        draft,
        messages: [inbound, { id: "mmsg_mine", fromOwner: true }],
      }),
      draftHeldReason(DRAFT, undefined),
      draftHeldReason(DRAFT, {
        draft: { ...draft, id: DraftId.make("mdrf_2") },
        messages: [inbound],
      }),
      draftHeldReason(DRAFT, {
        draft: { ...draft, status: { _tag: "Discarded" } },
        messages: [inbound],
      }),
    ]).toEqual([
      Option.some("ownerReplied"),
      Option.some("draftChanged"),
      Option.some("draftChanged"),
      Option.some("draftChanged"),
    ]);
  });

  test("lets an unanswered reply go out", () => {
    expect(draftHeldReason(DRAFT, { draft, messages: [inbound] })).toEqual(
      Option.none()
    );
  });
});

describe("guardHeldReason", () => {
  it.effect("runs the send guard again with the stored acknowledgements", () =>
    Effect.gen(function* () {
      const seen: (readonly Acknowledgement[])[] = [];
      const refusing = SendGuard.of({
        review: () =>
          Effect.fail(
            new SendRefused({ block: { ...block, overridable: false } })
          ),
      });
      const unconfirmed = SendGuard.of({
        review: (_actor, send) => {
          seen.push(send.acknowledged);
          return Effect.fail(new SendUnconfirmed({ blocks: [block] }));
        },
      });
      const passing = SendGuard.of({ review: () => Effect.void });
      expect([
        yield* guardHeldReason(refusing, entry([])),
        yield* guardHeldReason(unconfirmed, entry(["unsafe_link"])),
        yield* guardHeldReason(passing, entry([])),
      ]).toEqual([
        Option.some("sendBlocked"),
        Option.some("needsConfirmation"),
        Option.none(),
      ]);
      expect(seen).toEqual([["unsafe_link"]]);
    })
  );
});
