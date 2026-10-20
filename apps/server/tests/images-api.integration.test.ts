import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeFetch } from "../src/app";
import { apiHarness } from "./api-client";
import { signedIn } from "./send-api-calls";

const API = "http://127.0.0.1:3003";
const proxy = (url: string) => `/v1/mail/image?url=${encodeURIComponent(url)}`;

it.live(apiHarness({ enabled: true }), 60_000)("image proxy", (it) => {
  it.effect("needs a session", () =>
    Effect.gen(function* () {
      const fetch = yield* makeFetch;
      const status = yield* Effect.promise(async () => {
        const response = await fetch(
          new Request(`${API}${proxy("https://cdn.example/a.png")}`)
        );
        return response.status;
      });
      expect(status).toBe(401);
    }).pipe(Effect.scoped)
  );

  it.effect("refuses private and non-http targets", () =>
    Effect.gen(function* () {
      const call = yield* signedIn;
      for (const url of [
        "http://127.0.0.1:3003/v1/mail/threads",
        "http://169.254.169.254/latest/meta-data",
        "file:///etc/passwd",
      ]) {
        expect((yield* call(proxy(url))).status).toBe(404);
      }
    }).pipe(Effect.scoped)
  );
});
