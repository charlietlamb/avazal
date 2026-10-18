export const BATCH_SIZE = 50;

export interface BatchPart {
  readonly body: string;
  readonly contentId: string;
  readonly status: number;
}

const STATUS_LINE = /^HTTP\/1\.1 (\d{3})/m;
const CONTENT_ID = /^Content-ID: ?<?response-([^>\r\n]+)>?/im;
const BOUNDARY = /boundary=([^;]+)/;
const BODY_START = /\r?\n\r?\n/;

export const encodeBatch = (boundary: string, paths: readonly string[]) =>
  `${paths
    .map((path, index) =>
      [
        `--${boundary}`,
        "Content-Type: application/http",
        `Content-ID: <${index}>`,
        "",
        `GET ${path}`,
        "",
      ].join("\r\n")
    )
    .join("\r\n")}\r\n--${boundary}--`;

const splitOnce = (text: string, separator: RegExp) => {
  const match = separator.exec(text);
  return match
    ? [text.slice(0, match.index), text.slice(match.index + match[0].length)]
    : [text, ""];
};

export const decodeBatch = (
  contentType: string,
  body: string
): readonly BatchPart[] => {
  const boundary = contentType.match(BOUNDARY)?.[1]?.trim() ?? "";
  return body
    .split(`--${boundary}`)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== "--")
    .map((part) => {
      const [outer = "", inner = ""] = splitOnce(part, BODY_START);
      const [statusBlock = "", payload = ""] = splitOnce(inner, BODY_START);
      return {
        contentId: outer.match(CONTENT_ID)?.[1] ?? "",
        status: Number(statusBlock.match(STATUS_LINE)?.[1] ?? 0),
        body: payload.trim(),
      };
    });
};
