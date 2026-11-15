import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { NotifyMailbox } from "@avazal/mail/services/sync/notify-mailbox";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { ApiHarness } from "../api-client";
import {
  API_ORIGIN,
  accountState,
  connectWithSession,
  events,
} from "../worker/worker-harness";

it.live(ApiHarness, 60_000)("inbox threads", (it) => {
  it.effect("lists tabbed threads, opens a thread, and skips a sender", () =>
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
        to: "lin@example.com",
        subject: "Only sent",
        text: "Not in inbox",
        labelIds: ["SENT"],
        internalDate: Date.now() - 120_000,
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
      const call = (path: string, init: RequestInit = {}) =>
        Effect.promise(async () => {
          const response = await fetch(
            new Request(`${API_ORIGIN}${path}`, {
              ...init,
              headers: {
                cookie: session.jar.header(),
                "content-type": "application/json",
              },
            })
          );
          const text = await response.text();
          return {
            status: response.status,
            body: text === "" ? undefined : JSON.parse(text),
          };
        });
      const inbox = yield* call("/v1/mail/threads?tab=other&limit=10");
      const needsReply = yield* call("/v1/mail/threads?tab=needs_reply");
      const anonymous = yield* Effect.promise(
        async () =>
          (await fetch(new Request(`${API_ORIGIN}/v1/mail/threads`))).status
      );
      const newerId = inbox.body.threads[0].id as string;
      const detail = yield* call(`/v1/mail/threads/${newerId}`);
      const missing = yield* call("/v1/mail/threads/mthr_missing");
      const details = yield* call(
        `/v1/mail/thread-details?ids=${newerId},mthr_missing,${newerId}`
      );
      const tooMany = yield* call(
        `/v1/mail/thread-details?ids=${Array.from({ length: 26 }, (_, index) => `mthr_${index}`).join(",")}`
      );
      expect(details.status).toBe(200);
      expect(details.body).toEqual([detail.body]);
      expect(tooMany.status).toBe(400);

      expect(
        inbox.body.mailboxes.map(
          ({
            id,
            status,
            email,
          }: {
            id: string;
            status: string;
            email: string;
          }) => ({
            id,
            status,
            email,
          })
        )
      ).toEqual([
        { id: accountId, status: "Live", email: "owner@example.com" },
      ]);
      expect(
        inbox.body.threads.map(
          ({
            subject,
            from,
            fromEmail,
            unread,
            tab,
          }: Record<string, unknown>) => ({
            subject,
            from,
            fromEmail,
            unread,
            tab,
          })
        )
      ).toEqual([
        {
          subject: "Newer",
          from: "Grace",
          fromEmail: "grace@example.com",
          unread: true,
          tab: "other",
        },
        {
          subject: "Older",
          from: "Ada",
          fromEmail: "ada@example.com",
          unread: true,
          tab: "other",
        },
      ]);
      expect(inbox.body.counts).toEqual({
        needs_reply: 0,
        updates: 0,
        other: 2,
      });
      expect(needsReply.body.threads).toEqual([]);
      expect(anonymous).toBe(401);
      expect(detail.status).toBe(200);
      expect(
        detail.body.messages.map(
          ({ from, fromEmail, text, fromOwner }: Record<string, unknown>) => ({
            from,
            fromEmail,
            text,
            fromOwner,
          })
        )
      ).toEqual([
        {
          from: "Grace",
          fromEmail: "grace@example.com",
          text: "Second",
          fromOwner: false,
        },
      ]);
      expect(missing.status).toBe(404);
    }).pipe(Effect.scoped)
  );
});
