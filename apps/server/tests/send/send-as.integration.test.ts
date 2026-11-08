import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { accountState, connectWithSession } from "../worker/worker-harness";
import { composeRow, outboxRowCount, rawBody, rawHeaders } from "./outbox-rows";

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
            const sent = yield* call(
              `/v1/mail/compose/${created.body.id}/send`,
              { method: "POST", body: "{}" }
            );
            return { ...sent, composeId: created.body.id as string };
          });

        const senders = yield* call(`/v1/mail/send-as?accountId=${accountId}`);
        const sentBefore = (yield* fake.sent()).length;
        const chosen = yield* sendFrom("Olive@Home.example", "Chosen");
        const fallback = yield* sendFrom(null, "Default");
        const rowsBeforeUnknown = yield* outboxRowCount(accountId);
        const unknown = yield* sendFrom("pending@example.com", "Unknown");
        const rowsAfterUnknown = yield* outboxRowCount(accountId);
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
        expect({ status: unknown.status, body: unknown.body }).toEqual({
          status: 422,
          body: {
            _tag: "InvalidSender",
            email: "pending@example.com",
            message: "That From address is not one of your Gmail aliases",
          },
        });
        expect(rowsAfterUnknown).toBe(rowsBeforeUnknown);
        expect(yield* composeRow(unknown.composeId)).toMatchObject({
          fromAddress: "pending@example.com",
          outboxId: null,
        });
        const rawOf = (subject: string) =>
          sent.find((message) => message.subject === subject)?.raw ?? "";
        const fromAndBody = (subject: string) => ({
          from: rawHeaders(rawOf(subject)).filter((line) =>
            line.startsWith("From:")
          ),
          body: rawBody(rawOf(subject)),
        });
        expect(fromAndBody("Chosen")).toEqual({
          from: ['From: "Olive O." <olive@home.example>'],
          body: "Hello.",
        });
        expect(fromAndBody("Default")).toEqual({
          from: ["From: Acme Sales <sales@example.com>"],
          body: ["Hello.", "", "-- ", "Acme Sales desk"].join("\r\n"),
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
