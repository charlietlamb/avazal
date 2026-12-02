import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected, WorkspacePath } from "../../chat/api/chat";
import { Authentication } from "../authentication";

export const DISPOSABLE_SLACK_LIST = "F0CD6C1JAF4";

export const SlackColumnCheckRun = Schema.Struct({ listId: Schema.String });

export const SlackOAuthCheck = Schema.Struct({
  check: Schema.Literal(4, 6),
  method: Schema.String,
  args: Schema.Array(Schema.String),
  ok: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
});
export type SlackOAuthCheck = typeof SlackOAuthCheck.Type;

export class SlackColumnChecksRefused extends Schema.TaggedError<SlackColumnChecksRefused>()(
  "SlackColumnChecksRefused",
  { listId: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class ChatSlackColumnChecksApi extends HttpApiGroup.make(
  "chatSlackColumnChecks"
)
  .add(
    HttpApiEndpoint.post(
      "run",
      "/v1/chat/workspaces/:workspaceId/dev/slack-column-checks"
    )
      .setPath(WorkspacePath)
      .setPayload(SlackColumnCheckRun)
      .addSuccess(Schema.Array(SlackOAuthCheck))
      .addError(SlackColumnChecksRefused)
  )
  .addError(HttpApiError.NotFound)
  .addError(ChatRejected)
  .middleware(Authentication) {}
