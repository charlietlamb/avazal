import type { SlackFailure } from "@avazal/schema/desktop/slack/slack-failure";
import type {
  SlackRequest,
  SlackRequestTag,
} from "@avazal/schema/desktop/slack/slack-request";
import type { Effect, Schema } from "effect";
import type { SlackWebError } from "../transport/slack-errors";
import type { SlackWeb } from "../transport/web-api";

export type SlackRequests = {
  readonly [K in SlackRequestTag]: Extract<SlackRequest, { readonly _tag: K }>;
};

export type SlackSuccess = {
  readonly [K in SlackRequestTag]: Schema.WithResult.Success<SlackRequests[K]>;
};

export type SlackHandlers<T extends SlackRequestTag = SlackRequestTag> = {
  readonly [K in T]: {
    readonly resync: boolean;
    readonly run: (
      teamId: string,
      request: SlackRequests[K]
    ) => Effect.Effect<SlackSuccess[K], SlackFailure | SlackWebError, SlackWeb>;
  };
};
