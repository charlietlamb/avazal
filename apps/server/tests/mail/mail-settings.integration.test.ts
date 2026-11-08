import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import {
  accountState,
  connectWithSession,
  signUpWithSession,
} from "../worker/worker-harness";

it.live(ApiHarness, 60_000)("mail settings", (it) => {
  it.effect(
    "lists mailboxes and sender rules, removes a rule, reimports a mailbox",
    () =>
      Effect.gen(function* () {
        const { accountId, session } = yield* connectWithSession("settings");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const call = yield* apiClient(session);

        const mailboxes = yield* call("/v1/mail/mailboxes");
        expect(mailboxes.status).toBe(200);
        expect(mailboxes.body).toEqual([
          {
            id: accountId,
            email: "owner@example.com",
            provider: "gmail",
            status: "Live",
            statusReason: null,
            connection: {
              providerId: "gmail",
              accountId: expect.any(String),
            },
            grants: {
              mail: "granted",
              postmaster: "missing",
              calendar: "missing",
            },
          },
        ]);

        const skip = (email: string) =>
          call(`/v1/mail/senders/${encodeURIComponent(email)}/override`, {
            method: "PUT",
            body: JSON.stringify({
              accountId,
              override: { _tag: "SkipInbox" },
            }),
          });
        expect((yield* skip("News@Digest.example")).status).toBe(204);
        expect(
          (yield* call(
            `/v1/mail/senders/${encodeURIComponent("ads@shop.example")}/override`,
            {
              method: "PUT",
              body: JSON.stringify({
                accountId,
                override: { _tag: "Move", tab: "other" },
              }),
            }
          )).status
        ).toBe(204);

        const listed = yield* call("/v1/mail/senders");
        expect(
          listed.body.map(
            (rule: { senderEmail: string; override: unknown }) => ({
              senderEmail: rule.senderEmail,
              override: rule.override,
            })
          )
        ).toEqual([
          {
            senderEmail: "ads@shop.example",
            override: { _tag: "Move", tab: "other" },
          },
          {
            senderEmail: "news@digest.example",
            override: { _tag: "SkipInbox" },
          },
        ]);
        expect(listed.body[0].mailboxEmail).toBe("owner@example.com");

        yield* call(
          `/v1/mail/senders/${encodeURIComponent("news@digest.example")}/override`,
          {
            method: "PUT",
            body: JSON.stringify({ accountId, override: null }),
          }
        );
        const after = yield* call("/v1/mail/senders");
        expect(
          after.body.map((rule: { senderEmail: string }) => rule.senderEmail)
        ).toEqual(["ads@shop.example"]);

        const stranger = yield* apiClient(
          yield* signUpWithSession("settings-stranger")
        );
        const reimport = (client: typeof call, mailboxId: string) =>
          client(`/v1/mail/mailboxes/${mailboxId}/reimport`, {
            method: "POST",
          });
        expect([
          (yield* reimport(call, accountId)).status,
          (yield* reimport(stranger, accountId)).status,
          (yield* reimport(call, "not-a-mailbox")).status,
        ]).toEqual([204, 404, 404]);
      }).pipe(Effect.scoped)
  );
});
