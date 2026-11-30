import { ChatSearch } from "@avazal/chat-sync/services/chat-search";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { stored } from "../chat-errors";

export const ChatSearchApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatSearch",
  (handlers) =>
    Effect.gen(function* () {
      const search = yield* ChatSearch;

      return handlers
        .handle("remoteMessage", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            search.remoteMessage(member, urlParams)
          ).pipe(stored("ChatSearchApi.remoteMessage"))
        )
        .handle("search", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            search.search(member, urlParams)
          ).pipe(
            stored("ChatSearchApi.search"),
            Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
          )
        );
    })
);
