const HEADER_BREAK = /\r?\n\r?\n/;
const LINE_BREAK = /\r?\n/;
const ENCODED_WORD = /=\?UTF-8\?B\?([^?]*)\?=/gi;
const THREADING_HEADERS = ["In-Reply-To", "References"] as const;

export interface OutgoingRaw {
  readonly bcc: string | undefined;
  readonly cc: string | undefined;
  readonly headers: Readonly<Record<string, string>>;
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

const decodeWords = (value: string) =>
  value.replace(ENCODED_WORD, (_, encoded: string) =>
    Buffer.from(encoded, "base64").toString("utf8")
  );

export const parseOutgoing = (raw: string): OutgoingRaw => {
  const [head = "", ...rest] = raw.split(HEADER_BREAK);
  const headers = new Map(
    head.split(LINE_BREAK).flatMap((line) => {
      const colon = line.indexOf(":");
      return colon <= 0
        ? []
        : [
            [
              line.slice(0, colon).trim().toLowerCase(),
              line.slice(colon + 1).trim(),
            ] as const,
          ];
    })
  );
  return {
    to: headers.get("to") ?? "",
    cc: headers.get("cc"),
    bcc: headers.get("bcc"),
    subject: decodeWords(headers.get("subject") ?? ""),
    headers: Object.fromEntries(
      THREADING_HEADERS.flatMap((name) => {
        const value = headers.get(name.toLowerCase());
        return value === undefined ? [] : [[name, value] as const];
      })
    ),
    text: rest.join("\n\n"),
  };
};
