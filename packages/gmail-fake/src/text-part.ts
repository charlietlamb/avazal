import type { FakePart } from "./mailbox";

export const textPart = (mimeType: string, text: string): FakePart => ({
  mimeType,
  headers: [{ name: "Content-Type", value: `${mimeType}; charset="UTF-8"` }],
  body: {
    data: Buffer.from(text).toString("base64url"),
    size: Buffer.byteLength(text),
  },
});
