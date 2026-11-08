import type {
  SlackSendOutcome,
  SlackSendRequest,
} from "@avazal/schema/desktop/slack-send";
import { postMessageForm } from "@avazal/slack/mapping/messages/post-params";
import { Context, Effect, Layer, Schema } from "effect";
import { ImportApi } from "../import/import-api";
import { sessionTeam } from "../session/session-team";
import type { SlackWebError } from "../transport/slack-errors";
import { SlackWeb } from "../transport/web-api";

const Posted = Schema.Struct({ ts: Schema.String, message: Schema.Unknown });

const notSent = (reason: string): SlackSendOutcome => ({
  _tag: "NotSent",
  reason,
});

const RESPONSE_UNREADABLE = "decode";

const afterPosting = (error: SlackWebError): SlackSendOutcome => {
  switch (error._tag) {
    case "SlackSignedOut":
      return notSent("no Slack session");
    case "SlackAuthExpired":
      return notSent(error.error);
    case "SlackRateLimited":
      return { _tag: "Unknown", reason: "Slack is rate limiting" };
    default:
      return error.transient || error.error === RESPONSE_UNREADABLE
        ? { _tag: "Unknown", reason: error.error }
        : notSent(error.error);
  }
};

export class SlackSend extends Context.Tag("@avazal/desktop/SlackSend")<
  SlackSend,
  {
    readonly send: (
      request: SlackSendRequest
    ) => Effect.Effect<SlackSendOutcome>;
  }
>() {}

export const SlackSendLive = Layer.effect(
  SlackSend,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;

    const post = (teamId: string, request: SlackSendRequest) =>
      web
        .call(
          teamId,
          "chat.postMessage",
          postMessageForm(
            request.conversationId,
            {
              content: request.content,
              broadcast: request.broadcast,
              threadRootId: request.threadRootId ?? undefined,
            },
            request.clientMessageId
          ),
          Posted
        )
        .pipe(
          Effect.map(
            ({ ts, message }): SlackSendOutcome => ({
              _tag: "Sent",
              messageId: ts,
              message,
            })
          ),
          Effect.catchAll((error) => Effect.succeed(afterPosting(error)))
        );

    const send = (request: SlackSendRequest) =>
      sessionTeam(web, api, request.workspaceId).pipe(
        Effect.matchEffect({
          onFailure: (reason) => Effect.succeed(notSent(reason)),
          onSuccess: (teamId) => post(teamId, request),
        }),
        Effect.tap((outcome) =>
          Effect.annotateCurrentSpan({ outcome: outcome._tag })
        ),
        Effect.withSpan("SlackSend.send", {
          attributes: {
            workspaceId: request.workspaceId,
            conversationId: request.conversationId,
          },
        })
      );

    return SlackSend.of({ send });
  })
);
