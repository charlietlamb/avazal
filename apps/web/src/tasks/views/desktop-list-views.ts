import { DesktopCall } from "@avazal/schema/desktop/desktop";
import type { SlackListViewWrite } from "@avazal/schema/desktop/slack-list-views";
import { Option, Schema } from "effect";
import { desktop } from "@/lib/desktop/desktop";

const decodeOutcome = Schema.decodeUnknownOption(
  DesktopCall.writeSlackListView.output
);
const encodeWrite = Schema.encodeSync(DesktopCall.writeSlackListView.input);

/* Slack keeps views behind its own client session, so only the desktop app can write them. */
export const canWriteSlackViews = () => desktop?.call !== undefined;

export const writeSlackListView = async (
  write: SlackListViewWrite
): Promise<string> => {
  const call = desktop?.call;
  if (call === undefined) {
    throw new Error("Saving views to Slack needs the desktop app");
  }
  const answer = await call("writeSlackListView", encodeWrite(write));
  const outcome = Option.getOrNull(decodeOutcome(answer));
  if (outcome === null) {
    throw new Error("Slack didn't answer");
  }
  if (outcome._tag === "NotSaved") {
    throw new Error(outcome.reason);
  }
  return outcome.viewId;
};
