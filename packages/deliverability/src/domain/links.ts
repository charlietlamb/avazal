const URL_IN_TEXT = /https?:\/\/[^\s<>"')\]]+/gi;
const HREF = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
const TAGS = /<[^>]+>/g;
const DOMAIN_IN_TEXT = /\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/i;
const HIDDEN_STYLE =
  /style\s*=\s*["'][^"']*(display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?:px)?\s*[;"']|opacity\s*:\s*0(?:\.0+)?\s*[;"'])[^"']*["'][^>]*>\s*[^<\s]/i;
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;
const LEADING_WWW = /^www\./;

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(LEADING_WWW, "");
  } catch {
    return "";
  }
};

export const linksIn = (text: string, html: string | undefined) => [
  ...new Set([
    ...(text.match(URL_IN_TEXT) ?? []).map((url) =>
      url.replace(TRAILING_PUNCTUATION, "")
    ),
    ...[...(html ?? "").matchAll(HREF)].flatMap(([, href]) =>
      href?.startsWith("http") ? [href] : []
    ),
  ]),
];

const sameSite = (shown: string, target: string) =>
  target === shown ||
  target.endsWith(`.${shown}`) ||
  shown.endsWith(`.${target}`);

export const linkTextMismatches = (html: string | undefined) =>
  [...(html ?? "").matchAll(HREF)].flatMap(([, href, inner]) => {
    const target = hostOf(href ?? "");
    const shown = DOMAIN_IN_TEXT.exec((inner ?? "").replace(TAGS, ""))?.[1]
      ?.toLowerCase()
      .replace(LEADING_WWW, "");
    return target && shown && !sameSite(shown, target) ? [shown] : [];
  });

export const hasHiddenText = (html: string | undefined) =>
  HIDDEN_STYLE.test(html ?? "");
