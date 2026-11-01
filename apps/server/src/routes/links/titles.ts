import { PageTitles } from "@avazal/mail/page-titles";
import type { LinkTitlesRequest } from "@avazal/schema/link-titles-api";
import { Effect } from "effect";

const CONCURRENCY = 6;

export const linkTitles = ({
  payload,
}: {
  readonly payload: LinkTitlesRequest;
}) =>
  Effect.gen(function* () {
    const titles = yield* PageTitles;
    const urls = [...new Set(payload.urls)];
    const found = yield* Effect.forEach(urls, titles.title, {
      concurrency: CONCURRENCY,
    });
    return Object.fromEntries(
      urls.map((url, index) => [url, found[index] ?? null])
    );
  }).pipe(
    Effect.annotateLogs({ count: payload.urls.length }),
    Effect.withSpan("LinkTitlesApi.titles")
  );
