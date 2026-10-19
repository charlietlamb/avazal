import { expect } from "bun:test";
import { GmailFake } from "@avazal/gmail-fake";
import { NotifyMailbox } from "@avazal/mail/notify-mailbox";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer } from "effect";
import { makeFetch } from "../src/app";
import {
  makePushVerifier,
  PushVerifier,
} from "../src/routes/webhooks/push-verifier";
import {
  accountState,
  connectWithSession,
  events,
  eventually,
  WorkerHarness,
} from "./worker-harness";

const API = "http://127.0.0.1:3003";

const Harness = WorkerHarness.pipe(
  Layer.provideMerge(
    Layer.succeed(
      PushVerifier,
      makePushVerifier({
        jwksUrl: "http://127.0.0.1:9/certs",
        audience: "unused",
        serviceAccount: "unused",
      })
    )
  )
);

it.live(Harness, 60_000)("inbox threads", (it) => {
  it.effect("lists inbox threads newest first with mailbox status", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const notify = yield* NotifyMailbox;
      const fetch = yield* makeFetch;
      const { accountId, session } = yield* connectWithSession("inbox");
      yield* eventually(
        accountState(accountId),
        (state) => state?.status === "Live"
      );

      yield* fake.deliver({
        from: "Ada <ada@example.com>",
        subject: "Older",
        text: "First",
        internalDate: Date.now() - 60_000,
      });
      const newest = yield* fake.deliver({
        from: "Grace <grace@example.com>",
        subject: "Newer",
        text: "Second",
      });
      yield* fake.deliver({
        from: "me@example.com",
        subject: "Only sent",
        text: "Not in inbox",
        labelIds: ["SENT"],
      });
      yield* notify.notify({
        emailAddress: "owner@example.com",
        historyId: newest.historyId + 1,
      });
      yield* eventually(
        events(accountId),
        (rows) =>
          rows.filter((row) => row.type === "message.synced").length === 3
      );
      const inbox = yield* Effect.promise(async () => {
        const response = await fetch(
          new Request(`${API}/v1/mail/threads?limit=10`, {
            headers: { cookie: session.jar.header() },
          })
        );
        return (await response.json()) as {
          mailboxes: { id: string; status: string; email: string }[];
          threads: { subject: string; from: string; unread: boolean }[];
        };
      });
      const anonymous = yield* Effect.promise(
        async () => (await fetch(new Request(`${API}/v1/mail/threads`))).status
      );

      expect(
        inbox.mailboxes.map(({ id, status, email }) => ({ id, status, email }))
      ).toEqual([
        { id: accountId, status: "Live", email: "owner@example.com" },
      ]);
      expect(
        inbox.threads.map(({ subject, from, unread }) => ({
          subject,
          from,
          unread,
        }))
      ).toEqual([
        { subject: "Newer", from: "Grace <grace@example.com>", unread: true },
        { subject: "Older", from: "Ada <ada@example.com>", unread: true },
      ]);
      expect(anonymous).toBe(401);
    }).pipe(Effect.scoped)
  );
});
