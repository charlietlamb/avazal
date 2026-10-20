import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  composeDraft,
  mailMessage,
  mailMessageBody,
  mailThread,
} from "@avazal/db/schema";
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
const DATE_LINE = /^Date: /;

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
      expect(afterOpen).toEqual([{ format: 3 }]);
      expect(reopened).toEqual(expected);
      expect(afterReopen).toEqual([{ format: 3 }]);
    }).pipe(Effect.scoped)
  );
});

it.live(Harness, 60_000)("received attachments", (it) => {
  it.effect(
    "lists received attachments without inline images, downloads one, and forwards it",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const db = yield* Database;
        const fetch = yield* makeFetch;
        yield* fake.deliver({
          from: "Maya <maya@fund.example>",
          subject: "Signed term sheet",
          text: "",
          internalDate: Date.now() - 60_000,
          attachments: { "att-logo": PNG, "att-pdf": utf8("%PDF-1.7 signed") },
          payload: {
            mimeType: "multipart/mixed",
            parts: [
              {
                mimeType: "text/html",
                headers: [{ name: "Content-Type", value: "text/html" }],
                body: { data: utf8('<p>Signed.</p><img src="cid:logo@fund">') },
              },
              {
                mimeType: "image/png",
                filename: "logo.png",
                headers: [
                  { name: "Content-ID", value: "<logo@fund>" },
                  { name: "Content-Disposition", value: "inline" },
                ],
                body: { attachmentId: "att-logo", size: 4 },
              },
              {
                mimeType: "application/pdf",
                filename: "Term sheet – signed.pdf",
                headers: [{ name: "Content-Disposition", value: "attachment" }],
                body: { attachmentId: "att-pdf", size: 15 },
              },
            ],
          },
        });
        const { accountId, session } = yield* connectWithSession("received");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const [thread] = yield* Effect.promise(() =>
          db
            .select({ id: mailThread.id })
            .from(mailThread)
            .where(eq(mailThread.accountId, accountId))
        );
        const get = (path: string) =>
          Effect.promise(async () =>
            fetch(
              new Request(`${API}${path}`, {
                headers: { cookie: session.jar.header() },
              })
            )
          );
        const detail = yield* Effect.promise(async () => {
          const response = await fetch(
            new Request(`${API}/v1/mail/threads/${thread?.id}`, {
              headers: { cookie: session.jar.header() },
            })
          );
          return (await response.json()) as {
            readonly messages: readonly {
              readonly id: string;
              readonly attachments: readonly unknown[];
            }[];
          };
        });
        const [message] = detail.messages;
        const download = yield* get(
          `/v1/mail/messages/${message?.id}/attachments/0`
        );
        const bytes = yield* Effect.promise(() => download.text());
        const missing = yield* get(
          `/v1/mail/messages/${message?.id}/attachments/1`
        );
        const foreign = yield* get("/v1/mail/messages/mmsg_nope/attachments/0");
        const forwarded = yield* Effect.promise(async () => {
          const response = await fetch(
            new Request(`${API}/v1/mail/messages/${message?.id}/forward`, {
              method: "POST",
              headers: {
                cookie: session.jar.header(),
                "content-type": "application/json",
              },
              body: JSON.stringify({ timeZone: "UTC" }),
            })
          );
          return {
            status: response.status,
            body: (await response.json()) as {
              readonly subject: string;
              readonly body: string;
              readonly to: readonly string[];
              readonly attachments: readonly {
                readonly key: string;
                readonly filename: string;
              }[];
            },
          };
        });

        expect(message?.attachments).toEqual([
          {
            filename: "Term sheet – signed.pdf",
            contentType: "application/pdf",
            size: 15,
          },
        ]);
        expect({
          status: download.status,
          type: download.headers.get("content-type"),
          disposition: download.headers.get("content-disposition"),
          bytes,
        }).toEqual({
          status: 200,
          type: "application/pdf",
          disposition:
            "attachment; filename=\"Term sheet _ signed.pdf\"; filename*=UTF-8''Term%20sheet%20%E2%80%93%20signed.pdf",
          bytes: "%PDF-1.7 signed",
        });
        const storedDrafts = yield* Effect.promise(() =>
          db.select({ id: composeDraft.id }).from(composeDraft)
        );
        expect([missing.status, foreign.status]).toEqual([404, 404]);
        expect(storedDrafts).toEqual([]);
        expect({
          status: forwarded.status,
          subject: forwarded.body.subject,
          to: forwarded.body.to,
          header: forwarded.body.body.split("\n").slice(2, 5),
          files: forwarded.body.attachments.map(({ filename }) => filename),
        }).toEqual({
          status: 200,
          subject: "Fwd: Signed term sheet",
          to: [],
          header: [
            "---------- Forwarded message ---------",
            "From: Maya <maya@fund.example>",
            expect.stringMatching(DATE_LINE),
          ],
          files: ["Term sheet – signed.pdf"],
        });
      }).pipe(Effect.scoped)
  );
});
