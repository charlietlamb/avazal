import { Option } from "effect";
import type { MessageAuthor } from "../../chat/messages/message";
import type { RichText } from "../../chat/messages/rich-text";
import { richTextUrls } from "../../refs/link-urls";
import { HARNESS_IDS, HARNESS_INFO } from "./catalog";
import type { HarnessId } from "./harness";
import { routeOf } from "./routes";

export interface VendorSession {
  readonly harness: HarnessId;
  readonly mirror: boolean;
  readonly sessionId: string;
  readonly url: string;
}

export interface VendorReply {
  readonly attachments: readonly unknown[];
  readonly author: MessageAuthor;
  readonly content: RichText;
}

const WEB_URL = /^https?:\/\//i;

const stringsIn = (value: unknown): readonly string[] => {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(stringsIn);
  }
  return value !== null && typeof value === "object"
    ? Object.values(value).flatMap(stringsIn)
    : [];
};

const replyUrls = (reply: VendorReply) => [
  ...richTextUrls(reply.content),
  ...stringsIn(reply.attachments).filter((text) => WEB_URL.test(text)),
];

export const vendorSessionIn = (reply: VendorReply): VendorSession | null => {
  const { author } = reply;
  if (author._tag !== "App") {
    return null;
  }
  const urls = replyUrls(reply);
  const sessions = HARNESS_IDS.flatMap((harness) => {
    const app = HARNESS_INFO[harness].slackApp;
    if (app === null || (app.appId !== null && app.appId !== author.appId)) {
      return [];
    }
    return urls.flatMap((url) => {
      const sessionId = app.sessionLink.exec(url)?.[1];
      return sessionId === undefined
        ? []
        : [
            {
              harness,
              mirror: Option.isSome(routeOf(harness, "mirror")),
              sessionId,
              url,
            },
          ];
    });
  });
  return sessions[0] ?? null;
};
