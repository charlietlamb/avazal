import {
  linkUrls,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import {
  LINK_ICON_PATH,
  LINK_IMAGE_PATH,
} from "@avazal/schema/mail/api/link-titles";

export type LinkIconScheme = "light" | "dark";

const SCREENSHOT_HOSTS = new Set(["cln.sh", "share.cleanshot.com"]);

const parsed = (url: string) => (URL.canParse(url) ? new URL(url) : null);

export const linkIconUrl = (url: string, scheme: LinkIconScheme) => {
  const page = parsed(url);
  return page === null || !page.protocol.startsWith("http")
    ? null
    : `${LINK_ICON_PATH}?url=${encodeURIComponent(page.origin)}&scheme=${scheme}`;
};

export const linkImageUrl = (url: string) =>
  `${LINK_IMAGE_PATH}?url=${encodeURIComponent(url)}`;

export const screenshotLinks = (
  content: RichText,
  covered: ReadonlySet<string> = new Set()
) =>
  linkUrls(content).filter(
    (url) =>
      SCREENSHOT_HOSTS.has(parsed(url)?.hostname ?? "") && !covered.has(url)
  );
