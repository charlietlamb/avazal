import type { DeliveryReportEntry } from "@avazal/mail/ports/mail-provider";
import type { MessagePart } from "../transport/wire";

const DELIVERY_STATUS = new Set([
  "message/delivery-status",
  "message/global-delivery-status",
]);
const RFC822_HEADERS = new Set([
  "text/rfc822-headers",
  "message/rfc822-headers",
]);
const EMBEDDED_MESSAGE = new Set(["message/rfc822", "message/global"]);
const BLOCK_BREAK = /\r?\n[ \t]*\r?\n/;
const LINE_BREAK = /\r?\n/;
const FOLD = /\r?\n[ \t]+/g;
const ANGLE_ID = /<[^<>\s]+@[^<>\s]+>/;
const WHITESPACE = /\s/;

type Fields = ReadonlyMap<string, string>;

const textOf = (part: MessagePart) =>
  part.body?.data === undefined
    ? undefined
    : Buffer.from(part.body.data, "base64url").toString("utf8");

const parseFields = (block: string): Fields =>
  new Map(
    block
      .replace(FOLD, " ")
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

const headerFields = (part: MessagePart): Fields =>
  new Map(
    (part.headers ?? []).map(
      (header) => [header.name.toLowerCase(), header.value.trim()] as const
    )
  );

const statusBlocks = (part: MessagePart): readonly Fields[] => {
  const text = textOf(part);
  if (text !== undefined) {
    return text.split(BLOCK_BREAK).map(parseFields);
  }
  return (part.parts ?? []).map(headerFields);
};

const walk = (part: MessagePart): readonly MessagePart[] => [
  part,
  ...(part.parts ?? []).flatMap(walk),
];

const typed = (value: string | undefined) => {
  if (value === undefined) {
    return;
  }
  const semicolon = value.indexOf(";");
  return (semicolon === -1 ? value : value.slice(semicolon + 1)).trim();
};

const messageIdIn = (fields: Fields) =>
  ANGLE_ID.exec(fields.get("message-id") ?? "")?.[0];

const xOriginalId = (fields: Fields) =>
  ANGLE_ID.exec(fields.get("x-original-message-id") ?? "")?.[0];

const originalMessageId = (parts: readonly MessagePart[]) => {
  for (const part of parts) {
    const type = part.mimeType.toLowerCase();
    if (RFC822_HEADERS.has(type)) {
      const id = messageIdIn(parseFields(textOf(part) ?? ""));
      if (id) {
        return id;
      }
    }
    if (EMBEDDED_MESSAGE.has(type)) {
      const id = walk(part)
        .map((inner) => messageIdIn(headerFields(inner)))
        .find((found) => found !== undefined);
      if (id) {
        return id;
      }
      const raw = textOf(part);
      const fromRaw =
        raw === undefined
          ? undefined
          : messageIdIn(parseFields(raw.split(BLOCK_BREAK)[0] ?? ""));
      if (fromRaw) {
        return fromRaw;
      }
    }
  }
};

const entryOf = (
  fields: Fields,
  original: string | undefined
): DeliveryReportEntry | undefined => {
  const finalRecipient = typed(
    fields.get("final-recipient") ?? fields.get("original-recipient")
  );
  const status = fields.get("status");
  if (!(finalRecipient && status)) {
    return;
  }
  const diagnosticCode = typed(fields.get("diagnostic-code"));
  const remoteMta = typed(fields.get("remote-mta"));
  return {
    finalRecipient: finalRecipient.toLowerCase(),
    status: status.split(WHITESPACE)[0] ?? status,
    action: (fields.get("action") ?? "failed").toLowerCase(),
    ...(diagnosticCode ? { diagnosticCode } : {}),
    ...(remoteMta ? { remoteMta } : {}),
    ...(original ? { originalMessageId: original } : {}),
  };
};

export const deliveryReport = (
  payload: MessagePart
): readonly DeliveryReportEntry[] | undefined => {
  const parts = walk(payload);
  const status = parts.find((part) =>
    DELIVERY_STATUS.has(part.mimeType.toLowerCase())
  );
  if (status === undefined) {
    return;
  }
  const blocks = statusBlocks(status);
  const original =
    originalMessageId(parts) ??
    blocks.map(xOriginalId).find((id) => id !== undefined);
  const entries = blocks.flatMap((fields) => {
    const entry = entryOf(fields, original);
    return entry ? [entry] : [];
  });
  return entries.length === 0 ? undefined : entries;
};
