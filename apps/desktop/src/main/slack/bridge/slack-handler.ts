import type { SlackFailure } from "@avazal/schema/desktop/slack/slack-failure";
import type {
  SlackRequest,
  SlackRequestTag,
} from "@avazal/schema/desktop/slack/slack-request";
import type { Effect, Schema } from "effect";
import type { SlackWebError } from "../transport/slack-errors";
import type { SlackWeb } from "../transport/web-api";

type RequestOf<T extends SlackRequestTag> = Extract<
  SlackRequest,
  { readonly _tag: T }
>;

export interface SlackHandler<R extends SlackRequest> {
  /* Whether Avazal's imported copy of Slack state must be refreshed once the request lands. */
  readonly resync: boolean;
  readonly run: (
    teamId: string,
    request: R
  ) => Effect.Effect<
    Schema.WithResult.Success<R>,
    SlackFailure | SlackWebError,
    SlackWeb
  >;
}

export type SlackHandlers<T extends SlackRequestTag = SlackRequestTag> = {
  readonly [K in T]: SlackHandler<RequestOf<K>>;
};
