import { Duration, Effect, Option } from "effect";
import { isHtml } from "../domain/page-title";
import { imageUrl } from "../domain/remote-image";
import {
  discard,
  header,
  makePublicHttp,
  type PublicHttpOptions,
  readPrefix,
  responseUrl,
} from "./public-http";

const MAX_BYTES = 512 * 1024;
const TIMEOUT = Duration.seconds(5);
const USER_AGENT = "Mozilla/5.0 (compatible; AvazalLinkPreview/1.0)";

export interface PageHtml {
  readonly html: string;
  readonly url: URL;
}

export const makePageHtml = (options: PublicHttpOptions) => {
  const publicHttp = makePublicHttp(options, {
    accept: "text/html,application/xhtml+xml",
    userAgent: USER_AGENT,
  });

  return (raw: string): Effect.Effect<PageHtml | null> =>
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
        readPrefix(response, MAX_BYTES)
      );
      return {
        html: new TextDecoder().decode(bytes),
        url: responseUrl(response, url.value),
      };
    }).pipe(
      Effect.timeout(TIMEOUT),
      Effect.orElseSucceed(() => null),
      Effect.withSpan("PageHtml.fetch")
    );
};
