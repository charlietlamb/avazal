const HEADER_BREAK = /\r?\n\r?\n/;
const LINE_BREAK = /\r?\n/;
const FOLD = /\r?\n(?=[ \t])/g;
const CRLF = /\r\n/g;
const BETWEEN_WORDS = /(=\?[^?]+\?[BQ]\?[^?]*\?=)\s+(?==\?)/gi;
const ENCODED_WORD = /=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi;
const SOFT_BREAK = /=\r?\n/g;
const HEX_PAIR = /^[0-9A-F]{2}$/i;
const LEADING_BREAK = /^\r?\n/;
const TRAILING_BREAK = /\r?\n$/;
const BOUNDARY = /boundary="?([^";]+)"?/i;
const THREADING_HEADERS = ["In-Reply-To", "References"] as const;

export interface OutgoingRaw {
  readonly bcc: string | undefined;
  readonly cc: string | undefined;
  readonly from: string | undefined;
  readonly headers: Readonly<Record<string, string>>;
  readonly html: string | undefined;
  readonly messageId: string | undefined;
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

interface Entity {
  readonly body: string;
  readonly headers: ReadonlyMap<string, string>;
}

const quotedPrintableBytes = (value: string) => {
  const unbroken = value.replace(SOFT_BREAK, "");
  const bytes: number[] = [];
  let index = 0;
  while (index < unbroken.length) {
    const hex = unbroken.slice(index + 1, index + 3);
    if (unbroken[index] === "=" && HEX_PAIR.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 3;
    } else {
      const character = String.fromCodePoint(unbroken.codePointAt(index) ?? 0);
      bytes.push(...Buffer.from(character));
      index += character.length;
    }
  }
  return Buffer.from(bytes).toString("utf8");
};

const decodeWords = (value: string) =>
  value
    .replace(BETWEEN_WORDS, "$1")
    .replace(ENCODED_WORD, (_, _charset, encoding: string, text: string) =>
      encoding.toUpperCase() === "B"
        ? Buffer.from(text, "base64").toString("utf8")
        : quotedPrintableBytes(text.replaceAll("_", " "))
    );

const parseEntity = (raw: string): Entity => {
  const [head = "", ...rest] = raw.split(HEADER_BREAK);
  const headers = new Map(
    head
      .replace(FOLD, "")
      .split(LINE_BREAK)
      .flatMap((line) => {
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
  return { headers, body: rest.join("\r\n\r\n") };
};

const decodedBody = (entity: Entity) => {
  const encoding = entity.headers.get("content-transfer-encoding") ?? "";
  const body =
    encoding.toLowerCase() === "quoted-printable"
      ? quotedPrintableBytes(entity.body)
      : entity.body;
  return body.replace(CRLF, "\n");
};

const parts = (entity: Entity) => {
  const boundary = entity.headers.get("content-type")?.match(BOUNDARY)?.[1];
  if (boundary === undefined) {
    return [entity];
  }
  return entity.body
    .split(`--${boundary}`)
    .slice(1, -1)
    .map((part) =>
      parseEntity(part.replace(LEADING_BREAK, "").replace(TRAILING_BREAK, ""))
    );
};

const partOf = (entities: readonly Entity[], type: string) => {
  const found = entities.find((entity) =>
    (entity.headers.get("content-type") ?? "text/plain").startsWith(type)
  );
  return found === undefined ? undefined : decodedBody(found);
};

const optionalHeader = (entity: Entity, name: string) => {
  const value = entity.headers.get(name);
  return value === undefined ? undefined : decodeWords(value);
};

export const parseOutgoing = (raw: string): OutgoingRaw => {
  const message = parseEntity(raw);
  const bodies = parts(message);
  return {
    to: optionalHeader(message, "to") ?? "",
    cc: optionalHeader(message, "cc"),
    bcc: optionalHeader(message, "bcc"),
    from: optionalHeader(message, "from"),
    subject: optionalHeader(message, "subject") ?? "",
    messageId: message.headers.get("message-id"),
    headers: Object.fromEntries(
      THREADING_HEADERS.flatMap((name) => {
        const value = message.headers.get(name.toLowerCase());
        return value === undefined ? [] : [[name, value] as const];
      })
    ),
    text: partOf(bodies, "text/plain") ?? "",
    html: partOf(bodies, "text/html"),
  };
};
