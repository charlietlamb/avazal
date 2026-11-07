import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { API_ORIGIN } from "../worker/worker-harness";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK, uploadForm } from "./chat-write-harness";

const IMMUTABLE = "private, max-age=604800, immutable";

const bytes = (text: string) => new TextEncoder().encode(text).buffer;

const get = (
  session: { readonly jar: { readonly header: () => string } },
  path: string,
  headers: Record<string, string> = {}
) =>
  Effect.gen(function* () {
    const fetch = yield* makeFetch;
    return yield* Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API_ORIGIN}${path}`, {
          headers: { ...headers, cookie: session.jar.header() },
        })
      );
      return {
        status: response.status,
        cache: response.headers.get("cache-control"),
        retryAfter: response.headers.get("retry-after"),
        etag: response.headers.get("etag"),
        range: response.headers.get("content-range"),
        text: await response.text(),
      };
    });
  });

const filesInfoCalls = Effect.flatMap(SlackFake, (fake) =>
  Effect.map(
    fake.requests(),
    (requests) =>
      requests.filter((request) => request.method === "files.info").length
  )
);

it.live(ChatApiHarness, 180_000)("chat files api", (it) => {
  it.effect(
    "shared media streams from the stored Slack URLs without files.info, and whole bodies cache for a week",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const shared = yield* fake.shareMedia(fake.baseUrl, {
          channel: SLACK.general,
          user: SLACK.bob,
          name: "launch.mp4",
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
        const { session, workspaceId } = yield* connectSlack("files-media");
        const path = `/v1/chat/workspaces/${workspaceId}/files/${shared.fileId}`;
        const before = yield* filesInfoCalls;

        const poster = yield* get(session, `${path}?variant=thumb`);
        const partial = yield* get(session, `${path}?variant=full`, {
          range: "bytes=2-4",
        });
        const revalidated = yield* get(session, `${path}?variant=full`, {
          "if-none-match": `"${shared.fileId}:full"`,
        });

        expect([poster, partial, revalidated]).toEqual([
          {
            status: 200,
            cache: IMMUTABLE,
            etag: `"${shared.fileId}:thumb"`,
            retryAfter: null,
            range: null,
            text: "poster",
          },
          {
            status: 206,
            cache: "private, max-age=300",
            etag: null,
            retryAfter: null,
            range: "bytes 2-4/10",
            text: "234",
          },
          {
            status: 304,
            cache: IMMUTABLE,
            etag: `"${shared.fileId}:full"`,
            retryAfter: null,
            range: null,
            text: "",
          },
        ]);
        expect((yield* filesInfoCalls) - before).toBe(0);
      }).pipe(Effect.scoped)
  );

  it.effect("files with no stored URL fall back to files.info", () =>
    Effect.gen(function* () {
      const { session, workspaceId } = yield* connectSlack("files-lookup");
      const form = new FormData();
      form.set("file", new File(["shot"], "shot.png", { type: "image/png" }));
      const uploaded = yield* uploadForm(session, workspaceId, form);
      const before = yield* filesInfoCalls;
      const unshared = yield* get(
        session,
        `/v1/chat/workspaces/${workspaceId}/files/${uploaded.body.fileId}?variant=full`,
        { "if-none-match": `"${uploaded.body.fileId}:full"` }
      );
      expect([
        unshared.status,
        unshared.text,
        (yield* filesInfoCalls) - before,
      ]).toEqual([200, "shot", 1]);
    }).pipe(Effect.scoped)
  );

  const sharePhoto = (name: string) =>
    Effect.flatMap(SlackFake, (fake) =>
      fake.shareMedia(fake.baseUrl, {
        channel: SLACK.general,
        user: SLACK.bob,
        name,
        mimeType: "image/png",
        bytes: bytes("photo"),
        preview: {
          width: 800,
          height: 600,
          thumb: {
            kind: "image",
            width: 480,
            height: 360,
            mimeType: "image/jpeg",
            bytes: bytes("thumb"),
          },
        },
      })
    );

  const body = (response: { readonly status: number; readonly text: string }) =>
    `${response.status} ${response.text}`;

  it.effect(
    "an expired Slack URL that redirects to sign-in is looked up again instead of served as the image",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const shared = yield* sharePhoto("expired.png");
        const { session, workspaceId } = yield* connectSlack("files-expired");
        const path = `/v1/chat/workspaces/${workspaceId}/files/${shared.fileId}`;
        yield* fake.expireFileUrls(shared.fileId);
        const before = yield* filesInfoCalls;
        const thumb = yield* get(session, `${path}?variant=thumb`);
        const full = yield* get(session, `${path}?variant=full`);
        expect([
          body(thumb),
          body(full),
          (yield* filesInfoCalls) - before,
        ]).toEqual(["200 thumb", "200 photo", 2]);
      }).pipe(Effect.scoped)
  );

  it.effect("brief Slack CDN failures and 429s are retried on the server", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      const shared = yield* sharePhoto("flaky.png");
      const { session, workspaceId } = yield* connectSlack("files-flaky");
      const path = `/v1/chat/workspaces/${workspaceId}/files/${shared.fileId}`;
      yield* fake.setCdnFaults({ next: [503, 429] });
      const retried = yield* get(session, `${path}?variant=full`);
      expect(body(retried)).toBe("200 photo");
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a Slack CDN outage answers 503 without caching, and the file serves once Slack recovers",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const shared = yield* sharePhoto("outage.png");
        const { session, workspaceId } = yield* connectSlack("files-outage");
        const path = `/v1/chat/workspaces/${workspaceId}/files/${shared.fileId}?variant=thumb`;
        yield* fake.setCdnFaults({ failRate: 1 });
        const down = yield* get(session, path);
        yield* fake.setCdnFaults({});
        const recovered = yield* get(session, path);
        expect([
          down.status,
          down.cache,
          down.retryAfter,
          body(recovered),
        ]).toEqual([503, "no-store", "1", "200 thumb"]);
      }).pipe(Effect.scoped)
  );
});
