import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { attachments } from "../links/attachments";
import { bookmarks } from "../links/bookmarks";
import type { LinkSource } from "../links/model";
import { relations } from "../links/relations";
import { openPage } from "../page";
import { targetOf } from "../target";
import { relayed } from "../tasks/relay";

const RELATION = "arcp_";

const HOLDING: Readonly<Record<string, LinkSource>> = {
  Conversation: bookmarks,
};

/* What a link hangs from decides which source holds it; only a relation is named by its receipt. */
const holding = (from: string, id?: string) =>
  Effect.map(
    targetOf(from),
    ({ _tag }): LinkSource =>
      id?.startsWith(RELATION) ? relations : (HOLDING[_tag] ?? attachments)
  );

const creating = (
  from: string,
  {
    url,
    to,
  }: { readonly to?: string | undefined; readonly url?: string | undefined }
): LinkSource => {
  if (url !== undefined) {
    return bookmarks;
  }
  return from === "ListItem" && to?.startsWith("doc_")
    ? attachments
    : relations;
};

export const PublicLinksLive = HttpApiBuilder.group(
  PublicApi,
  "links",
  (handlers) =>
    handlers
      .handle("list", ({ payload }) =>
        Effect.gen(function* () {
          const pager = yield* openPage("links.list", payload);
          const source = yield* holding(payload.from);
          return pager.ranked(yield* source.list(payload.from));
        }).pipe(relayed)
      )
      .handle("create", ({ payload }) =>
        Effect.gen(function* () {
          const target = yield* targetOf(payload.from);
          return yield* creating(target._tag, payload).create(payload);
        }).pipe(relayed)
      )
      .handle("update", ({ payload: { from, id, ...patch } }) =>
        Effect.flatMap(holding(from, id), (source) =>
          source.update(from, id, patch)
        ).pipe(relayed)
      )
      .handle("delete", ({ payload: { from, id } }) =>
        Effect.flatMap(holding(from, id), (source) =>
          source.remove(from, id)
        ).pipe(Effect.as({ id }), relayed)
      )
);
