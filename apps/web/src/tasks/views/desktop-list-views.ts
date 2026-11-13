import {
  type SlackListViewWrite,
  WriteListView,
} from "@avazal/schema/desktop/slack/slack-list-requests";
import { askSlack } from "@/lib/desktop/ask-slack";
import { desktop } from "@/lib/desktop/desktop";

/* Slack keeps views behind its own client session, so only the desktop app can write them. */
export const canWriteSlackViews = () => desktop?.call !== undefined;

export const writeSlackListView = (write: SlackListViewWrite) => {
  const call = desktop?.call;
  if (call === undefined) {
    return Promise.reject(
      new Error("Saving views to Slack needs the desktop app")
    );
  }
  return askSlack(call, new WriteListView(write));
};
