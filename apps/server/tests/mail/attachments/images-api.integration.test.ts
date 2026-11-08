import { expect } from "bun:test";
import { makeImageLinks } from "@avazal/mail/services/media/image-links";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeFetch } from "../../../src/app";
import { apiHarness } from "../../api-client";
import { API_ORIGIN } from "../../worker/worker-harness";

const links = makeImageLinks("test-secret-at-least-32-characters-long");
const SIGNED_LINK = /\/v1\/mail\/image\/[\w-]+\?u=[\w-]+/;

const signed = (url: string) =>
  SIGNED_LINK.exec(links.rewrite(`<img src="${url}">`))?.[0] ?? "";

it.live(apiHarness({ enabled: true }), 60_000)("image proxy", (it) => {
  const status = (path: string) =>
    Effect.gen(function* () {
      const fetch = yield* makeFetch;
      return yield* Effect.promise(
        async () => (await fetch(new Request(`${API_ORIGIN}${path}`))).status
      );
    }).pipe(Effect.scoped);

  it.effect("refuses unsigned and tampered links", () =>
    Effect.gen(function* () {
      const target = Buffer.from("https://cdn.example/a.png").toString(
        "base64url"
      );
      expect(yield* status(`/v1/mail/image/forged?u=${target}`)).toBe(404);
      const link = signed("https://cdn.example/a.png");
      expect(yield* status(`${link}x`)).toBe(404);
    })
  );

  it.effect("refuses signed links to private targets", () =>
    Effect.gen(function* () {
      for (const url of [
        "http://127.0.0.1:3003/v1/mail/threads",
        "http://169.254.169.254/latest/meta-data",
      ]) {
        expect(yield* status(signed(url))).toBe(404);
      }
    })
  );
});
