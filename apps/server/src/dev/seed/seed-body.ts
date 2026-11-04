import { receivedFiles } from "@avazal/gmail/attachments";
import { toBody } from "@avazal/gmail/body";
import { toProviderMessage } from "@avazal/gmail/messages";
import type { Message } from "@avazal/gmail/wire";
import type {
  DeliveryReportEntry,
  ReceivedFile,
} from "@avazal/mail/mail-provider";
import { imageAttachmentId } from "./mime";
import type { SeedMessage } from "./seed-case";

export interface SeedBody {
  readonly attachments: readonly ReceivedFile[];
  readonly deliveryReport: readonly DeliveryReportEntry[] | undefined;
  readonly html: string | null;
  readonly snippet: string;
  readonly text: string;
}

const SNIPPET_CHARS = 200;
const WHITESPACE = /\s+/g;

const snippetOf = (text: string) =>
  text.replace(WHITESPACE, " ").trim().slice(0, SNIPPET_CHARS);

export const seedBody = (message: SeedMessage): SeedBody => {
  if (message.mime === undefined) {
    return {
      text: message.text,
      html: null,
      snippet: snippetOf(message.text),
      deliveryReport: undefined,
      attachments: [],
    };
  }
  const wire: Message = {
    id: "seed",
    threadId: "seed",
    labelIds: [],
    internalDate: 0,
    snippet: message.mime.snippet,
    payload: message.mime.payload,
  };
  const attachments = new Map(
    (message.mime.images ?? []).map((image) => [
      imageAttachmentId(image),
      Buffer.from(image.base64, "base64").toString("base64url"),
    ])
  );
  const body = toBody(wire, attachments);
  return {
    text: body.text,
    html: body.html ?? null,
    snippet: toProviderMessage(wire).snippet,
    deliveryReport: body.deliveryReport,
    attachments: receivedFiles(wire.payload),
  };
};
