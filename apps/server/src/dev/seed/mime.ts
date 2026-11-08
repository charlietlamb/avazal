import type { MessagePart } from "@avazal/gmail/transport/wire";

type MessageHeader = NonNullable<MessagePart["headers"]>[number];

export type Charset = "utf-8" | "iso-8859-1" | "windows-1251";

const CYRILLIC_START = 0x4_10;
const CYRILLIC_END = 0x4_4f;
const CP1251_OFFSET = 0xc0;

const cp1251 = (text: string) =>
  Buffer.from(
    [...text].map((char) => {
      const code = char.codePointAt(0) ?? 0x3f;
      if (code >= CYRILLIC_START && code <= CYRILLIC_END) {
        return code - CYRILLIC_START + CP1251_OFFSET;
      }
      return code < 0x80 ? code : 0x3f;
    })
  );

const ENCODERS: Record<Charset, (text: string) => Buffer> = {
  "utf-8": (text) => Buffer.from(text, "utf8"),
  "iso-8859-1": (text) => Buffer.from(text, "latin1"),
  "windows-1251": cp1251,
};

const leaf = (
  mimeType: string,
  bytes: Buffer,
  headers: readonly MessageHeader[]
): MessagePart => ({
  mimeType,
  filename: "",
  headers,
  body: { size: bytes.length, data: bytes.toString("base64url") },
});

const textLeaf = (mimeType: string, content: string, charset: Charset) =>
  leaf(mimeType, ENCODERS[charset](content), [
    { name: "Content-Type", value: `${mimeType}; charset="${charset}"` },
    { name: "Content-Transfer-Encoding", value: "quoted-printable" },
  ]);

export const plain = (content: string, charset: Charset = "utf-8") =>
  textLeaf("text/plain", content, charset);

export const flowed = (content: string, delsp: boolean): MessagePart =>
  leaf("text/plain", Buffer.from(content, "utf8"), [
    {
      name: "Content-Type",
      value: `text/plain; charset="utf-8"; format=flowed${delsp ? "; delsp=yes" : ""}`,
    },
  ]);

export const textAttachment = (
  filename: string,
  content: string
): MessagePart => ({
  ...leaf("text/plain", Buffer.from(content, "utf8"), [
    { name: "Content-Type", value: `text/plain; name="${filename}"` },
    {
      name: "Content-Disposition",
      value: `attachment; filename="${filename}"`,
    },
  ]),
  filename,
});

export const html = (content: string, charset: Charset = "utf-8") =>
  textLeaf("text/html", content, charset);

const BOUNDARY_SALT = "avazal";

const multipart =
  (subtype: string) =>
  (...parts: readonly MessagePart[]): MessagePart => ({
    mimeType: `multipart/${subtype}`,
    filename: "",
    headers: [
      {
        name: "Content-Type",
        value: `multipart/${subtype}; boundary="${BOUNDARY_SALT}_${subtype}"`,
      },
    ],
    body: { size: 0 },
    parts,
  });

export const report = multipart("report");

export const deliveryStatus = (
  blocks: readonly Readonly<Record<string, string>>[]
): MessagePart =>
  leaf(
    "message/delivery-status",
    Buffer.from(
      blocks
        .map((block) =>
          Object.entries(block)
            .map(([name, value]) => `${name}: ${value}`)
            .join("\r\n")
        )
        .join("\r\n\r\n"),
      "utf8"
    ),
    [{ name: "Content-Type", value: "message/delivery-status" }]
  );

export const alternative = multipart("alternative");
export const related = multipart("related");
export const mixed = multipart("mixed");

export interface InlineImage {
  readonly base64: string;
  readonly contentId: string;
  readonly filename: string;
}

export const imageAttachmentId = (image: InlineImage) =>
  `att_${image.contentId.replaceAll(/[^a-z0-9]/gi, "_")}`;

export const inlineImage = (image: InlineImage): MessagePart => ({
  mimeType: "image/png",
  filename: image.filename,
  headers: [
    { name: "Content-Type", value: `image/png; name="${image.filename}"` },
    {
      name: "Content-Disposition",
      value: `inline; filename="${image.filename}"`,
    },
    { name: "Content-ID", value: `<${image.contentId}>` },
    { name: "Content-Transfer-Encoding", value: "base64" },
  ],
  body: {
    size: Buffer.from(image.base64, "base64").length,
    attachmentId: imageAttachmentId(image),
  },
});

export const attachment = (
  filename: string,
  mimeType: string,
  size: number
): MessagePart => ({
  mimeType,
  filename,
  headers: [
    { name: "Content-Type", value: `${mimeType}; name="${filename}"` },
    {
      name: "Content-Disposition",
      value: `attachment; filename="${filename}"`,
    },
    { name: "Content-Transfer-Encoding", value: "base64" },
  ],
  body: { size, attachmentId: `seed_${filename.replaceAll(".", "_")}` },
});
