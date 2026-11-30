import { PublicApi } from "@avazal/schema/public/public-api";
import type { ResolvedLinks } from "@avazal/schema/public/search";
import { refKey } from "@avazal/schema/refs/object-ref";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import type { ResolvedRefs } from "@avazal/schema/refs/refs-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegateWith } from "../delegate";

export const resolvedLinks = (
  urls: readonly string[],
  found: ResolvedRefs
): ResolvedLinks => ({
  links: urls.map((url) => {
    const ref = parseRef(url);
    return { url, object: ref === null ? null : (found[refKey(ref)] ?? null) };
  }),
});

export const PublicRefsLive = HttpApiBuilder.group(
  PublicApi,
  "refs",
  (handlers) =>
    handlers.handle("resolve", ({ payload }) =>
      delegateWith(
        (api) => api.refs.resolve({ payload }),
        (found) => resolvedLinks(payload.urls, found)
      )
    )
);
