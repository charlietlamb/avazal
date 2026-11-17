import { expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailAccount, mailComposeDraft, mailOutbox } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { ComposeDrafts } from "@avazal/mail/repositories/sealing/sealed-drafts";
import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import {
  ForwardAttachments,
  ForwardAttachmentsLive,
  type ForwardedMessage,
} from "@avazal/mail/services/attachments/forward-attachments";
import type { Attachment } from "@avazal/schema/mail/content/attachment";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq } from "drizzle-orm";
import { Duration, Effect } from "effect";
import type { ApiCall } from "../../api-client";
import { ApiHarness, apiClient, apiHarness } from "../../api-client";
import { openedOutboxes } from "../../security/sealed-mail";
import { signedIn } from "../../send/send-api-calls";
import {
  accountState,
  connectWithSession,
  TEST_OUTBOX_CONFIG,
} from "../../worker/worker-harness";

const MB = 1024 * 1024;
const ATTACHMENT_KEY = /^org\/[^/]+\/att_[0-9a-z]{20}$/;
const UPLOAD_SEND =
  "/upload/gmail/v1/users/me/messages/send?uploadType=multipart";

const putBytes = (
  call: ApiCall,
  upload: { url: string; headers: Record<string, string> },
  bytes: Uint8Array
) =>
  Effect.map(
    call(upload.url, {
      method: "PUT",
      headers: upload.headers,
      body: new Blob([Buffer.from(bytes)]),
    }),
    ({ status }) => status
  );

const ownerOf = (accountId: MailAccountId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => {
      const [row] = await db
        .select({
          organizationId: mailAccount.organizationId,
          userId: mailAccount.userId,
        })
        .from(mailAccount)
        .where(eq(mailAccount.id, accountId));
      return {
        organizationId: row?.organizationId ?? "",
        userId: row?.userId ?? "",
      };
    })
  );

const onlyAccount = Effect.flatMap(Database, (db) =>
  Effect.promise(async () => {
    const [row] = await db.select({ id: mailAccount.id }).from(mailAccount);
    return toMailAccountId(row?.id);
  })
);

const draftAttachments = (id: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          id: mailComposeDraft.id,
          accountId: mailComposeDraft.accountId,
          attachments: mailComposeDraft.attachments,
        })
        .from(mailComposeDraft)
        .where(eq(mailComposeDraft.id, id))
    )
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.flatMap(SealedTables, (sealed) => sealed.open(ComposeDrafts, rows))
    ),
    Effect.map((rows) => rows.map(({ attachments }) => ({ attachments })))
  );

const outboxRows = (subject: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() => db.select().from(mailOutbox));
    const opened = yield* openedOutboxes(rows);
    return opened
      .filter(({ message }) => message.subject === subject)
      .map((row) => ({
        status: row.status,
        attachments: row.message.attachments,
        providerMessageId: row.providerMessageId,
      }));
  });

const stored = (attachments: readonly Attachment[]) =>
  Effect.flatMap(AttachmentStore, (store) =>
    Effect.forEach(attachments, (attachment) =>
      Effect.map(store.get(attachment.key), (bytes) => ({
        filename: attachment.filename,
        size: attachment.size,
        bytes: bytes.byteLength,
        head: Buffer.from(bytes.slice(0, 8)).toString("hex"),
      }))
    )
  );

const forward = (owner: Session, message: ForwardedMessage) =>
  Effect.flatMap(ForwardAttachments, (forwarding) =>
    forwarding.collect(owner, message)
  ).pipe(Effect.provide(ForwardAttachmentsLive));

const callsFor = (providerMessageId: string, from: number) =>
  Effect.map(
    Effect.flatMap(GmailFake, (fake) => fake.requests()),
    (requests) =>
      requests
        .slice(from)
        .filter(({ path }) => path.includes(providerMessageId))
        .map(({ method, path }) => `${method} ${path}`)
  );

const requestCount = Effect.map(
  Effect.flatMap(GmailFake, (fake) => fake.requests()),
  (requests) => requests.length
);

it.live(ApiHarness, 120_000)("attachments through Gmail", (it) => {
  it.effect(
    "uploads two files, stores their refs, sends over 5 MB through the upload endpoint, and forwards them by store copy",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const { accountId, session } = yield* connectWithSession("attacher");
        yield* eventually(
          accountState(accountId),
          (state) => state?.status === "Live"
        );
        const call = yield* apiClient(session);
        const deck = new Uint8Array(6 * MB).map((_, index) => index % 253);
        const notes = new TextEncoder().encode("Notes for Friday.");
        const presign = (filename: string, contentType: string, size: number) =>
          call("/v1/mail/attachments", {
            method: "POST",
            body: JSON.stringify({ filename, contentType, size }),
          });
        const deckUpload = yield* presign(
          "Q3 deck.pdf",
          "application/pdf",
          deck.byteLength
        );
        const notesUpload = yield* presign(
          "notes – Fri.txt",
          "text/plain",
          notes.byteLength
        );
        const putStatuses = [
          yield* putBytes(call, deckUpload.body, deck),
          yield* putBytes(call, notesUpload.body, notes),
        ];
        const refs = [deckUpload.body.attachment, notesUpload.body.attachment];
        const created = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({
            to: ["Ada <ada@example.com>"],
            cc: [],
            bcc: [],
            subject: "Board pack",
            body: "Attached.",
            attachments: refs,
          }),
        });
        const draftRows = yield* draftAttachments(created.body.id);
        const before = yield* requestCount;
        const sentBefore = (yield* fake.sent()).length;
        const sent = yield* call(`/v1/mail/compose/${created.body.id}/send`, {
          method: "POST",
          body: "{}",
        });
        const [outbound] = (yield* eventually(
          fake.sent(),
          (all) => all.length > sentBefore
        )).slice(sentBefore);
        const rows = yield* eventually(
          outboxRows("Board pack"),
          ([row]) => row?.status === "sent"
        );
        const sends = (yield* fake.requests())
          .slice(before)
          .map(({ path, query }) => `${path}${query}`)
          .filter((path) => path.includes("/messages/send"));

        expect(deckUpload.status).toBe(201);
        expect(deckUpload.body.attachment).toEqual({
          key: deckUpload.body.attachment.key,
          filename: "Q3 deck.pdf",
          contentType: "application/pdf",
          size: 6 * MB,
        });
        expect(deckUpload.body.attachment.key).toMatch(ATTACHMENT_KEY);
        expect(deckUpload.body.headers).toEqual({
          "Content-Type": "application/pdf",
        });
        expect(putStatuses).toEqual([204, 204]);
        expect(created.body.attachments).toEqual(refs);
        expect(draftRows).toEqual([{ attachments: refs }]);
        expect(sent.status).toBe(202);
        expect(sends).toEqual([UPLOAD_SEND]);
        expect(rows).toEqual([
          {
            status: "sent",
            attachments: refs,
            providerMessageId: outbound?.id ?? "",
          },
        ]);
        expect(
          outbound?.files.map(({ filename, contentType, data }) => ({
            filename,
            contentType,
            bytes: Buffer.from(data, "base64url").byteLength,
          }))
        ).toEqual([
          {
            filename: "Q3 deck.pdf",
            contentType: "application/pdf",
            bytes: 6 * MB,
          },
          {
            filename: "notes – Fri.txt",
            contentType: "text/plain",
            bytes: notes.byteLength,
          },
        ]);
        expect(
          Buffer.from(outbound?.files[0]?.data ?? "", "base64url").equals(
            Buffer.from(deck)
          )
        ).toBe(true);
        expect(outbound?.raw).toContain(
          [
            "Content-Type: text/plain;",
            ' name="notes _ Fri.txt"',
            "Content-Transfer-Encoding: base64",
            "Content-Disposition: attachment;",
            ' filename="notes _ Fri.txt";',
            " filename*=UTF-8''notes%20%E2%80%93%20Fri.txt",
            "",
            "Tm90ZXMgZm9yIEZyaWRheS4=",
          ].join("\r\n")
        );

        const owner = yield* ownerOf(accountId);
        const beforeForward = yield* requestCount;
        const forwarded = yield* forward(owner, {
          accountId,
          providerMessageId: outbound?.id ?? "",
        });

        expect(
          forwarded.map(({ key }) => refs.some((ref) => ref.key === key))
        ).toEqual([false, false]);
        expect(
          forwarded.map(({ key, ...rest }) => ({
            ...rest,
            sameOrganization: key.startsWith(`org/${owner.organizationId}/`),
          }))
        ).toEqual([
          {
            filename: "Q3 deck.pdf",
            contentType: "application/pdf",
            size: 6 * MB,
            sameOrganization: true,
          },
          {
            filename: "notes – Fri.txt",
            contentType: "text/plain",
            size: notes.byteLength,
            sameOrganization: true,
          },
        ]);
        expect(yield* stored(forwarded)).toEqual([
          {
            filename: "Q3 deck.pdf",
            size: 6 * MB,
            bytes: 6 * MB,
            head: "0001020304050607",
          },
          {
            filename: "notes – Fri.txt",
            size: notes.byteLength,
            bytes: notes.byteLength,
            head: "4e6f74657320666f",
          },
        ]);
        expect(yield* callsFor(outbound?.id ?? "", beforeForward)).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "forwards a received Gmail message by fetching its attachments into the store",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const accountId = yield* onlyAccount;
        const received = yield* fake.deliver({
          from: "Maya <maya@fund.example>",
          subject: "Signed term sheet",
          text: "Signed copy attached.",
          files: [
            {
              filename: "Term sheet – signed.pdf",
              contentType: "application/pdf",
              data: Buffer.from("%PDF-1.7 signed").toString("base64url"),
            },
          ],
        });
        const owner = yield* ownerOf(accountId);
        const before = yield* requestCount;
        const forwarded = yield* forward(owner, {
          accountId,
          providerMessageId: received.id,
        });

        expect(yield* callsFor(received.id, before)).toEqual([
          `GET /gmail/v1/users/me/messages/${received.id}`,
          `GET /gmail/v1/users/me/messages/${received.id}/attachments/${received.id}-file-0`,
        ]);
        expect(forwarded.map(({ key: _key, ...rest }) => rest)).toEqual([
          {
            filename: "Term sheet – signed.pdf",
            contentType: "application/pdf",
            size: 15,
          },
        ]);
        expect(yield* stored(forwarded)).toEqual([
          {
            filename: "Term sheet – signed.pdf",
            size: 15,
            bytes: 15,
            head: "255044462d312e37",
          },
        ]);
      }).pipe(Effect.scoped)
  );
});

it.live(apiHarness({ enabled: true }), 90_000)(
  "attachment rejections",
  (it) => {
    it.effect(
      "rejects a file over 25 MB, a total over 25 MB, an unfinished upload, an ungranted or repeated upload, a removed upload, and another organization's key",
      () =>
        Effect.gen(function* () {
          const call = yield* signedIn;
          const presign = (filename: string, size: number) =>
            call("/v1/mail/attachments", {
              method: "POST",
              body: JSON.stringify({
                filename,
                contentType: "application/pdf",
                size,
              }),
            });
          const sendWith = (attachments: readonly unknown[]) =>
            Effect.gen(function* () {
              const draft = yield* call("/v1/mail/compose", {
                method: "POST",
                body: JSON.stringify({
                  to: ["ada@example.com"],
                  cc: [],
                  bcc: [],
                  subject: "Rejected",
                  body: "",
                  attachments,
                }),
              });
              return yield* call(`/v1/mail/compose/${draft.body.id}/send`, {
                method: "POST",
                body: "{}",
              });
            });
          const unavailable = (filename: string) => ({
            status: 422,
            body: {
              _tag: "InvalidAttachment",
              message: "An attachment is missing or did not finish uploading",
              filename,
            },
          });
          const tooLarge = yield* presign("video.pdf", 31 * MB);
          const first = yield* presign("part-1.pdf", 13 * MB);
          const second = yield* presign("part-2.pdf", 13 * MB);
          const overTotal = yield* sendWith([
            first.body.attachment,
            second.body.attachment,
          ]);
          const pending = yield* presign("draft.pdf", 4);
          const neverUploaded = yield* sendWith([pending.body.attachment]);
          const done = new TextEncoder().encode("done");
          const [path] = pending.body.url.split("?");
          const putStatuses = [
            yield* putBytes(
              call,
              { ...pending.body, url: `${path}?grant=bm90LWEtZ3JhbnQ` },
              done
            ),
            yield* putBytes(call, { ...pending.body, url: path }, done),
            yield* putBytes(call, pending.body, done),
            yield* putBytes(call, pending.body, done),
          ];
          const attachmentId = pending.body.attachment.key.split("/").at(-1);
          const store = yield* AttachmentStore;
          const foreignAttachment = yield* store.put(
            {
              organizationId: pending.body.attachment.key.split("/")[1],
              userId: "usr_other_uploader",
            },
            {
              filename: "private.pdf",
              contentType: "application/pdf",
              bytes: done,
            }
          );
          const refused = yield* call(
            `/v1/mail/attachments/${foreignAttachment.key.split("/").at(-1)}`,
            { method: "DELETE" }
          );
          expect(refused.status).toBe(404);
          expect(yield* store.get(foreignAttachment.key)).toEqual(done);
          const removed = yield* call(`/v1/mail/attachments/${attachmentId}`, {
            method: "DELETE",
          });
          const afterRemove = yield* sendWith([pending.body.attachment]);
          const foreign = yield* sendWith([
            {
              ...pending.body.attachment,
              key: "org/org_someone_else/att_stolen",
              filename: "theirs.pdf",
            },
          ]);
          const outbox = yield* outboxRows("Rejected");

          expect(tooLarge).toEqual({
            status: 422,
            body: {
              _tag: "AttachmentsTooLarge",
              message: "Attachments are over the 25 MB limit",
              size: 44_481_702,
              limit: 26_214_400,
            },
          });
          expect(overTotal).toEqual({
            status: 422,
            body: {
              _tag: "AttachmentsTooLarge",
              message: "Attachments are over the 25 MB limit",
              size: 37_307_236,
              limit: 26_214_400,
            },
          });
          expect(neverUploaded).toEqual(unavailable("draft.pdf"));
          expect(putStatuses).toEqual([403, 400, 204, 403]);
          expect(removed.status).toBe(204);
          expect(
            (yield* call(`/v1/mail/attachments/${attachmentId}`, {
              method: "DELETE",
            })).status
          ).toBe(204);
          expect(afterRemove).toEqual(unavailable("draft.pdf"));
          expect(foreign).toEqual(unavailable("theirs.pdf"));
          expect(outbox).toEqual([]);
        }).pipe(Effect.scoped)
    );
  }
);

const WithUndo = apiHarness(
  { enabled: true },
  { ...TEST_OUTBOX_CONFIG, undo: Duration.seconds(5) }
);

it.live(WithUndo, 90_000)("reply attachments", (it) => {
  it.effect("a reply keeps its attachments through edit, send and undo", () =>
    Effect.gen(function* () {
      const call = yield* signedIn;
      const inbox = yield* call("/v1/mail/threads?tab=needs_reply");
      const target = inbox.body.threads.find(
        ({ subject }: { subject: string }) =>
          subject === "Re: Pilot contract redlines"
      );
      const threadPath = `/v1/mail/threads/${target.id}`;
      const { draft } = (yield* call(threadPath)).body;
      const draftId = draft.id;
      const upload = yield* call("/v1/mail/attachments", {
        method: "POST",
        body: JSON.stringify({
          filename: "Redlines v3.pdf",
          contentType: "application/pdf",
          size: 4,
        }),
      });
      yield* putBytes(call, upload.body, new TextEncoder().encode("%PDF"));
      const ref = upload.body.attachment;
      const body = "Signed copy attached.";
      const edited = yield* call(`/v1/mail/drafts/${draftId}`, {
        method: "PUT",
        body: JSON.stringify({ body, attachments: [ref] }),
      });
      const afterEdit = yield* call(threadPath);
      const bodyOnly = yield* call(`/v1/mail/drafts/${draftId}`, {
        method: "PUT",
        body: JSON.stringify({ body }),
      });
      const afterBodyOnly = yield* call(threadPath);
      const accepted = yield* call(`${threadPath}/reply`, {
        method: "POST",
        body: JSON.stringify({
          draftId,
          recipients: draft.recipients,
          body,
          gapValues: {},
          attachments: [ref],
        }),
      });
      const queued = yield* outboxRows("Re: Pilot contract redlines");
      const restored = yield* call(
        `/v1/mail/outbox/${accepted.body.outboxId}/cancel`,
        { method: "POST" }
      );

      expect([edited.status, bodyOnly.status, accepted.status]).toEqual([
        204, 204, 202,
      ]);
      expect(afterEdit.body.draft.attachments).toEqual([ref]);
      expect(afterBodyOnly.body.draft.attachments).toEqual([ref]);
      expect(queued).toEqual([
        {
          status: "scheduled",
          attachments: [ref],
          providerMessageId: null,
        },
      ]);
      expect(restored.body.draft).toMatchObject({
        id: draftId,
        editedBody: body,
        attachments: [ref],
      });
    }).pipe(Effect.scoped)
  );
});
