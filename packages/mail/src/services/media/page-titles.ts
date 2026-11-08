import { Cache, Context, Duration, Effect, Layer, Option } from "effect";
import { pageTitle } from "../../domain/pages/page-title";
import { imageUrl } from "../../domain/pages/remote-image";
import { makePageHtml } from "./page-html";
import type { PublicHttpOptions } from "./public-http";

export interface PageTitlesShape {
  readonly title: (url: string) => Effect.Effect<string | null>;
}

export class PageTitles extends Context.Tag("@avazal/mail/PageTitles")<
  PageTitles,
  PageTitlesShape
>() {}

const CACHE_CAPACITY = 5000;
const CACHE_TTL = Duration.hours(24);

export const makePageTitles = (options: PublicHttpOptions = {}) =>
  Effect.gen(function* () {
    const fetchHtml = makePageHtml(options);
    const fetchTitle = (raw: string) =>
      fetchHtml(raw).pipe(
        Effect.map((page) => (page === null ? null : pageTitle(page.html)))
      );

    const cache = yield* Cache.make({
      capacity: CACHE_CAPACITY,
      timeToLive: CACHE_TTL,
      lookup: fetchTitle,
    });

    const title = Effect.fn("PageTitles.title")(function* (url: string) {
      const found = yield* cache.get(url);
      const home = imageUrl(url).pipe(
        Option.map((parsed) => `${parsed.origin}/`),
        Option.filter((origin) => origin !== url)
      );
      if (found === null || Option.isNone(home)) {
        return found;
      }
      return (yield* cache.get(home.value)) === found ? null : found;
    });

    return PageTitles.of({ title });
  });

export const PageTitlesLive = Layer.effect(PageTitles, makePageTitles());
