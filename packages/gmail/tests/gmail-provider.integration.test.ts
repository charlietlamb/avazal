import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import {
  MessageId,
  type ResolvedEmail,
} from "@avazal/mail/domain/mime/outgoing";
import { MailProvider } from "@avazal/mail/ports/mail-provider";
import { AttachmentKey } from "@avazal/schema/mail/content/attachment";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Duration, Effect, Exit, Fiber, Option, TestClock } from "effect";
import {
  connectAccount,
  connections,
  ProviderHarness,
} from "./provider-harness";

const recipient = (email: string, name?: string) => ({
  email: EmailAddress.make(email),
  ...(name === undefined ? {} : { name }),
});

const outgoing = (overrides: Partial<ResolvedEmail>): ResolvedEmail => ({
  from: recipient("owner@example.com", "Olive Owner"),
  to: [recipient("maya@fund.example")],
  cc: [],
  bcc: [],
  subject: "Hi",
  body: { text: "Yes." },
  messageId: MessageId.make("<mmid_default@example.com>"),
  attachments: [],
  ...overrides,
});

const DATE_LINE = /^Date: \w{3}, \d{2} \w{3} \d{4} \d{2}:\d{2}:\d{2} \+0000$/;

const file = (filename: string, contentType: string, bytes: Uint8Array) => ({
  key: AttachmentKey.make("org/org_1/att_1"),
  filename,
  contentType,
  size: bytes.byteLength,
  bytes,
});

it.layer(ProviderHarness)("GmailProviderLive over GmailFake", (it) => {
  it.effect("decodes headers, bodies, pages, and history into the port", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const provider = yield* MailProvider;
      const { accountId } = yield* connectAccount("decode");
      const mailbox = provider.mailbox(accountId, "realtime");
      const before = yield* mailbox.profile();

      yield* fake.deliver({
        from: "Ada <ada@example.com>",
        cc: "Bo <bo@example.com>",
        headers: {
          "List-Unsubscribe": "<mailto:unsubscribe@example.com>",
          "X-Not-Captured": "ignored",
        },
        subject: "Plain",
        text: "Plain body",
        internalDate: 1000,
      });
      yield* fake.deliver({
        from: "Grace <grace@example.com>",
        subject: "Rich",
        text: "Rich body",
        html: "<p>Rich body</p>",
        labelIds: ["INBOX", "STARRED"],
        internalDate: 2000,
      });
      const page = yield* mailbox.listPage({ pageSize: 50 });
      const headers = yield* mailbox.fetchMessages(page.providerMessageIds);
      const [rich] = yield* mailbox.fetchBodies(["1800000002"]);
      const changes = yield* mailbox.pullChanges(before.cursor);

      expect(before).toEqual({
        email: "owner@example.com",
        cursor: { _tag: "Gmail", historyId: 1000n },
      });
      expect(page).toEqual({
        providerMessageIds: ["1800000002", "1800000001"],
        nextPageToken: undefined,
      });
      expect(headers).toEqual([
        {
          providerMessageId: "1800000002",
          providerThreadId: "1800000002",
          cc: "",
          headers: { "message-id": "<1800000002@fake.gmail>" },
          labelIds: ["INBOX", "STARRED"],
          from: "Grace <grace@example.com>",
          to: "owner@example.com",
          subject: "Rich",
          snippet: "Rich body",
          internalDate: new Date(2000),
          gmailHistoryId: "1002",
        },
        {
          providerMessageId: "1800000001",
          providerThreadId: "1800000001",
          cc: "Bo <bo@example.com>",
          headers: {
            "message-id": "<1800000001@fake.gmail>",
            "list-unsubscribe": "<mailto:unsubscribe@example.com>",
          },
          labelIds: ["INBOX", "UNREAD"],
          from: "Ada <ada@example.com>",
          to: "owner@example.com",
          subject: "Plain",
          snippet: "Plain body",
          internalDate: new Date(1000),
          gmailHistoryId: "1001",
        },
      ]);
      expect(rich?.body).toEqual({
        files: [],
        text: "Rich body",
        html: "<p>Rich body</p>",
      });
      expect(changes).toEqual({
        additions: new Map([
          ["1800000001", "1001"],
          ["1800000002", "1002"],
        ]),
        upserted: ["1800000001", "1800000002"],
        deleted: [],
        relabeled: [],
        cursor: { _tag: "Gmail", historyId: 1002n },
        next: undefined,
      });
    })
  );

  it.effect(
    "pages long history, each page ending on the last change it read",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const provider = yield* MailProvider;
        const mailbox = provider.mailbox(
          (yield* connectAccount("history-pages")).accountId,
          "realtime"
        );
        const { cursor } = yield* mailbox.profile();
        const delivered = yield* Effect.forEach(
          Array.from({ length: 499 }),
          (_, index) =>
            fake.deliver({
              from: "a@example.com",
              subject: `${index}`,
              text: "x",
              ...(index === 0 && { labelIds: ["UNREAD"] }),
            })
        );
        yield* fake.modify(delivered[0]?.id ?? "", { remove: ["UNREAD"] });
        yield* fake.modify(delivered[0]?.id ?? "", { add: ["INBOX"] });
        yield* fake.modify(delivered[1]?.id ?? "", { add: ["STARRED"] });
        yield* fake.modify(delivered[1]?.id ?? "", { remove: ["STARRED"] });

        const first = yield* mailbox.pullChanges(cursor);
        const moved = delivered[0]?.id ?? "";
        const fresh = delivered[2]?.id ?? "";
        const [movedHeader, freshHeader] = yield* mailbox.fetchMessages([
          moved,
          fresh,
        ]);
        const rest = yield* mailbox.pullChanges(cursor, first.next);

        expect(first.additions?.get(moved)).toBe(String(cursor.historyId + 1n));
        expect(movedHeader?.labelIds).toContain("INBOX");
        expect(movedHeader?.gmailHistoryId).toBe(
          String(cursor.historyId + 501n)
        );
        expect(freshHeader?.gmailHistoryId).toBe(first.additions?.get(fresh));

        expect([first.upserted.length, first.cursor]).toEqual([
          499,
          { _tag: "Gmail", historyId: cursor.historyId + 500n },
        ]);
        expect(first.relabeled).toEqual([]);
        expect([rest.upserted, rest.cursor, rest.next]).toEqual([
          [],
          { _tag: "Gmail", historyId: cursor.historyId + 503n },
          undefined,
        ]);
        expect(rest.additions).toEqual(new Map());
        expect(rest.relabeled).toEqual([
          {
            providerMessageId: moved,
            added: ["INBOX"],
            removed: [],
          },
          {
            providerMessageId: delivered[1]?.id,
            added: [],
            removed: ["STARRED"],
          },
        ]);
      })
  );

  it.effect(
    "decodes snippets and resolves inline cid images through attachments.get",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const provider = yield* MailProvider;
        const { accountId } = yield* connectAccount("inline");
        const mailbox = provider.mailbox(accountId, "realtime");
        const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64url");
        const delivered = yield* fake.deliver({
          from: "PostHog <digest@posthog.example>",
          subject: "Weekly digest",
          text: "",
          snippet: "What&#39;s new with your data this week?",
          attachments: { "att-logo": png },
          payload: {
            mimeType: "multipart/related",
            parts: [
              {
                mimeType: "text/html",
                headers: [
                  { name: "Content-Type", value: "text/html; charset=utf-8" },
                ],
                body: {
                  data: Buffer.from(
                    '<p>What&#39;s new</p><img src="cid:logo@posthog">'
                  ).toString("base64url"),
                },
              },
              {
                mimeType: "image/png",
                filename: "logo.png",
                headers: [{ name: "Content-ID", value: "<logo@posthog>" }],
                body: { attachmentId: "att-logo", size: 4 },
              },
            ],
          },
        });

        const [fetched] = yield* mailbox.fetchBodies([delivered.id]);
        const attachmentGets = (yield* fake.requests()).filter((request) =>
          request.path.includes("/attachments/")
        );

        expect(fetched?.snippet).toBe("What's new with your data this week?");
        expect(fetched?.body).toEqual({
          files: [],
          html: '<p>What&#39;s new</p><img src="data:image/png;base64,iVBORw==">',
          text: "What's new",
        });
        expect(attachmentGets).toHaveLength(1);
      })
  );

  it.effect(
    "sends a 10 MB attachment through the upload endpoint and Gmail decodes the bytes intact",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const provider = yield* MailProvider;
        const mailbox = provider.mailbox(
          (yield* connectAccount("upload")).accountId,
          "realtime"
        );
        const bytes = new Uint8Array(10 * 1024 * 1024).map(
          (_, index) => (index * 31) % 251
        );

        const sent = yield* mailbox.send(
          outgoing({
            subject: "Site survey",
            threading: { providerThreadId: "thread-survey" },
            messageId: MessageId.make("<mmid_upload@example.com>"),
            attachments: [
              file("Site survey – März.pdf", "application/pdf", bytes),
            ],
          })
        );
        const sends = (yield* fake.requests()).filter(({ path }) =>
          path.includes("/messages/send")
        );
        const outbound = (yield* fake.sent()).at(-1);
        const [fetched] = yield* mailbox.fetchAttachments(
          sent.providerMessageId
        );

        expect([sends.at(-1)?.path, sends.at(-1)?.query]).toEqual([
          "/upload/gmail/v1/users/me/messages/send",
          "?uploadType=multipart",
        ]);
        expect(outbound?.threadId).toBe("thread-survey");
        expect(outbound?.text).toBe("Yes.");
        expect(
          outbound?.files.map(({ filename, contentType }) => ({
            filename,
            contentType,
          }))
        ).toEqual([
          {
            filename: "Site survey – März.pdf",
            contentType: "application/pdf",
          },
        ]);
        expect(
          Buffer.from(outbound?.files[0]?.data ?? "", "base64url").equals(
            Buffer.from(bytes)
          )
        ).toBe(true);
        expect(fetched?.filename).toBe("Site survey – März.pdf");
        expect(
          Buffer.from(fetched?.bytes ?? []).equals(Buffer.from(bytes))
        ).toBe(true);
      })
  );

  it.effect(
    "sends a small attachment inline with an RFC 2231 filename and the exact raw MIME",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const provider = yield* MailProvider;
        const mailbox = provider.mailbox(
          (yield* connectAccount("small-file")).accountId,
          "realtime"
        );

        yield* mailbox.send(
          outgoing({
            messageId: MessageId.make("<mmid_small@example.com>"),
            attachments: [
              file(
                "Résumé – Q3.txt",
                "text/plain",
                new TextEncoder().encode("hi")
              ),
            ],
          })
        );
        const sends = (yield* fake.requests()).filter(({ path }) =>
          path.includes("/messages/send")
        );
        const outbound = (yield* fake.sent()).at(-1);
        const lines = (outbound?.raw ?? "").split("\r\n");
        const boundary = "=_avz_mixed_mmid_small_example_com";

        expect(sends.at(-1)?.path).toBe("/gmail/v1/users/me/messages/send");
        expect(lines.find((line) => line.startsWith("Date: "))).toMatch(
          DATE_LINE
        );
        expect(lines.filter((line) => !line.startsWith("Date: "))).toEqual([
          "From: Olive Owner <owner@example.com>",
          "To: maya@fund.example",
          "Subject: Hi",
          "Message-ID: <mmid_small@example.com>",
          "MIME-Version: 1.0",
          `Content-Type: multipart/mixed; boundary="${boundary}"`,
          "",
          `--${boundary}`,
          "Content-Type: text/plain; charset=UTF-8",
          "Content-Transfer-Encoding: 7bit",
          "",
          "Yes.",
          `--${boundary}`,
          "Content-Type: text/plain;",
          ' name="R_sum_ _ Q3.txt"',
          "Content-Transfer-Encoding: base64",
          "Content-Disposition: attachment;",
          ' filename="R_sum_ _ Q3.txt";',
          " filename*=UTF-8''R%C3%A9sum%C3%A9%20%E2%80%93%20Q3.txt",
          "",
          "aGk=",
          `--${boundary}--`,
        ]);
        expect(
          outbound?.files.map(({ filename, contentType, data }) => [
            filename,
            contentType,
            Buffer.from(data, "base64url").toString(),
          ])
        ).toEqual([["Résumé – Q3.txt", "text/plain", "hi"]]);
      })
  );

  it.effect("keeps a line break in a header value from adding headers", () =>
    Effect.gen(function* () {
      const provider = yield* MailProvider;
      const mailbox = provider.mailbox(
        (yield* connectAccount("crlf")).accountId,
        "realtime"
      );

      const sent = yield* mailbox.send(
        outgoing({
          to: [
            recipient("friend@example.com", "Friend\r\nBcc: thief@example.com"),
          ],
          subject: "Hi\r\nX-Injected: yes",
          messageId: MessageId.make("<mmid_crlf@example.com>"),
        })
      );
      const [stored] = yield* mailbox.fetchMessages([sent.providerMessageId]);

      expect(stored?.to).toBe(
        '"Friend Bcc: thief@example.com" <friend@example.com>'
      );
      expect(stored?.subject).toBe("Hi X-Injected: yes");
      expect(stored?.labelIds).toContain("SENT");
    })
  );

  it.effect(
    "sends a threaded reply with Cc and Bcc and reads the primary send-as signature as text",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const provider = yield* MailProvider;
        const mailbox = provider.mailbox(
          (yield* connectAccount("reply")).accountId,
          "realtime"
        );
        const signatureOf = Effect.map(
          mailbox.sendAs(),
          ([primary]) => primary.signature
        );
        const before = yield* signatureOf;
        yield* fake.setSignature("<div><b>Olive</b><br>Acme</div>");

        const sent = yield* mailbox.send(
          outgoing({
            to: [recipient("maya@fund.example", "Maya")],
            cc: [recipient("sam@acme.test")],
            bcc: [recipient("audit@acme.test")],
            subject: "Re: Térm sheet",
            threading: {
              providerThreadId: "thread-7",
              inReplyTo: "<m2@fund.example>",
              references: ["<m1@acme.test>", "<m2@fund.example>"],
            },
            messageId: MessageId.make("<mmid_reply@example.com>"),
          })
        );
        const [stored] = yield* mailbox.fetchMessages([sent.providerMessageId]);
        const outbound = (yield* fake.sent()).at(-1);

        expect(before).toBe(null);
        expect(yield* signatureOf).toBe("Olive\nAcme");
        expect(outbound?.bcc).toBe("audit@acme.test");
        expect(sent.providerThreadId).toBe("thread-7");
        expect({
          to: stored?.to,
          cc: stored?.cc,
          subject: stored?.subject,
          inReplyTo: stored?.headers["in-reply-to"],
          references: stored?.headers.references,
          messageId: stored?.headers["message-id"],
        }).toEqual({
          to: "Maya <maya@fund.example>",
          cc: "sam@acme.test",
          subject: "Re: Térm sheet",
          inReplyTo: "<m2@fund.example>",
          references: "<m1@acme.test> <m2@fund.example>",
          messageId: "<mmid_reply@example.com>",
        });
      })
  );

  it.effect(
    "lists verified send-as aliases with display names, default flag, and text signatures",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const provider = yield* MailProvider;
        const mailbox = provider.mailbox(
          (yield* connectAccount("aliases")).accountId,
          "realtime"
        );
        yield* fake.setSignature("<p>Olive</p>");
        yield* fake.setAliases([
          {
            sendAsEmail: "Sales@Acme.test",
            displayName: "Acme Sales",
            isDefault: true,
            signature: "<div>Acme <b>Sales</b></div>",
            verificationStatus: "accepted",
          },
          {
            sendAsEmail: "olive@home.example",
            displayName: "Olive O.",
            verificationStatus: "accepted",
          },
          {
            sendAsEmail: "pending@acme.test",
            displayName: "Not yet",
            verificationStatus: "pending",
          },
        ]);

        const aliases = yield* mailbox
          .sendAs()
          .pipe(Effect.ensuring(fake.setAliases([])));

        expect(
          aliases.map(
            ({ email, displayName, isDefault, isPrimary, signature }) => ({
              email,
              displayName,
              isDefault,
              isPrimary,
              signature,
            })
          )
        ).toEqual([
          {
            email: EmailAddress.make("owner@example.com"),
            displayName: "",
            isDefault: false,
            isPrimary: true,
            signature: "Olive",
          },
          {
            email: EmailAddress.make("sales@acme.test"),
            displayName: "Acme Sales",
            isDefault: true,
            isPrimary: false,
            signature: "Acme Sales",
          },
          {
            email: EmailAddress.make("olive@home.example"),
            displayName: "Olive O.",
            isDefault: false,
            isPrimary: false,
            signature: null,
          },
        ]);
      })
  );

  it.effect(
    "finds a sent message by its Message-ID and returns None for an unknown one",
    () =>
      Effect.gen(function* () {
        const provider = yield* MailProvider;
        const mailbox = provider.mailbox(
          (yield* connectAccount("find")).accountId,
          "realtime"
        );
        const messageId = MessageId.make("<mmid_find@example.com>");

        const sent = yield* mailbox.send(
          outgoing({ messageId, body: { text: "Hi", html: "<p>Hi</p>" } })
        );
        const found = yield* mailbox.findByMessageId(messageId);
        const missing = yield* mailbox.findByMessageId(
          MessageId.make("<mmid_never@example.com>")
        );
        const [body] = yield* mailbox.fetchBodies([sent.providerMessageId]);

        expect(found).toEqual(Option.some(sent));
        expect(missing).toEqual(Option.none());
        expect(body?.body).toEqual({
          files: [],
          text: "Hi",
          html: "<p>Hi</p>",
        });
      })
  );

  it.effect(
    "never retries messages.send on a transient failure, so a reply cannot go out twice",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const provider = yield* MailProvider;
        const mailbox = provider.mailbox(
          (yield* connectAccount("send-once")).accountId,
          "realtime"
        );
        const sendCalls = Effect.map(
          fake.requests(),
          (requests) =>
            requests.filter((request) =>
              request.path.endsWith("/messages/send")
            ).length
        );
        const sentBefore = (yield* fake.sent()).length;
        const callsBefore = yield* sendCalls;

        yield* fake.failNext("/messages/send", 503);
        const failure = yield* Effect.flip(mailbox.send(outgoing({})));

        expect(failure._tag).toBe("Transient");
        expect((yield* sendCalls) - callsBefore).toBe(1);
        expect((yield* fake.sent()).length).toBe(sentBefore);
      })
  );

  it.effect("maps expired history to CursorExpired", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const provider = yield* MailProvider;
      const mailbox = provider.mailbox(
        (yield* connectAccount("expired")).accountId,
        "realtime"
      );
      yield* fake.deliver({ from: "a@example.com", subject: "x", text: "x" });

      yield* fake.expireHistory();
      const failure = yield* Effect.flip(
        mailbox.pullChanges({ _tag: "Gmail", historyId: 1000n })
      );

      expect(failure._tag).toBe("CursorExpired");
    })
  );

  it.effect("maps a 429 to RateLimited with the stated retry time", () =>
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const provider = yield* MailProvider;
      const mailbox = provider.mailbox(
        (yield* connectAccount("limited")).accountId,
        "realtime"
      );

      yield* fake.rateLimit("30 seconds");
      const failure = yield* Effect.flip(mailbox.profile());

      expect(failure._tag).toBe("RateLimited");
      expect(
        failure._tag === "RateLimited" && Duration.toMillis(failure.retryAfter)
      ).toBe(30_000);
    })
  );
});

it.layer(ProviderHarness)("GmailProviderLive after revocation", (it) => {
  it.effect(
    "degrades on a failed refresh and requires reauth after three failures and fifteen minutes",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const provider = yield* MailProvider;
        const db = yield* Database;
        const { accountId, sub } = yield* connectAccount("revoked");
        const mailbox = provider.mailbox(accountId, "realtime");
        const statusNow = Effect.promise(async () => {
          const [row] = await db
            .select({ status: mailAccount.status })
            .from(mailAccount)
            .where(eq(mailAccount.id, accountId));
          return row?.status;
        });
        const profileOutcome = Effect.gen(function* () {
          const attempt = yield* Effect.fork(Effect.flip(mailbox.profile()));
          for (;;) {
            const done = yield* Fiber.poll(attempt);
            if (Option.isSome(done)) {
              return Exit.match(done.value, {
                onFailure: () => "defect",
                onSuccess: (error) => error._tag,
              });
            }
            yield* TestClock.adjust(Duration.seconds(5));
            yield* Effect.promise(() => Bun.sleep(10));
          }
        });

        yield* fake.revokeToken();
        connections.control.fail(sub);
        const first = yield* profileOutcome;
        const afterFirst = yield* statusNow;
        const retried = [yield* profileOutcome, yield* profileOutcome];
        yield* TestClock.adjust(Duration.minutes(15));
        const later = yield* profileOutcome;

        expect([first, afterFirst]).toEqual(["Transient", "Degraded"]);
        expect(retried).toEqual(["Transient", "Transient"]);
        expect([later, yield* statusNow]).toEqual([
          "AuthRevoked",
          "ReauthRequired",
        ]);
      })
  );
});
