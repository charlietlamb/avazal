import { expect } from "bun:test";
import { GmailFake } from "@avazal/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ApiHarness, apiClient, apiHarness } from "./api-client";
import { signedIn } from "./send-api-calls";
import { accountState, connectWithSession, eventually } from "./worker-harness";

const MB = 1024 * 1024;

const putBytes = (
  upload: { url: string; headers: Record<string, string> },
  bytes: Uint8Array
) =>
  Effect.promise(async () => {
    const response = await fetch(upload.url, {
      method: "PUT",
      headers: upload.headers,
      body: new Blob([Buffer.from(bytes)]),
    });
    return response.status;
  });

it.live(ApiHarness, 90_000)("attachments API", (it) => {
  it.effect(
    "uploads two files straight to the bucket, sends them with a compose draft, and Gmail receives the bytes",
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
          yield* putBytes(deckUpload.body, deck),
          yield* putBytes(notesUpload.body, notes),
        ];
        const created = yield* call("/v1/mail/compose", {
          method: "POST",
          body: JSON.stringify({
            to: ["Ada <ada@example.com>"],
            cc: [],
            bcc: [],
            subject: "Board pack",
            body: "Attached.",
            attachments: [
              deckUpload.body.attachment,
              notesUpload.body.attachment,
            ],
          }),
        });
        const sentBefore = (yield* fake.sent()).length;
        const sent = yield* call(`/v1/mail/compose/${created.body.id}/send`, {
          method: "POST",
          body: "{}",
        });
        const [outbound] = (yield* eventually(
          fake.sent(),
          (all) => all.length > sentBefore
        )).slice(sentBefore);
        const uploadSends = (yield* fake.requests()).filter(
          ({ path }) => path === "/upload/gmail/v1/users/me/messages/send"
        );

        expect(deckUpload.status).toBe(201);
        expect(deckUpload.body.attachment).toMatchObject({
          filename: "Q3 deck.pdf",
          contentType: "application/pdf",
          size: 6 * MB,
        });
        expect(deckUpload.body.attachment.key).toStartWith("org/");
        expect(deckUpload.body.headers).toEqual({
          "Content-Type": "application/pdf",
        });
        expect(putStatuses).toEqual([200, 200]);
        expect(created.body.attachments).toEqual([
          deckUpload.body.attachment,
          notesUpload.body.attachment,
        ]);
        expect(sent.status).toBe(202);
        expect(uploadSends.length).toBe(1);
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
        expect(
          Buffer.from(outbound?.files[1]?.data ?? "", "base64url").toString()
        ).toBe("Notes for Friday.");
      }).pipe(Effect.scoped)
  );
});

it.live(apiHarness({ enabled: true }), 90_000)(
  "attachments API rejections",
  (it) => {
    it.effect(
      "refuses a file over 25 MB, a send whose upload never finished, and a removed upload",
      () =>
        Effect.gen(function* () {
          const call = yield* signedIn;
          const tooLarge = yield* call("/v1/mail/attachments", {
            method: "POST",
            body: JSON.stringify({
              filename: "video.mov",
              contentType: "video/quicktime",
              size: 31 * MB,
            }),
          });
          const pending = yield* call("/v1/mail/attachments", {
            method: "POST",
            body: JSON.stringify({
              filename: "draft.pdf",
              contentType: "application/pdf",
              size: 4,
            }),
          });
          const sendWith = (attachment: unknown) =>
            Effect.gen(function* () {
              const draft = yield* call("/v1/mail/compose", {
                method: "POST",
                body: JSON.stringify({
                  to: ["ada@example.com"],
                  cc: [],
                  bcc: [],
                  subject: "Missing file",
                  body: "",
                  attachments: [attachment],
                }),
              });
              return yield* call(`/v1/mail/compose/${draft.body.id}/send`, {
                method: "POST",
                body: "{}",
              });
            });
          const neverUploaded = yield* sendWith(pending.body.attachment);
          yield* putBytes(pending.body, new TextEncoder().encode("done"));
          const attachmentId = pending.body.attachment.key.split("/").at(-1);
          const removed = yield* call(`/v1/mail/attachments/${attachmentId}`, {
            method: "DELETE",
          });
          const afterRemove = yield* sendWith(pending.body.attachment);

          expect(tooLarge).toEqual({
            status: 422,
            body: {
              _tag: "AttachmentsTooLarge",
              message: "Attachments are over the 25 MB limit",
              size: 44_481_702,
              limit: 26_214_400,
            },
          });
          expect(neverUploaded).toEqual({
            status: 422,
            body: {
              _tag: "InvalidAttachment",
              message: "An attachment is missing or did not finish uploading",
              filename: "draft.pdf",
            },
          });
          expect(removed.status).toBe(204);
          expect(afterRemove.status).toBe(422);
        }).pipe(Effect.scoped)
    );
  }
);
