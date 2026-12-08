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
import { desktop } from "@/lib/desktop/desktop";
import { DesktopRequired } from "@/lib/desktop/desktop-required";

export type DesktopCaller = NonNullable<DesktopBridge["call"]>;

const SLACK_REASONS: Readonly<Record<string, string>> = {
  restricted_action: "Your workspace only lets admins do this",
  invalid_command: "Slack doesn't have that command here",
  "no Slack session": "Sign in to Slack in the desktop app",
  not_in_channel: "Join the channel first",
  channel_not_found: "Slack couldn't find this channel",
  method_not_supported_for_channel_type: "Slack doesn't allow this here",
};
const SLACK_CODE = /^[a-z_]+$/;

const lineOf = ({ reason, method }: SlackFailure) => {
  const known = SLACK_REASONS[reason];
  if (known !== undefined) {
    return known;
  }
  if (!SLACK_CODE.test(reason)) {
    return `${reason.charAt(0).toUpperCase()}${reason.slice(1)}`;
  }
  return method === undefined
    ? `Slack said ${reason}`
    : `Slack said ${reason} to ${method}`;
};

export class SlackRequestFailed extends Error {
  readonly failure: SlackFailure;

  constructor(failure: SlackFailure) {
    super(lineOf(failure));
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

export const askSlack = async <R extends SlackRequest>(
  call: DesktopCaller,
  request: R
): Promise<Schema.WithResult.Success<R>> => {
  const decodeExit = Schema.decodeUnknownOption(
    Schema.exitSchema(resultOf(request))
  );
  type Result = Exit.Exit<Schema.WithResult.Success<R>, SlackFailure>;
  const exit = await call("slackRequest", encodeRequest(request)).then<
    Result,
    Result
  >(
    (answer) =>
      Option.getOrElse(decodeExit(answer), () => Exit.fail(UNREADABLE)),
    () => Exit.fail(UNREACHABLE)
  );
  if (Exit.isSuccess(exit)) {
    return exit.value;
  }
  throw new SlackRequestFailed(
    Option.getOrElse(Cause.failureOption(exit.cause), () => UNREADABLE)
  );
};

export const isRefused = (error: unknown) =>
  error instanceof SlackRequestFailed && error.failure._tag === "SlackNotDone";

export const slackFailureLine = (error: unknown) =>
  error instanceof SlackRequestFailed ? error.message : null;

export const canAskSlack = () => desktop?.call !== undefined;

export const askDesktopSlack = <R extends SlackRequest>(
  request: R,
  missing: string
) => {
  const call = desktop?.call;
  return call === undefined
    ? Promise.reject(new DesktopRequired({ message: missing }))
    : askSlack(call, request);
};
