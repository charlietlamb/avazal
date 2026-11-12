import type { DesktopBridge } from "@avazal/schema/desktop/bridge";
import {
  type SlackFailure,
  SlackNotDone,
  SlackUnconfirmed,
} from "@avazal/schema/desktop/slack/slack-failure";
import {
  resultOf,
  SlackRequest,
} from "@avazal/schema/desktop/slack/slack-request";
import { Cause, Exit, Option, Schema } from "effect";

export type DesktopCaller = NonNullable<DesktopBridge["call"]>;

class SlackRequestFailed extends Error {
  readonly failure: SlackFailure;

  constructor(failure: SlackFailure) {
    super(failure.reason);
    this.failure = failure;
  }
}

const encodeRequest = Schema.encodeSync(SlackRequest);

const UNREACHABLE = new SlackNotDone({
  reason: "the desktop app couldn't reach Slack",
});
const UNREADABLE = new SlackUnconfirmed({
  reason: "the desktop app gave an answer Avazal can't read",
});

/* Asks the desktop app's Slack session; rejects with SlackRequestFailed so callers can tell refused from unconfirmed. */
export const askSlack = async <R extends SlackRequest>(
  call: DesktopCaller,
  request: R
): Promise<Schema.WithResult.Success<R>> => {
  const decodeExit = Schema.decodeUnknownOption(
    Schema.exitSchema(resultOf(request))
  );
  const exit = await call("slackRequest", encodeRequest(request)).then(
    (answer) =>
      Option.getOrElse(decodeExit(answer), () => Exit.fail(UNREADABLE)),
    () => Exit.fail(UNREACHABLE)
  );
  if (Exit.isSuccess(exit)) {
    return exit.value as Schema.WithResult.Success<R>;
  }
  throw new SlackRequestFailed(
    Option.getOrElse(Cause.failureOption(exit.cause), () => UNREADABLE)
  );
};

export const isRefused = (error: unknown) =>
  error instanceof SlackRequestFailed && error.failure._tag === "SlackNotDone";

const SLACK_REASONS: Readonly<Record<string, string>> = {
  restricted_action: "Your workspace only lets admins do this",
  "no Slack session": "Sign in to Slack in the desktop app",
  not_in_channel: "Join the channel first",
  channel_not_found: "Slack couldn't find this channel",
  method_not_supported_for_channel_type: "Slack doesn't allow this here",
};

/* Slack's refusals arrive as error codes; the known ones read as plain language, the rest name the code. */
export const slackFailureLine = (error: unknown) => {
  if (!(error instanceof SlackRequestFailed)) {
    return null;
  }
  const { reason } = error.failure;
  return SLACK_REASONS[reason] ?? `Slack said ${reason}`;
};
