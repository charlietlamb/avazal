import { Cache, Context, Duration, Effect, Layer, Option } from "effect";
import { isHtml, pageTitle } from "../domain/page-title";
import { imageUrl } from "../domain/remote-image";
import {
  discard,
  header,
  makePublicHttp,
  type PublicHttpOptions,
  readCapped,
} from "./public-http";

export interface PageTitlesShape {
  readonly title: (url: string) => Effect.Effect<string | null>;
}

export class PageTitles extends Context.Tag("@avazal/mail/PageTitles")<
  PageTitles,
  PageTitlesShape
>() {}

const MAX_BYTES = 512 * 1024;
const TIMEOUT = Duration.seconds(5);
const CACHE_CAPACITY = 5000;
const CACHE_TTL = Duration.hours(24);
const USER_AGENT = "Mozilla/5.0 (compatible; AvazalLinkTitles/1.0)";

export const makePageTitles = (options: PublicHttpOptions = {}) =>
  Effect.gen(function* () {
    const publicHttp = makePublicHttp(options, {
      accept: "text/html,application/xhtml+xml",
      userAgent: USER_AGENT,
    });

    const fetchTitle = (raw: string) =>
      Effect.gen(function* () {
        const url = imageUrl(raw);
        if (Option.isNone(url)) {
          return null;
        }
        const response = yield* publicHttp.open(url.value);
        const status = response.statusCode ?? 0;
        if (
          status < 200 ||
          status >= 300 ||
          !isHtml(header(response, "content-type"))
        ) {
          yield* discard(response);
          return null;
        }
        const bytes = yield* Effect.tryPromise(() =>
          readCapped(response, MAX_BYTES)
        );
        return pageTitle(new TextDecoder().decode(bytes));
      }).pipe(
        Effect.timeout(TIMEOUT),
        Effect.orElseSucceed(() => null),
        Effect.withSpan("PageTitles.fetch")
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
