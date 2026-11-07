import { LinkMedia } from "@avazal/mail/services/media/link-media";
import { PageTitles } from "@avazal/mail/services/media/page-titles";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { imageResponse } from "../http/image-response";

const TITLE_CONCURRENCY = 6;
const iconResponse = imageResponse("private, max-age=86400");
const previewResponse = imageResponse("private, max-age=600");

export const LinksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "links",
  (handlers) =>
    Effect.gen(function* () {
      const titles = yield* PageTitles;
      const media = yield* LinkMedia;

      return handlers
        .handle("titles", ({ payload }) =>
          Effect.gen(function* () {
            const urls = [...new Set(payload.urls)];
            const found = yield* Effect.forEach(urls, titles.title, {
              concurrency: TITLE_CONCURRENCY,
            });
            return Object.fromEntries(
              urls.map((url, index) => [url, found[index] ?? null])
            );
          }).pipe(
            Effect.withSpan("LinkTitlesApi.titles"),
            Effect.annotateLogs({ count: payload.urls.length })
          )
        )
        .handle("icon", ({ urlParams }) =>
          iconResponse(media.icon(urlParams.url, urlParams.scheme)).pipe(
            Effect.withSpan("LinkTitlesApi.icon")
          )
        )
        .handle("image", ({ urlParams }) =>
          previewResponse(media.image(urlParams.url)).pipe(
            Effect.withSpan("LinkTitlesApi.image")
          )
        );
    })
);
