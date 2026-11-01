import { expect, test } from "bun:test";
import { RateBudgets } from "@avazal/chat/rate-budgets";
import { ProfilePhotoRequest } from "@avazal/schema/chat-profile-photo";
import { FetchHttpClient } from "@effect/platform";
import {
  Duration,
  Effect,
  Either,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import { SlackConfig } from "../src/config";
import { setProfilePhoto } from "../src/slack-profile-photo";
import { SlackWire, SlackWireLive } from "../src/wire";

const png = () => {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  view.setUint32(12, 0x49_48_44_52);
  view.setUint32(16, 512);
  view.setUint32(20, 512);
  return bytes;
};
const upload = Schema.decodeUnknownSync(ProfilePhotoRequest)({
  _tag: "Upload",
  image: Buffer.from(png()).toString("base64"),
  mimeType: "image/png",
  crop: { x: 12, y: 10, width: 500 },
});

const withServer = async (
  request: ProfilePhotoRequest,
  handle: (request: Request) => Promise<Response>
) => {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: handle });
  const live = SlackWireLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        FetchHttpClient.layer,
        Layer.succeed(SlackConfig, {
          apiUrl: `http://127.0.0.1:${server.port}`,
          appId: Option.none(),
          appListed: true,
          canvasRichWrites: true,
          appToken: Option.none(),
          botToken: Option.none(),
          signingSecret: Option.none(),
          socketMode: false,
        }),
        Layer.succeed(RateBudgets, {
          reserve: () => Effect.succeed(Duration.zero),
          penalize: () => Effect.void,
        })
      )
    )
  );
  try {
    return await Effect.gen(function* () {
      return yield* Effect.either(
        setProfilePhoto(
          yield* SlackWire,
          { teamId: "TTEST", token: Redacted.make("test-only") },
          request
        )
      );
    }).pipe(Effect.provide(live), Effect.runPromise);
  } finally {
    await server.stop(true);
  }
};

test("photo upload sends multipart bytes and crop through the real HTTP wire", async () => {
  let calls = 0;
  const result = await withServer(upload, async (request) => {
    calls++;
    expect(new URL(request.url).pathname).toBe("/users.setPhoto");
    expect(request.headers.get("content-type")).toContain(
      "multipart/form-data; boundary="
    );
    const form = await request.formData();
    const file = form.get("image");
    expect(file instanceof File && file.type).toBe("image/png");
    expect(
      file instanceof File && [...new Uint8Array(await file.arrayBuffer())]
    ).toEqual([...png()]);
    expect([
      form.get("crop_x"),
      form.get("crop_y"),
      form.get("crop_w"),
    ]).toEqual(["12", "10", "500"]);
    expect(form.has("token")).toBe(false);
    return Response.json({ ok: true });
  });
  expect(Either.isRight(result)).toBe(true);
  expect(calls).toBe(1);
});

test("photo removal uses the companion API", async () => {
  const result = await withServer({ _tag: "Remove" }, async (request) => {
    expect(new URL(request.url).pathname).toBe("/users.deletePhoto");
    expect(await request.text()).toBe("");
    return Response.json({ ok: true });
  });
  expect(Either.isRight(result)).toBe(true);
});

test("ambiguous image upload is not automatically replayed", async () => {
  let calls = 0;
  const result = await withServer(upload, () => {
    calls++;
    return Promise.resolve(new Response("lost result", { status: 503 }));
  });
  expect(calls).toBe(1);
  expect(Either.isLeft(result) && result.left._tag).toBe("OutcomeUnknown");
});
