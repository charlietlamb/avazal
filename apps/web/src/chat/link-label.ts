export interface LinkLabel {
  readonly detail: string | null;
  readonly label: string;
}

const WWW = /^www\./;
const TRAILING_SLASH = /\/$/;

const parse = (url: string): URL | null => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

const bare = (url: URL) =>
  `${url.host.replace(WWW, "")}${url.pathname}`.replace(TRAILING_SLASH, "");

export const linkLabel = (url: string, text: string | null): LinkLabel => {
  const parsed = parse(url);
  if (parsed === null) {
    return { label: text ?? url, detail: null };
  }
  const shown = text?.trim() ?? "";
  if (shown === "" || shown === url || parse(shown) !== null) {
    return { label: bare(parsed), detail: null };
  }
  if (shown.replace(WWW, "") === bare(parsed)) {
    return { label: shown, detail: null };
  }
  return { label: shown, detail: parsed.host.replace(WWW, "") };
};
