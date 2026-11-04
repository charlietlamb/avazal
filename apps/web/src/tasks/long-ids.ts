export interface TextSegment {
  readonly id: boolean;
  readonly text: string;
}

const LONG_ID =
  /\b(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{24})\b/gi;
const HEAD = 8;
const TAIL = 4;

const shortId = (id: string) => `${id.slice(0, HEAD)}…${id.slice(-TAIL)}`;

export const splitLongIds = (text: string): readonly TextSegment[] => {
  const segments: TextSegment[] = [];
  let from = 0;
  for (const match of text.matchAll(LONG_ID)) {
    if (match.index > from) {
      segments.push({ id: false, text: text.slice(from, match.index) });
    }
    segments.push({ id: true, text: shortId(match[0]) });
    from = match.index + match[0].length;
  }
  if (from < text.length) {
    segments.push({ id: false, text: text.slice(from) });
  }
  return segments;
};

const PROTOCOL = /^[a-z][a-z0-9+.-]*:\/\//i;

export const withoutProtocol = (url: string) => url.replace(PROTOCOL, "");
