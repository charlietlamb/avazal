import { describe, expect } from "bun:test";
import {
  type Attachment,
  AttachmentKey,
} from "@avazal/schema/mail/content/attachment";
import { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Schema } from "effect";
import { OutgoingEmail } from "../../src/domain/mime/outgoing";
import { AttachmentStore } from "../../src/services/attachments/attachment-store";
import { Outbox, OutboxLive } from "../../src/services/outbox/outbox";
import { outboxFakes } from "./outbox-fakes";

const OWNER = { organizationId: "org_1", userId: "usr_1" };
const OTHER_ORG = { organizationId: "org_2", userId: "usr_9" };
const ACCOUNT = MailAccountId.make("macc_1");
const MB = 1024 * 1024;

const emailWith = (attachments: readonly Attachment[]) =>
  Schema.decodeUnknownSync(OutgoingEmail)({
    from: { email: "olive@acme.test" },
    to: [{ email: "maya@fund.example" }],
    cc: [],
    bcc: [],
    subject: "Deck",
    body: { text: "Attached." },
    messageId: "<mmid_1@acme.test>",
    attachments,
  });

const request = (attachments: readonly Attachment[]) => ({
  accountId: ACCOUNT,
  email: emailWith(attachments),
  source: "compose" as const,
  sourceId: "mcmp_1",
  acknowledged: [],
  attach: () => Effect.succeed(true),
  sendAt: new Date(0),
});

const withOutbox = <A, E>(
  fakes: ReturnType<typeof outboxFakes>,
  body: Effect.Effect<A, E, Outbox | AttachmentStore>
) =>
  body.pipe(Effect.provide(OutboxLive.pipe(Layer.provideMerge(fakes.layer))));

const stored = (filename: string, text: string, owner = OWNER) =>
  Effect.flatMap(AttachmentStore, (store) =>
    store.put(owner, {
      filename,
      contentType: "application/pdf",
      bytes: new TextEncoder().encode(text),
    })
  );

const failure = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flip(effect).pipe(Effect.map((error): unknown => ({ ...error })));

describe("Outbox attachments", () => {
  it.effect("delivers the stored bytes of every attachment", () => {
    const fakes = outboxFakes();
    return withOutbox(
      fakes,
      Effect.gen(function* () {
        const outbox = yield* Outbox;
        const deck = yield* stored("deck.pdf", "deck bytes");
        const notes = yield* stored("notes.pdf", "notes");
        const { outboxId } = yield* outbox.enqueue(
          OWNER,
          request([deck, notes])
        );
        yield* outbox.deliver(outboxId);

        expect((yield* outbox.get(OWNER, outboxId)).status).toBe("sent");
        expect(
          fakes.recorded.accepted[0]?.attachments.map((file) => ({
            filename: file.filename,
            size: file.size,
            text: new TextDecoder().decode(file.bytes),
          }))
        ).toEqual([
          { filename: "deck.pdf", size: 10, text: "deck bytes" },
          { filename: "notes.pdf", size: 5, text: "notes" },
        ]);
      })
    );
  });

  it.effect("rejects attachments whose encoded total is over 25 MB", () => {
    const fakes = outboxFakes();
    return withOutbox(
      fakes,
      Effect.gen(function* () {
        const outbox = yield* Outbox;
        const deck = yield* stored("deck.pdf", "x");
        const big = { ...deck, size: 19 * MB };

        expect(yield* failure(outbox.enqueue(OWNER, request([big])))).toEqual({
          _tag: "AttachmentsOverLimit",
          size: 27_262_980,
          limit: 26_214_400,
        });
        expect(fakes.recorded.wakes).toEqual([]);
      })
    );
  });

  it.effect(
    "rejects a key that was never uploaded or whose size does not match",
    () => {
      const fakes = outboxFakes();
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const deck = yield* stored("deck.pdf", "deck bytes");
          const missing = {
            ...deck,
            key: AttachmentKey.make("org/org_1/att_missing"),
            filename: "missing.pdf",
          };

          expect(
            yield* failure(outbox.enqueue(OWNER, request([missing])))
          ).toEqual({ _tag: "AttachmentUnavailable", filename: "missing.pdf" });
          expect(
            yield* failure(
              outbox.enqueue(OWNER, request([{ ...deck, size: 11 }]))
            )
          ).toEqual({ _tag: "AttachmentUnavailable", filename: "deck.pdf" });
        })
      );
    }
  );

  it.effect("rejects a key from another organization", () => {
    const fakes = outboxFakes();
    return withOutbox(
      fakes,
      Effect.gen(function* () {
        const outbox = yield* Outbox;
        const theirs = yield* stored("theirs.pdf", "secret", OTHER_ORG);

        expect(
          yield* failure(outbox.enqueue(OWNER, request([theirs])))
        ).toEqual({ _tag: "AttachmentUnavailable", filename: "theirs.pdf" });
      })
    );
  });

  it.effect(
    "fails the send without a retry when an attachment is gone by send time",
    () => {
      const fakes = outboxFakes();
      return withOutbox(
        fakes,
        Effect.gen(function* () {
          const outbox = yield* Outbox;
          const store = yield* AttachmentStore;
          const deck = yield* stored("deck.pdf", "deck bytes");
          const { outboxId } = yield* outbox.enqueue(OWNER, request([deck]));
          yield* store.delete(OWNER, deck.key);
          yield* outbox.deliver(outboxId);
          const entry = yield* outbox.get(OWNER, outboxId);

          expect({ status: entry.status, error: entry.lastError }).toEqual({
            status: "failed",
            error: {
              _tag: "Rejected",
              reason: "An attachment is no longer available",
            },
          });
          expect(fakes.recorded.accepted).toEqual([]);
        })
      );
    }
  );
});
