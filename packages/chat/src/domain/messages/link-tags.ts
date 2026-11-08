import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { richTextUrls } from "@avazal/schema/refs/link-urls";

export const LINK_TAG = "has:link";

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
};

export const linkTags = (content: RichText): readonly string[] => {
  const urls = richTextUrls(content);
  if (urls.length === 0) {
    return [];
  }
  const hosts = new Set(
    urls.flatMap((url) => {
      const host = hostOf(url);
      return host === null || host === "" ? [] : [`domain:${host}`];
    })
  );
  return [LINK_TAG, ...hosts];
};
