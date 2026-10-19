import { expect } from "bun:test";
import { GmailFake } from "@avazal/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import { accountState, connectWithSession, eventually } from "./worker-harness";

it.live(ApiHarness, 60_000)("compose send", (it) => {
  it.effect(
    "sends a compose draft once to every recipient and then removes it",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const { accountId, session } = yield* connectWithSession("sender");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        yield* fake.setSignature("<div>Olive</div>");
        const call = yield* apiClient(session);
        const create = (body: Record<string, unknown>) =>
          Effect.map(
            call("/v1/mail/compose", {
              method: "POST",
              body: JSON.stringify(body),
            }),
            (response) => response.body.id as string
          );
        const send = (id: string) =>
          call(`/v1/mail/compose/${id}/send`, { method: "POST" });
        const sentBefore = (yield* fake.sent()).length;

        const ready = yield* create({
          to: ["Ada <ada@example.com>"],
          cc: ["grace@example.com"],
          bcc: ["Audit <audit@example.com>"],
          subject: "Launch plan",
          body: "Here is the plan.",
        });
        const sent = yield* send(ready);
        const [outbound] = (yield* fake.sent()).slice(sentBefore);
        const afterSend = yield* call(`/v1/mail/compose/${ready}`);
        const resend = yield* send(ready);

        expect(sent.status).toBe(204);
        expect({
          to: outbound?.to,
          cc: outbound?.cc,
          bcc: outbound?.bcc,
          subject: outbound?.subject,
          text: outbound?.text,
          labelIds: outbound?.labelIds,
        }).toEqual({
          to: "Ada <ada@example.com>",
          cc: "grace@example.com",
          bcc: "Audit <audit@example.com>",
          subject: "Launch plan",
          text: "Here is the plan.\n\n-- \nOlive",
          labelIds: ["SENT"],
        });
        expect(afterSend.status).toBe(404);
        expect(resend.status).toBe(404);

        const broken = {
          to: ["not an email", "ada@example.com"],
          cc: [],
          bcc: ["audit@example"],
          subject: "Broken",
          body: "",
        };
        const rejectedCreate = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify(broken),
        });
        const empty = yield* create({
          to: [],
          cc: [],
          bcc: ["audit@example.com"],
          subject: "Nobody",
          body: "",
        });
        const rejectedSave = yield* call(`/v1/mail/compose/${empty}`, {
          method: "PUT",
          body: JSON.stringify(broken),
        });
        const kept = yield* call(`/v1/mail/compose/${empty}`);
        const rejectedEmpty = yield* send(empty);

        expect(
          [rejectedCreate, rejectedSave].map(({ status }) => status)
        ).toEqual([400, 400]);
        expect(
          [rejectedCreate, rejectedSave].map(({ body }) => body._tag)
        ).toEqual(["HttpApiDecodeError", "HttpApiDecodeError"]);
        expect({
          status: kept.status,
          to: kept.body.to,
          bcc: kept.body.bcc,
          subject: kept.body.subject,
        }).toEqual({
          status: 200,
          to: [],
          bcc: ["audit@example.com"],
          subject: "Nobody",
        });
        expect(rejectedEmpty).toEqual({
          status: 400,
          body: { _tag: "InvalidRecipients", invalid: [] },
        });

        const contested = yield* create({
          to: ["lin@example.com"],
          cc: [],
          bcc: [],
          subject: "Once",
          body: "Only once.",
        });
        const sentBeforeRace = (yield* fake.sent()).length;
        const raced = yield* Effect.all([send(contested), send(contested)], {
          concurrency: "unbounded",
        });
        const raceSends = (yield* fake.sent()).slice(sentBeforeRace);

        expect(raced.map(({ status }) => status).sort()).toEqual([204, 404]);
        expect(raceSends.map(({ subject }) => subject)).toEqual(["Once"]);
        expect(
          (yield* call("/v1/mail/compose")).body.map(
            ({ subject }: { subject: string }) => subject
          )
        ).toEqual(["Nobody"]);
      }).pipe(Effect.scoped)
  );
});
