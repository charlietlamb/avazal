import { ChatSearch } from "@avazal/chat-sync/chat-search";
import type { SearchParams } from "@avazal/schema/chat-search-api";
import { CurrentSession } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

export const chatSearch = ({
  urlParams,
}: {
  readonly urlParams: SearchParams;
}) =>
  Effect.gen(function* () {
    const search = yield* ChatSearch;
    return yield* search.search(yield* CurrentSession, urlParams);
  }).pipe(
    Effect.catchTag("WriteNotFound", () =>
      Effect.fail(new HttpApiError.NotFound())
    ),
    Effect.withSpan("ChatSearchApi.search"),
    Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
  );
