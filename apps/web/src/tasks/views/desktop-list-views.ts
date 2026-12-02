import {
  type SlackListViewWrite,
  WriteListView,
} from "@avazal/schema/desktop/slack/slack-list-requests";
import { askDesktopSlack } from "@/lib/desktop/ask-slack";

export const writeSlackListView = (write: SlackListViewWrite) =>
  askDesktopSlack(
    new WriteListView(write),
    "Saving views to Slack needs the desktop app"
  );
