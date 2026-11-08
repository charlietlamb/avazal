import type { ColorScheme } from "@avazal/schema/mail/api/link-titles";
import { Cache, Context, Data, Duration, Effect, Layer, Option } from "effect";
import { pageIcons, pageImage } from "../../domain/pages/page-media";
import {
  ImageUnavailable,
  imageUrl,
  type RemoteImage,
} from "../../domain/pages/remote-image";
import { makePageHtml } from "./page-html";
import type { PublicHttpOptions } from "./public-http";
import { makeRemoteImages } from "./remote-images";

export interface LinkMediaShape {
  readonly icon: (
    url: string,
    scheme: ColorScheme
  ) => Effect.Effect<RemoteImage, ImageUnavailable>;
  readonly image: (url: string) => Effect.Effect<RemoteImage, ImageUnavailable>;
}

export class LinkMedia extends Context.Tag("@avazal/mail/LinkMedia")<
  LinkMedia,
  LinkMediaShape
>() {}

const CACHE_CAPACITY = 5000;
const ICON_TTL = Duration.hours(24);
const IMAGE_TTL = Duration.minutes(10);

interface IconSite {
  readonly origin: string;
  readonly scheme: ColorScheme;
}

const unavailable = (reason: string) => new ImageUnavailable({ reason });

const originOf = (url: string) =>
  imageUrl(url).pipe(Option.map((parsed) => parsed.origin));

const makeLinkMedia = (options: PublicHttpOptions = {}) =>
  Effect.gen(function* () {
    const fetchHtml = makePageHtml(options);
    const images = makeRemoteImages(options);

    const icons = yield* Cache.make({
      capacity: CACHE_CAPACITY,
      timeToLive: ICON_TTL,
      lookup: (site: IconSite) =>
        fetchHtml(`${site.origin}/`).pipe(
          Effect.map((page) =>
            pageIcons(
              page?.html ?? "",
              page?.url ?? new URL(site.origin),
              site.scheme
            )
          )
        ),
    });

    const pageImages = yield* Cache.make({
      capacity: CACHE_CAPACITY,
      timeToLive: IMAGE_TTL,
      lookup: (url: string) =>
        fetchHtml(url).pipe(
          Effect.map((page) =>
            page === null ? null : pageImage(page.html, page.url)
          )
        ),
    });

    const icon = Effect.fn("LinkMedia.icon")(function* (
      url: string,
      scheme: ColorScheme
    ) {
      const origin = originOf(url);
      if (Option.isNone(origin)) {
        return yield* unavailable("unsupported url");
      }
      const candidates = yield* icons.get(
        Data.struct({ origin: origin.value, scheme })
      );
      return yield* Effect.firstSuccessOf(
        candidates.map((candidate) => images.fetch(candidate))
      );
    });

    const image = Effect.fn("LinkMedia.image")(function* (url: string) {
      const found = yield* pageImages.get(url);
      if (found === null) {
        return yield* unavailable("no page image");
      }
      return yield* images.fetch(found);
    });

    return LinkMedia.of({ icon, image });
  });

export const LinkMediaLive = Layer.effect(LinkMedia, makeLinkMedia());
