import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { aliceToken, call, run } from "./support";

const bytes = (text: string) => new TextEncoder().encode(text).buffer;

const download = (url: string, token: string, range?: string) =>
  Effect.promise(async () => {
    const response = await fetch(url, {
      headers: {
        authorization: `Bearer ${token}`,
        ...(range === undefined ? {} : { range }),
      },
    });
    return {
      status: response.status,
      range: response.headers.get("content-range"),
      type: response.headers.get("content-type"),
      body: await response.text(),
    };
  });

describe("SlackFake media", () => {
  test("shared videos carry a poster thumb, dimensions and byte ranges", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        const shared = yield* fake.shareMedia(fake.baseUrl, {
          channel: "C0GENERAL",
          user: "U0ALICE",
          name: "clip.mp4",
          mimeType: "video/mp4",
          bytes: bytes("0123456789"),
          preview: {
            width: 1280,
            height: 720,
            thumb: {
              kind: "video",
              width: 640,
              height: 360,
              mimeType: "image/jpeg",
              bytes: bytes("poster"),
            },
          },
        });
        const info = yield* call("files.info", { file: shared.fileId }, token);
        const file = info.body.file;
        expect([
          file.original_w,
          file.original_h,
          file.thumb_video_w,
          file.thumb_480,
        ]).toEqual([1280, 720, 640, undefined]);
        expect(yield* download(file.thumb_video, token)).toEqual({
          status: 200,
          range: null,
          type: "image/jpeg",
          body: "poster",
        });
        expect(yield* download(file.url_private, token, "bytes=2-4")).toEqual({
          status: 206,
          range: "bytes 2-4/10",
          type: "video/mp4",
          body: "234",
        });
      })
    ));

  test("file latency delays downloads but not API calls", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        const shared = yield* fake.shareMedia(fake.baseUrl, {
          channel: "C0GENERAL",
          user: "U0ALICE",
          name: "note.txt",
          mimeType: "text/plain",
          bytes: bytes("hi"),
        });
        yield* fake.setFileLatency("120 millis");
        const info = yield* call("files.info", { file: shared.fileId }, token);
        const started = performance.now();
        yield* download(info.body.file.url_private, token);
        expect(performance.now() - started).toBeGreaterThanOrEqual(110);
      })
    ));

  const shareNote = Effect.flatMap(SlackFake, (fake) =>
    fake.shareMedia(fake.baseUrl, {
      channel: "C0GENERAL",
      user: "U0ALICE",
      name: "note.txt",
      mimeType: "text/plain",
      bytes: bytes("hi"),
    })
  );

  test("expired file URLs redirect to the sign-in page until looked up again", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        const shared = yield* shareNote;
        const before = yield* call(
          "files.info",
          { file: shared.fileId },
          token
        );
        yield* fake.expireFileUrls(shared.fileId);
        const stale = yield* download(before.body.file.url_private, token);
        const after = yield* call("files.info", { file: shared.fileId }, token);
        const fresh = yield* download(after.body.file.url_private, token);
        expect([stale.status, stale.type, fresh.body]).toEqual([
          200,
          "text/html; charset=utf-8",
          "hi",
        ]);
      })
    ));

  test("queued CDN faults answer in order, then files serve again", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        const shared = yield* shareNote;
        const info = yield* call("files.info", { file: shared.fileId }, token);
        yield* fake.setCdnFaults({ next: [503, 429] });
        const statuses: number[] = [];
        for (let attempt = 0; attempt < 3; attempt += 1) {
          statuses.push(
            (yield* download(info.body.file.url_private, token)).status
          );
        }
        expect(statuses).toEqual([503, 429, 200]);
      })
    ));

  test("paced methods answer 429 inside the interval", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        const shared = yield* shareNote;
        yield* fake.pace("files.info", "600 millis");
        const first = yield* call("files.info", { file: shared.fileId }, token);
        const second = yield* call(
          "files.info",
          { file: shared.fileId },
          token
        );
        expect([first.status, second.status, second.retryAfter]).toEqual([
          200,
          429,
          "1",
        ]);
      })
    ));
});
