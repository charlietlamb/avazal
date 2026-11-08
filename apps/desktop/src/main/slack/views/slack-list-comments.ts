import type {
  SlackListCommentsOutcome,
  SlackListCommentsRequest,
} from "@avazal/schema/desktop/slack-list-comments";
import { Context, Effect, Layer } from "effect";
import { ImportApi } from "../import/import-api";
import { sessionTeam } from "../session/session-team";
import { SlackWeb } from "../transport/web-api";

const COMMENTS_PAGE = 200;

const notRead = (reason: string): SlackListCommentsOutcome => ({
  _tag: "NotRead",
  reason,
});

/* A list's comments live in a channel named after the file, one thread per record keyed `<fileId>-<recordId>`. */
const threadOf = (request: SlackListCommentsRequest) => ({
  channel: `C${request.fileId.slice(1)}`,
  rootId: `${request.fileId}-${request.itemId}`,
  limit: COMMENTS_PAGE,
});

export class SlackListComments extends Context.Tag(
  "@avazal/desktop/SlackListComments"
)<
  SlackListComments,
  {
    readonly read: (
      request: SlackListCommentsRequest
    ) => Effect.Effect<SlackListCommentsOutcome>;
  }
>() {}

export const SlackListCommentsLive = Layer.effect(
  SlackListComments,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const read = (request: SlackListCommentsRequest) =>
      sessionTeam(web, api, request.workspaceId).pipe(
        Effect.flatMap((teamId) =>
          web.replies(teamId, threadOf(request)).pipe(
            Effect.map(
              (page): SlackListCommentsOutcome => ({
                _tag: "Read",
                messages: page.messages,
                more: page.hasMore,
              })
            ),
            Effect.catchAll((error) => Effect.fail(error._tag))
          )
        ),
        Effect.catchAll((reason) => Effect.succeed(notRead(reason))),
        Effect.withSpan("SlackListComments.read", {
          attributes: {
            workspaceId: request.workspaceId,
            fileId: request.fileId,
          },
        })
      );
    return SlackListComments.of({ read });
  })
);
