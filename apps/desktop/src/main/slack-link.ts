import { slackAppUrl } from "@avazal/schema/chat/slack/deep-link";
import { shell } from "electron";

const OPENABLE = new Set(["slack:", "https:"]);

export const openSlack = async (url: string) => {
  const target = slackAppUrl(url) ?? url;
  if (URL.canParse(target) && OPENABLE.has(new URL(target).protocol)) {
    await shell.openExternal(target);
  }
};
