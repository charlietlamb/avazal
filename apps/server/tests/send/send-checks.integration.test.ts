import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount, mailOutbox } from "@avazal/db/schema";
import { RecipientSuppressions } from "@avazal/deliverability/repositories/recipient-suppressions";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import { accountState, connectWithSession } from "../worker/worker-harness";

const UNSAFE = "http://malware.testing.google.test/testing/malware/";

it.live(ApiHarness, 90_000)("send-time checks", (it) => {
  it.effect(
    "a suppressed recipient is refused, a warning can be acknowledged, and a Web Risk hit needs confirming",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const fake = yield* GmailFake;
        const { accountId, session } = yield* connectWithSession("checker");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        yield* fake.flagUnsafe(UNSAFE);
        const call = yield* apiClient(session);
        const compose = (fields: Record<string, unknown>) =>
          Effect.map(
            call("/v1/mail/compose", {
              method: "POST",
              body: JSON.stringify({ cc: [], bcc: [], ...fields }),
            }),
            (response) => response.body.id as string
          );
        const verdict = (composeId: string) =>
          call("/v1/mail/sending-health/verdict", {
            method: "POST",
            body: JSON.stringify({ _tag: "compose", composeId }),
          });
        const send = (
          composeId: string,
          acknowledged: readonly string[] = []
        ) =>
          call(`/v1/mail/compose/${composeId}/send`, {
            method: "POST",
            body: JSON.stringify({ acknowledged }),
          });

        const [mailbox] = yield* Effect.promise(() =>
          db
            .select({ organizationId: mailAccount.organizationId })
            .from(mailAccount)
            .where(eq(mailAccount.id, accountId))
        );
        const organizationId = mailbox?.organizationId ?? "";
        yield* (yield* RecipientSuppressions).suppress([
          {
            accountId,
            address: "gone@northwind.example",
            organizationId,
            reason: "hard_bounce",
            sourceReportMessageId: null,
            expiresAt: null,
            createdAt: new Date(),
          },
        ]);

        const suppressed = yield* compose({
          to: ["gone@northwind.example"],
          subject: "Hello",
          body: "Hi",
        });
        const suppressedVerdict = yield* verdict(suppressed);
        const refused = yield* send(suppressed, ["recipient_suppressed"]);

        const fakeReply = yield* compose({
          to: ["ada@example.com"],
          subject: "Re: our call",
          body: "Following up.",
        });
        const warned = yield* verdict(fakeReply);
        const acknowledged = yield* send(fakeReply, ["fake_reply"]);

        const risky = yield* compose({
          to: ["grace@example.com"],
          subject: "Download",
          body: `Grab it at ${UNSAFE}`,
        });
        const riskyVerdict = yield* verdict(risky);
        const unconfirmed = yield* send(risky);
        const confirmed = yield* send(risky, ["unsafe_link"]);
        const webRiskCalls = (yield* fake.requests()).filter(
          (request) => request.path === "/v1/uris:search"
        );
        const sent = yield* Effect.promise(() =>
          db
            .select({ status: mailOutbox.status })
            .from(mailOutbox)
            .where(eq(mailOutbox.accountId, accountId))
        );

        expect(suppressedVerdict.body).toEqual({
          blocks: [
            {
              id: "recipient_suppressed",
              message:
                "gone@northwind.example bounced before because the address doesn't exist. Remove it to send.",
              overridable: false,
            },
          ],
          warnings: [],
        });
        expect(refused).toEqual({
          status: 422,
          body: {
            _tag: "RecipientSuppressed",
            message:
              "gone@northwind.example bounced before because the address doesn't exist. Remove it to send.",
          },
        });
        expect(warned.body).toEqual({
          blocks: [],
          warnings: [
            {
              id: "fake_reply",
              message:
                "The subject starts like a reply, but this is a new conversation.",
            },
          ],
        });
        expect(acknowledged.status).toBe(202);
        expect(riskyVerdict.body.blocks).toEqual([
          {
            id: "unsafe_link",
            message:
              "Google Web Risk flags malware.testing.google.test as unsafe.",
            overridable: true,
          },
        ]);
        expect(unconfirmed.status).toBe(409);
        expect(unconfirmed.body._tag).toBe("SendNeedsConfirmation");
        expect(
          unconfirmed.body.blocks.map((block: { id: string }) => block.id)
        ).toEqual(["unsafe_link"]);
        expect(confirmed.status).toBe(202);
        expect(webRiskCalls).toHaveLength(1);
        expect(sent).toHaveLength(2);

        const missing = yield* Effect.all([
          verdict("mcmp_missing"),
          call("/v1/mail/sending-health/verdict", {
            method: "POST",
            body: JSON.stringify({
              _tag: "reply",
              threadId: "mthr_missing",
              reply: {
                draftId: "mdrf_missing",
                body: "Thanks",
                recipients: { to: ["ada@example.com"], cc: [] },
                gapValues: {},
              },
            }),
          }),
        ]);
        expect(missing.map(({ status }) => status)).toEqual([404, 404]);
      }).pipe(Effect.scoped)
  );
});
