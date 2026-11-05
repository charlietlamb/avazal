import { DesktopCall } from "@avazal/schema/desktop/desktop";
import type { DesktopBridge } from "@avazal/schema/desktop/bridge";
import type { SlackActionRequest } from "@avazal/schema/desktop/slack-actions";
import { Option, Schema } from "effect";

const { input, output } = DesktopCall.slackAction;
const encodeRequest = Schema.encodeSync(input);
const decodeOutcome = Schema.decodeUnknownOption(output);

class SlackActionFailed extends Error {}

export type DesktopCaller = NonNullable<DesktopBridge["call"]>;

export const runSlackAction = async (
  call: DesktopCaller,
  request: SlackActionRequest
) => {
  const outcome = await call("slackAction", encodeRequest(request)).then(
    decodeOutcome,
    () => Option.none()
  );
  if (Option.isNone(outcome)) {
    throw new SlackActionFailed("the desktop app couldn't reach Slack");
  }
  if (outcome.value._tag !== "Done") {
    throw new SlackActionFailed(outcome.value.reason);
  }
};
