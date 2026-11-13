import type { MessageAuthor } from "../../chat/messages/message";
import type { RichText } from "../../chat/messages/rich-text";
import { richTextUrls } from "../../refs/link-urls";
import { HARNESS_INFO } from "./catalog";
import type { HarnessId } from "./harness";

export interface VendorSession {
  readonly harness: HarnessId;
  readonly sessionId: string;
}

const HARNESS_IDS = Object.keys(HARNESS_INFO) as readonly HarnessId[];

export const vendorSessionIn = (
  author: MessageAuthor,
  content: RichText
): VendorSession | null => {
  if (author._tag !== "App") {
    return null;
  }
  const harness = HARNESS_IDS.find(
    (id) => HARNESS_INFO[id].slackApp?.appId === author.appId
  );
  const link = harness === undefined ? null : HARNESS_INFO[harness].slackApp;
  if (harness === undefined || link === null) {
    return null;
  }
  const sessionId = richTextUrls(content)
    .map((url) => link.sessionLink.exec(url)?.[1])
    .find((id) => id !== undefined);
  return sessionId === undefined ? null : { harness, sessionId };
};
