import type { ProviderBody } from "@avazal/mail/mail-provider";
import iconv from "iconv-lite";
import { deliveryReport } from "./delivery-report";
import { htmlText, plainText } from "./mail-text";
import type { Message, MessagePart } from "./wire";

interface Rendered {
  readonly html: string | undefined;
  readonly text: string | undefined;
}

interface InlineImage {
  readonly attachmentId: string | undefined;
  readonly contentId: string;
  readonly data: string | undefined;
  readonly mimeType: string;
}

const NOTHING: Rendered = { html: undefined, text: undefined };
const MAX_INLINE_BYTES = 4_000_000;
const CID_REFERENCE = /cid:([^"'\s)>]+)/gi;
const ANGLE_BRACKETS = /^<|>$/g;
const ATTACHMENT_DISPOSITION = /^\s*attachment/i;
const IMAGE_TAG = /<img\b/i;

const headerOf = (part: MessagePart, name: string) =>
  part.headers?.find((header) => header.name.toLowerCase() === name)?.value;

const parameterOf = (value: string, name: string) =>
  new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*"?([^";]+)"?`, "i")
    .exec(value)?.[1]
    ?.trim();

const contentType = (part: MessagePart) =>
  headerOf(part, "content-type") ?? part.mimeType;

const META_CHARSET = /<meta[^>]+charset\s*=\s*["']?\s*([\w.:-]+)/i;
const SNIFF_BYTES = 2048;
const UTF8 = new TextDecoder("utf-8", { fatal: true });

const decodeCharset = (bytes: Buffer, charset: string) => {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return iconv.encodingExists(charset)
      ? iconv.decode(bytes, charset)
      : new TextDecoder("utf-8").decode(bytes);
  }
};

const decodeUndeclared = (bytes: Buffer, type: string) => {
  const declared =
    type === "text/html"
      ? META_CHARSET.exec(
          bytes.subarray(0, SNIFF_BYTES).toString("latin1")
        )?.[1]
      : undefined;
  if (declared !== undefined) {
    return decodeCharset(bytes, declared);
  }
  try {
    return UTF8.decode(bytes);
  } catch {
    return decodeCharset(bytes, "windows-1252");
  }
};

const decoded = (part: MessagePart, type: string) => {
  if (part.body?.data === undefined) {
    return;
  }
  const bytes = Buffer.from(part.body.data, "base64url");
  const charset = parameterOf(contentType(part), "charset");
  return charset === undefined
    ? decodeUndeclared(bytes, type)
    : decodeCharset(bytes, charset);
};

const isAttachment = (part: MessagePart) =>
  (part.filename ?? "") !== "" ||
  ATTACHMENT_DISPOSITION.test(headerOf(part, "content-disposition") ?? "");

const flowedOptions = (part: MessagePart) => {
  const type = contentType(part);
  return {
    flowed: parameterOf(type, "format")?.toLowerCase() === "flowed",
    delsp: parameterOf(type, "delsp")?.toLowerCase() === "yes",
  };
};

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const textAsHtml = (text: string) =>
  `<div style="white-space:pre-wrap">${escapeHtml(text)}</div>`;

const leaf = (part: MessagePart, type: string): Rendered => {
  const content = decoded(part, type);
  if (content === undefined) {
    return NOTHING;
  }
  return type === "text/html"
    ? { html: content, text: undefined }
    : { html: undefined, text: plainText(content, flowedOptions(part)) };
};

const isEmptyHtml = (html: string) =>
  htmlText(html) === "" && !IMAGE_TAG.test(html);

const alternatives = (options: readonly Rendered[]): Rendered => {
  const html = options.findLast((option) => option.html !== undefined)?.html;
  const text = options.findLast((option) => option.text !== undefined)?.text;
  return {
    html:
      html !== undefined && text !== undefined && isEmptyHtml(html)
        ? undefined
        : html,
    text,
  };
};

const combined = (sections: readonly Rendered[]): Rendered => {
  const present = sections.filter(
    (section) => section.html !== undefined || section.text !== undefined
  );
  if (present.length === 0) {
    return NOTHING;
  }
  const anyHtml = present.some((section) => section.html !== undefined);
  return {
    html: anyHtml
      ? present
          .map((section) => section.html ?? textAsHtml(section.text ?? ""))
          .join("")
      : undefined,
    text: present
      .map((section) => section.text ?? htmlText(section.html ?? ""))
      .join("\n\n"),
  };
};

const render = (part: MessagePart): Rendered => {
  if (isAttachment(part)) {
    return NOTHING;
  }
  const type = part.mimeType.toLowerCase();
  if (type === "text/plain" || type === "text/html") {
    return leaf(part, type);
  }
  const children = part.parts ?? [];
  if (type === "multipart/alternative") {
    return alternatives(children.map(render));
  }
  if (type === "multipart/related") {
    const root = children[0];
    return root === undefined ? NOTHING : render(root);
  }
  if (type.startsWith("multipart/") || type === "message/rfc822") {
    return combined(children.map(render));
  }
  return NOTHING;
};

const inlineImages = (part: MessagePart): readonly InlineImage[] => {
  const contentId = headerOf(part, "content-id");
  const own: readonly InlineImage[] =
    contentId !== undefined && part.mimeType.toLowerCase().startsWith("image/")
      ? [
          {
            contentId: contentId.replace(ANGLE_BRACKETS, "").toLowerCase(),
            mimeType: part.mimeType.toLowerCase(),
            data: part.body?.data,
            attachmentId: part.body?.attachmentId,
          },
        ]
      : [];
  return [...own, ...(part.parts ?? []).flatMap(inlineImages)];
};

const referencedIds = (html: string) =>
  new Set(
    [...html.matchAll(CID_REFERENCE)].map(([, id]) =>
      decodeURIComponent(id ?? "").toLowerCase()
    )
  );

const referencedImages = (message: Message) => {
  const html = render(message.payload).html;
  if (html === undefined) {
    return [];
  }
  const wanted = referencedIds(html);
  return inlineImages(message.payload).filter((image) =>
    wanted.has(image.contentId)
  );
};

export const missingInlineImages = (message: Message) =>
  referencedImages(message).flatMap((image) =>
    image.data === undefined && image.attachmentId !== undefined
      ? [image.attachmentId]
      : []
  );

const dataUris = (
  message: Message,
  attachments: ReadonlyMap<string, string>
) => {
  const uris = new Map<string, string>();
  let budget = MAX_INLINE_BYTES;
  for (const image of referencedImages(message)) {
    const data =
      image.data ??
      (image.attachmentId === undefined
        ? undefined
        : attachments.get(image.attachmentId));
    const bytes =
      data === undefined ? undefined : Buffer.from(data, "base64url");
    if (bytes !== undefined && bytes.length <= budget) {
      budget -= bytes.length;
      uris.set(
        image.contentId,
        `data:${image.mimeType};base64,${bytes.toString("base64")}`
      );
    }
  }
  return uris;
};

const resolveInlineImages = (
  html: string,
  message: Message,
  attachments: ReadonlyMap<string, string>
) => {
  const uris = dataUris(message, attachments);
  return html.replace(
    CID_REFERENCE,
    (reference, id: string) =>
      uris.get(decodeURIComponent(id).toLowerCase()) ?? reference
  );
};

export const toBody = (
  message: Message,
  attachments: ReadonlyMap<string, string> = new Map()
): ProviderBody => {
  const { html, text } = render(message.payload);
  const report = deliveryReport(message.payload);
  return {
    ...(report === undefined ? {} : { deliveryReport: report }),
    html:
      html === undefined
        ? undefined
        : resolveInlineImages(html, message, attachments),
    text: text ?? (html === undefined ? "" : htmlText(html)),
  };
};
