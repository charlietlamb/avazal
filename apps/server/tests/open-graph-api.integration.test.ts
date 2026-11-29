import { expect } from "bun:test";
import { GENERIC_SHARE_TITLE } from "@avazal/schema/api/open-graph";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeFetch } from "../src/app";
import { apiWithoutWorker } from "./api-client";
import { API_ORIGIN } from "./worker/worker-harness";

it.live(apiWithoutWorker(), 60_000)("open graph api", (it) => {
  it.effect("serves a signed-out crawler the generic card as html", () =>
    Effect.gen(function* () {
      const fetch = yield* makeFetch;

      const response = yield* Effect.promise(
        async () =>
          await fetch(new Request(`${API_ORIGIN}/v1/og/lst_F0PRIVATE`))
      );
      const page = yield* Effect.promise(() => response.text());

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "text/html; charset=utf-8"
      );
      expect(page).toContain(
        `<meta property="og:title" content="${GENERIC_SHARE_TITLE}">`
      );
    }).pipe(Effect.scoped)
  );
});
