import { expect } from "bun:test";
import { makeSecretBox, SecretBox } from "@avazal/auth/secret-box";
import { Database } from "@avazal/db/client";
import { MailStoreLive } from "@avazal/mail/mail-store";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer, Redacted } from "effect";
import { sentToCount } from "../src/repositories/message-facts";
import { deliver, seedAccount } from "./mail-seed";

const Harness = MailStoreLive.pipe(
  Layer.provideMerge(
    Layer.succeed(
      SecretBox,
      makeSecretBox(Redacted.make("test-secret-at-least-32-characters-long"))
    )
  ),
  Layer.provideMerge(TestDatabase)
);

it.live(Harness, 60_000)("sentToCount", (it) => {
  it.effect(
    "counts sent mail to the exact address only, and nothing for an empty address",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { accountId } = yield* seedAccount("known-sender");
        const sent = (id: string, to: string, cc = "") =>
          deliver(accountId, {
            id,
            threadId: `${id}-thread`,
            from: "Olive Owner <owner@acme.test>",
            to,
            cc,
            labelIds: ["SENT"],
            subject: "Hello",
            text: "Hello.",
          });
        yield* sent("exact", "Maya Chen <maya@fund.example>");
        yield* sent("cc", "sam@acme.test", '"Chen, Maya" <MAYA@fund.example>');
        yield* sent("longer", "Aamaya <aamaya@fund.example>");
        yield* sent("domain", "ops@maya@fund.example.org");
        const count = (email: string) =>
          Effect.promise(() => sentToCount(db, accountId, email));

        expect({
          maya: yield* count("maya@fund.example"),
          aamaya: yield* count("aamaya@fund.example"),
          empty: yield* count(""),
        }).toEqual({ maya: 2, aamaya: 1, empty: 0 });
      })
  );
});
