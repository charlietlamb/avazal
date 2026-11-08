import { describe, expect, test } from "bun:test";
import { Effect, Either, Random, Schema } from "effect";
import {
  MessageId,
  newMessageId,
  OutgoingEmail,
} from "../../src/domain/mime/outgoing";

const wire = {
  from: { email: "Olive@Acme.test", name: "Olive Owner" },
  to: [{ email: "maya@fund.example" }],
  cc: [],
  bcc: [],
  subject: "Hi",
  body: { text: "Hello" },
  messageId: "<mmid_1@acme.test>",
  attachments: [],
};

describe("outgoing email", () => {
  test("a seeded Random gives a stable Message-ID on the sender's domain", () => {
    const id = Effect.runSync(
      newMessageId("acme.test").pipe(Effect.withRandom(Random.make("seed")))
    );

    expect(id).toBe(MessageId.make("<mmid_hgy2tsw0qndmpxphx7yv@acme.test>"));
  });

  test("MessageId accepts only <local@domain>", () => {
    expect(
      ["<a@b.c>", "a@b.c", "<a b@c>", "<a@b@c>", "<>"].map((value) =>
        Either.isRight(Schema.decodeUnknownEither(MessageId)(value))
      )
    ).toEqual([true, false, false, false, false]);
  });

  test("decodes recipients through EmailAddress and needs at least one To", () => {
    const decode = Schema.decodeUnknownEither(OutgoingEmail);

    expect(
      Either.map(decode(wire), (email) => [
        String(email.from.email),
        email.to.length,
      ])
    ).toEqual(Either.right(["olive@acme.test", 1]));
    expect(Either.isLeft(decode({ ...wire, to: [] }))).toBe(true);
    expect(
      Either.isLeft(decode({ ...wire, cc: [{ email: "not an email" }] }))
    ).toBe(true);
  });
});
