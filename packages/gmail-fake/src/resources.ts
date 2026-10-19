import type {
  HistoryChange,
  Mailbox,
  StoredFile,
  StoredMessage,
} from "./mailbox";

export type MessageFormat = "minimal" | "metadata" | "full";

const base64Url = (text: string) => Buffer.from(text).toString("base64url");

const headersOf = (message: StoredMessage) => [
  { name: "From", value: message.from },
  { name: "To", value: message.to },
  ...(message.cc === undefined ? [] : [{ name: "Cc", value: message.cc }]),
  { name: "Subject", value: message.subject },
  { name: "Date", value: new Date(message.internalDate).toUTCString() },
  { name: "Message-ID", value: message.messageId },
  ...Object.entries(message.headers).map(([name, value]) => ({ name, value })),
];

const textPart = (mimeType: string, partId: string, text: string) => ({
  partId,
  mimeType,
  filename: "",
  headers: [{ name: "Content-Type", value: `${mimeType}; charset="UTF-8"` }],
  body: { size: Buffer.byteLength(text), data: base64Url(text) },
});

const childId = (partId: string, index: number) =>
  partId === "" ? String(index) : `${partId}.${index}`;

const bodyPayload = (message: StoredMessage, partId: string) =>
  message.html === undefined
    ? textPart("text/plain", partId, message.text)
    : {
        partId,
        mimeType: "multipart/alternative",
        filename: "",
        headers: [],
        body: { size: 0 },
        parts: [
          textPart("text/plain", childId(partId, 0), message.text),
          textPart("text/html", childId(partId, 1), message.html),
        ],
      };

const filePart = (file: StoredFile, partId: string) => ({
  partId,
  mimeType: file.contentType,
  filename: file.filename,
  headers: [
    { name: "Content-Type", value: file.contentType },
    { name: "Content-Disposition", value: "attachment" },
  ],
  body: {
    attachmentId: file.attachmentId,
    size: Buffer.from(file.data, "base64url").length,
  },
});

const fullPayload = (message: StoredMessage) => {
  if (message.payload !== undefined) {
    return {
      ...message.payload,
      headers: [...headersOf(message), ...(message.payload.headers ?? [])],
    };
  }
  if (message.files.length === 0) {
    return { ...bodyPayload(message, ""), headers: headersOf(message) };
  }
  return {
    partId: "",
    mimeType: "multipart/mixed",
    filename: "",
    headers: headersOf(message),
    body: { size: 0 },
    parts: [
      bodyPayload(message, "0"),
      ...message.files.map((file, index) => filePart(file, String(index + 1))),
    ],
  };
};

export const messageRef = (message: {
  readonly id: string;
  readonly threadId: string;
}) => ({
  id: message.id,
  threadId: message.threadId,
});

export const messageResource = (
  message: StoredMessage,
  format: MessageFormat,
  metadataHeaders: readonly string[]
) => {
  const minimal = {
    id: message.id,
    threadId: message.threadId,
    labelIds: message.labelIds,
    snippet: message.snippet ?? message.text.slice(0, 100),
    historyId: String(message.historyId),
    internalDate: String(message.internalDate),
    sizeEstimate: Buffer.byteLength(message.text),
  };
  if (format === "minimal") {
    return minimal;
  }
  if (format === "metadata") {
    const wanted = metadataHeaders.map((name) => name.toLowerCase());
    const headers = headersOf(message).filter(
      (header) =>
        wanted.length === 0 || wanted.includes(header.name.toLowerCase())
    );
    return {
      ...minimal,
      payload: {
        mimeType:
          message.html === undefined ? "text/plain" : "multipart/alternative",
        headers,
      },
    };
  }
  return { ...minimal, payload: fullPayload(message) };
};

const changeRef = (mailbox: Mailbox, messageId: string) => {
  const message =
    mailbox.messages.get(messageId) ?? mailbox.deleted.get(messageId);
  return message
    ? { ...messageRef(message), labelIds: message.labelIds }
    : { id: messageId, threadId: messageId };
};

export const historyResource = (
  mailbox: Mailbox,
  id: number,
  change: HistoryChange
) => {
  const message = changeRef(mailbox, change.messageId);
  const record = { id: String(id), messages: [messageRef(message)] };
  switch (change.type) {
    case "messageAdded":
      return { ...record, messagesAdded: [{ message }] };
    case "messageDeleted":
      return { ...record, messagesDeleted: [{ message }] };
    case "labelAdded":
      return {
        ...record,
        labelsAdded: [{ message, labelIds: change.labelIds }],
      };
    case "labelRemoved":
      return {
        ...record,
        labelsRemoved: [{ message, labelIds: change.labelIds }],
      };
    default:
      return record;
  }
};

export const historyTypeMatches = (
  change: HistoryChange,
  historyTypes: readonly string[]
) => historyTypes.length === 0 || historyTypes.includes(change.type);
