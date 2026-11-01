export interface LinkLabel {
  readonly detail: string | null;
  readonly label: string;
}

const WWW = /^www\./;
const TRAILING_SLASH = /\/$/;
const WORDLIKE = /[\p{L}\p{N}]/u;

const parse = (url: string): URL | null => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

const bare = (url: URL) =>
  `${url.host.replace(WWW, "")}${url.pathname}`.replace(TRAILING_SLASH, "");

const meaningful = (text: string | null | undefined) => {
  const shown = text?.trim() ?? "";
  return WORDLIKE.test(shown) ? shown : "";
};

export const needsTitle = (url: string, text: string | null) => {
  const shown = meaningful(text);
  return (
    parse(url) !== null &&
    (shown === "" || shown === url || parse(shown) !== null)
  );
};

export const linkLabel = (
  url: string,
  text: string | null,
  title: string | null = null
): LinkLabel => {
  const parsed = parse(url);
  if (parsed === null) {
    return { label: text ?? url, detail: null };
  }
  const shown = meaningful(text);
  if (shown === "" || shown === url || parse(shown) !== null) {
    const pageTitle = meaningful(title);
    return pageTitle === ""
      ? { label: bare(parsed), detail: null }
      : { label: pageTitle, detail: parsed.host.replace(WWW, "") };
  }
  if (shown.replace(WWW, "") === bare(parsed)) {
    return { label: shown, detail: null };
  }
  return { label: shown, detail: parsed.host.replace(WWW, "") };
};
