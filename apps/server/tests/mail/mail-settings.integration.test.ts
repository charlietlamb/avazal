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
  it.effect("lists mailboxes and reimports a mailbox", () =>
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
            calendar: "missing",
          },
        },
      ]);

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
