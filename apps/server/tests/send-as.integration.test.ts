import { expect } from "bun:test";
import { GmailFake } from "@avazal/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import { accountState, connectWithSession, eventually } from "./worker-harness";

const ALIASES = [
  {
    sendAsEmail: "sales@example.com",
    displayName: "Acme Sales",
    isDefault: true,
    signature: "<div>Acme Sales desk</div>",
    verificationStatus: "accepted" as const,
  },
  {
    sendAsEmail: "olive@home.example",
    displayName: "Olive O.",
    verificationStatus: "accepted" as const,
  },
  {
    sendAsEmail: "pending@example.com",
    verificationStatus: "pending" as const,
  },
];

it.live(ApiHarness, 60_000)("send-as aliases", (it) => {
  it.effect(
    "lists verified aliases, sends from the chosen or default alias, and rejects an unknown From",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const { accountId, session } = yield* connectWithSession("aliases");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        yield* fake.setAliases(ALIASES);
        yield* Effect.addFinalizer(() => fake.setAliases([]));
        const call = yield* apiClient(session);
        const sendFrom = (from: string | null, subject: string) =>
          Effect.gen(function* () {
            const created = yield* call("/v1/mail/compose", {
              method: "POST",
              body: JSON.stringify({
                from,
                to: ["Ada <ada@example.com>"],
                cc: [],
                bcc: [],
                subject,
                body: "Hello.",
              }),
            });
            return yield* call(`/v1/mail/compose/${created.body.id}/send`, {
              method: "POST",
              body: "{}",
            });
          });

        const senders = yield* call(`/v1/mail/send-as?accountId=${accountId}`);
        const sentBefore = (yield* fake.sent()).length;
        const chosen = yield* sendFrom("Olive@Home.example", "Chosen");
        const fallback = yield* sendFrom(null, "Default");
        const unknown = yield* sendFrom("pending@example.com", "Unknown");
        const sent = (yield* eventually(
          fake.sent(),
          (all) => all.length >= sentBefore + 2
        )).slice(sentBefore);

        expect(senders.status).toBe(200);
        expect(senders.body).toEqual({
          accountId,
          aliases: [
            {
              email: "owner@example.com",
              displayName: "",
              isDefault: false,
              isPrimary: true,
              signature: null,
            },
            {
              email: "sales@example.com",
              displayName: "Acme Sales",
              isDefault: true,
              isPrimary: false,
              signature: "Acme Sales desk",
            },
            {
              email: "olive@home.example",
              displayName: "Olive O.",
              isDefault: false,
              isPrimary: false,
              signature: null,
            },
          ],
        });
        expect([chosen.status, fallback.status]).toEqual([202, 202]);
        expect(unknown).toEqual({
          status: 422,
          body: {
            _tag: "InvalidSender",
            email: "pending@example.com",
            message: "That From address is not one of your Gmail aliases",
          },
        });
        expect(
          sent
            .map(({ from, subject, text }) => ({ from, subject, text }))
            .sort((left, right) => left.subject.localeCompare(right.subject))
        ).toEqual([
          {
            from: '"Olive O." <olive@home.example>',
            subject: "Chosen",
            text: "Hello.",
          },
          {
            from: "Acme Sales <sales@example.com>",
            subject: "Default",
            text: "Hello.\n\n-- \nAcme Sales desk",
          },
        ]);
      }).pipe(Effect.scoped)
  );
});
