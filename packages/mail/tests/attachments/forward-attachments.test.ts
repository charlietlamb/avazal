import { describe, expect } from "bun:test";
import type { Attachment } from "@avazal/schema/mail/content/attachment";
import { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Schema } from "effect";
import { OutgoingEmail } from "../../src/domain/mime/outgoing";
import { AttachmentStore } from "../../src/services/attachments/attachment-store";
import {
  ForwardAttachments,
  ForwardAttachmentsLive,
} from "../../src/services/attachments/forward-attachments";
import { Outbox, OutboxLive } from "../../src/services/outbox/outbox";
import { outboxFakes } from "../outbox/outbox-fakes";

const OWNER = { organizationId: "org_1", userId: "usr_1" };
const ACCOUNT = MailAccountId.make("macc_1");
const MESSAGE_ID = "<mmid_fwd@acme.test>";
const SENT_PROVIDER_ID = `gm-${MESSAGE_ID}`;

const bytes = (value: string) => new TextEncoder().encode(value);

const PROVIDER_FILE = {
  filename: "from-gmail.pdf",
  contentType: "application/pdf",
  bytes: bytes("gmail copy"),
};

const withForwarding = <A, E>(
  fakes: ReturnType<typeof outboxFakes>,
  body: Effect.Effect<A, E, ForwardAttachments | Outbox | AttachmentStore>
) =>
  body.pipe(
    Effect.provide(
      Layer.mergeAll(ForwardAttachmentsLive, OutboxLive).pipe(
        Layer.provideMerge(fakes.layer)
      )
    )
  );

const contents = (attachments: readonly Attachment[]) =>
  Effect.flatMap(AttachmentStore, (store) =>
    Effect.forEach(attachments, (attachment) =>
      Effect.map(store.get(attachment.key), (stored) => ({
        filename: attachment.filename,
        size: attachment.size,
        ownPrefix: attachment.key.startsWith("org/org_1/att_"),
        text: new TextDecoder().decode(stored),
      }))
    )
  );

const sendWith = (attachment: Attachment) =>
  Effect.gen(function* () {
    const outbox = yield* Outbox;
    const { outboxId } = yield* outbox.enqueue(OWNER, {
      accountId: ACCOUNT,
      email: Schema.decodeUnknownSync(OutgoingEmail)({
        from: { email: "olive@acme.test" },
        to: [{ email: "maya@fund.example" }],
        cc: [],
        bcc: [],
        subject: "Deck",
        body: { text: "Attached." },
        messageId: MESSAGE_ID,
        attachments: [attachment],
      }),
      source: "compose",
      sourceId: "mcmp_1",
      acknowledged: [],
      attach: () => Effect.succeed(true),
      sendAt: new Date(0),
    });
    yield* outbox.deliver(outboxId);
  });

const storedDeck = Effect.flatMap(AttachmentStore, (store) =>
  store.put(OWNER, {
    filename: "deck.pdf",
    contentType: "application/pdf",
    bytes: bytes("our deck"),
  })
);

describe("ForwardAttachments.collect", () => {
  it.effect(
    "copies a provider message's attachments into new keys in the caller's organization",
    () => {
      const fakes = outboxFakes();
      fakes.control.providerFiles = [PROVIDER_FILE];
      return withForwarding(
        fakes,
        Effect.gen(function* () {
          const forward = yield* ForwardAttachments;
          const collected = yield* forward.collect(OWNER, {
            accountId: ACCOUNT,
            providerMessageId: "gm-received",
          });

          expect(yield* contents(collected)).toEqual([
            {
              filename: "from-gmail.pdf",
              size: 10,
              ownPrefix: true,
              text: "gmail copy",
            },
          ]);
        })
      );
    }
  );

  it.effect(
    "copies a message Avazal sent by reference in the store, without fetching from the provider",
    () => {
      const fakes = outboxFakes();
      fakes.control.providerFiles = [PROVIDER_FILE];
      return withForwarding(
        fakes,
        Effect.gen(function* () {
          const forward = yield* ForwardAttachments;
          const deck = yield* storedDeck;
          yield* sendWith(deck);
          const collected = yield* forward.collect(OWNER, {
            accountId: ACCOUNT,
            providerMessageId: SENT_PROVIDER_ID,
          });

          expect(collected.map(({ key }) => key === deck.key)).toEqual([false]);
          expect(yield* contents(collected)).toEqual([
            {
              filename: "deck.pdf",
              size: 8,
              ownPrefix: true,
              text: "our deck",
            },
          ]);
        })
      );
    }
  );

  it.effect(
    "falls back to the provider when the stored copy has expired",
    () => {
      const fakes = outboxFakes();
      fakes.control.providerFiles = [PROVIDER_FILE];
      return withForwarding(
        fakes,
        Effect.gen(function* () {
          const forward = yield* ForwardAttachments;
          const store = yield* AttachmentStore;
          const deck = yield* storedDeck;
          yield* sendWith(deck);
          yield* store.delete(OWNER, deck.key);
          const collected = yield* forward.collect(OWNER, {
            accountId: ACCOUNT,
            providerMessageId: SENT_PROVIDER_ID,
          });

          expect(
            (yield* contents(collected)).map(({ filename }) => filename)
          ).toEqual(["from-gmail.pdf"]);
        })
      );
    }
  );
});
