import { expect } from "bun:test";
import { SlackFake } from "@avazal/slack-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeFetch } from "../src/app";
import { ChatApiHarness } from "./chat-read-harness";
import { connectSlack, SLACK, uploadForm } from "./chat-write-harness";
import { API_ORIGIN } from "./worker-harness";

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
            range: null,
            text: "poster",
          },
          {
            status: 206,
            cache: "private, max-age=300",
            etag: null,
            range: "bytes 2-4/10",
            text: "234",
          },
          {
            status: 304,
            cache: IMMUTABLE,
            etag: `"${shared.fileId}:full"`,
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
});
