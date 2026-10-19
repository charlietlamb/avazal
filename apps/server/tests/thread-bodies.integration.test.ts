import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailMessage, mailMessageBody, mailThread } from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { eq, inArray } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { makeFetch } from "../src/app";
import {
  makePushVerifier,
  PushVerifier,
} from "../src/routes/webhooks/push-verifier";
import {
  accountState,
  connectWithSession,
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

const utf8 = (text: string) => Buffer.from(text).toString("base64url");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64url");

interface OpenedMessage {
  readonly html: string | null;
  readonly text: string;
}

it.live(Harness, 60_000)("thread bodies on open", (it) => {
  it.effect("fetches a missing body on open and refetches stale formats", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const db = yield* Database;
      const fetch = yield* makeFetch;
      yield* fake.deliver({
        from: "PostHog <digest@posthog.example>",
        subject: "Weekly digest",
        text: "",
        snippet: "What&#39;s new with your data this week?",
        internalDate: Date.now() - 60_000,
        attachments: { "att-logo": PNG },
        payload: {
          mimeType: "multipart/related",
          parts: [
            {
              mimeType: "text/html",
              headers: [{ name: "Content-Type", value: "text/html" }],
              body: {
                data: utf8(
                  '<h1>What&#39;s new</h1><img src="cid:logo@posthog">'
                ),
              },
            },
            {
              mimeType: "image/png",
              filename: "logo.png",
              headers: [{ name: "Content-ID", value: "<logo@posthog>" }],
              body: { attachmentId: "att-logo" },
            },
          ],
        },
      });
      const { accountId, session } = yield* connectWithSession("bodies");
      yield* eventually(
        accountState(accountId),
        (state) => state?.status === "Live"
      );
      const [thread] = yield* Effect.promise(() =>
        db
          .select({ id: mailThread.id, snippet: mailThread.snippet })
          .from(mailThread)
          .where(eq(mailThread.accountId, accountId))
      );
      const bodyRows = () =>
        Effect.promise(() =>
          db
            .select({ format: mailMessageBody.format })
            .from(mailMessageBody)
            .innerJoin(
              mailMessage,
              eq(mailMessage.id, mailMessageBody.messageId)
            )
            .where(eq(mailMessage.accountId, accountId))
        );
      const open = () =>
        Effect.promise(async () => {
          const response = await fetch(
            new Request(`${API}/v1/mail/threads/${thread?.id}`, {
              headers: { cookie: session.jar.header() },
            })
          );
          const detail = (await response.json()) as {
            readonly messages: readonly OpenedMessage[];
          };
          return detail.messages.map(({ html, text }) => ({ html, text }));
        });

      const accountMessages = db
        .select({ id: mailMessage.id })
        .from(mailMessage)
        .where(eq(mailMessage.accountId, accountId));
      yield* Effect.promise(() =>
        db
          .delete(mailMessageBody)
          .where(inArray(mailMessageBody.messageId, accountMessages))
      );
      const beforeOpen = yield* bodyRows();
      const opened = yield* open();
      const afterOpen = yield* bodyRows();
      yield* Effect.promise(() =>
        db
          .update(mailMessageBody)
          .set({ format: 1, sealedHtml: null })
          .where(inArray(mailMessageBody.messageId, accountMessages))
      );
      const reopened = yield* open();
      const afterReopen = yield* bodyRows();

      const expected = [
        {
          html: '<h1>What&#39;s new</h1><img src="data:image/png;base64,iVBORw==">',
          text: "What's new",
        },
      ];
      expect(thread?.snippet).toBe("What's new with your data this week?");
      expect(beforeOpen).toEqual([]);
      expect(opened).toEqual(expected);
      expect(afterOpen).toEqual([{ format: 2 }]);
      expect(reopened).toEqual(expected);
      expect(afterReopen).toEqual([{ format: 2 }]);
    }).pipe(Effect.scoped)
  );
});
