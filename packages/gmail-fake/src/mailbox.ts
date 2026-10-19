import type { OutgoingFile } from "./outgoing";

export interface StoredFile extends OutgoingFile {
  readonly attachmentId: string;
}

export interface FakePart {
  readonly body?: {
    readonly attachmentId?: string;
    readonly data?: string;
    readonly size?: number;
  };
  readonly filename?: string;
  readonly headers?: readonly {
    readonly name: string;
    readonly value: string;
  }[];
  readonly mimeType: string;
  readonly parts?: readonly FakePart[];
}

export interface FakeMessageInput {
  readonly attachments?: Readonly<Record<string, string>>;
  readonly bcc?: string;
  readonly cc?: string;
  readonly files?: readonly OutgoingFile[];
  readonly from: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly html?: string;
  readonly internalDate?: number;
  readonly labelIds?: readonly string[];
  readonly messageId?: string;
  readonly payload?: FakePart;
  readonly raw?: string;
  readonly snippet?: string;
  readonly subject: string;
  readonly text: string;
  readonly threadId?: string;
  readonly to?: string;
}

export interface StoredMessage {
  readonly attachments: Readonly<Record<string, string>>;
  readonly bcc: string | undefined;
  readonly cc: string | undefined;
  readonly files: readonly StoredFile[];
  readonly from: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly historyId: number;
  readonly html: string | undefined;
  readonly id: string;
  readonly internalDate: number;
  readonly labelIds: string[];
  readonly messageId: string;
  readonly payload: FakePart | undefined;
  readonly raw: string | undefined;
  readonly snippet: string | undefined;
  readonly subject: string;
  readonly text: string;
  readonly threadId: string;
  readonly to: string;
}

export type HistoryChange =
  | { readonly type: "messageAdded"; readonly messageId: string }
  | { readonly type: "messageDeleted"; readonly messageId: string }
  | {
      readonly type: "labelAdded" | "labelRemoved";
      readonly messageId: string;
      readonly labelIds: readonly string[];
    };

interface HistoryRecord {
  readonly change: HistoryChange;
  readonly id: number;
}

const hexId = (n: number) => (0x18_00_00_00_00 + n).toString(16);

export class Mailbox {
  readonly messages = new Map<string, StoredMessage>();
  readonly deleted = new Map<string, StoredMessage>();
  readonly history: HistoryRecord[] = [];
  historyId = 1000;
  historyFloor = 0;
  private sequence = 0;

  readonly emailAddress: string;

  constructor(emailAddress: string) {
    this.emailAddress = emailAddress;
  }

  nextId() {
    this.sequence += 1;
    return hexId(this.sequence);
  }

  private record(change: HistoryChange) {
    this.historyId += 1;
    this.history.push({ id: this.historyId, change });
    return this.historyId;
  }

  deliver(input: FakeMessageInput, now: number) {
    const id = this.nextId();
    const historyId = this.record({ type: "messageAdded", messageId: id });
    const files = (input.files ?? []).map((file, index) => ({
      ...file,
      attachmentId: `${id}-file-${index}`,
    }));
    const message: StoredMessage = {
      id,
      threadId: input.threadId ?? id,
      labelIds: [...new Set(input.labelIds ?? ["INBOX", "UNREAD"])],
      internalDate: input.internalDate ?? now,
      historyId,
      from: input.from,
      to: input.to ?? this.emailAddress,
      cc: input.cc,
      bcc: input.bcc,
      headers: input.headers ?? {},
      messageId: input.messageId ?? `<${id}@fake.gmail>`,
      subject: input.subject,
      text: input.text,
      html: input.html,
      payload: input.payload,
      raw: input.raw,
      snippet: input.snippet,
      files,
      attachments: {
        ...input.attachments,
        ...Object.fromEntries(
          files.map((file) => [file.attachmentId, file.data])
        ),
      },
    };
    this.messages.set(id, message);
    return { ...message, labelIds: [...message.labelIds] };
  }

  remove(id: string) {
    const message = this.messages.get(id);
    if (!message) {
      return;
    }
    this.messages.delete(id);
    this.deleted.set(id, message);
    this.record({ type: "messageDeleted", messageId: id });
  }

  modify(id: string, add: readonly string[], remove: readonly string[]) {
    const message = this.messages.get(id);
    if (!message) {
      return;
    }
    const added = [...new Set(add)].filter(
      (label) => !message.labelIds.includes(label)
    );
    const removed = [...new Set(remove)].filter((label) =>
      message.labelIds.includes(label)
    );
    if (added.length === 0 && removed.length === 0) {
      return message;
    }
    const labelIds = [
      ...message.labelIds.filter((label) => !removed.includes(label)),
      ...added,
    ];
    if (added.length > 0) {
      this.record({ type: "labelAdded", messageId: id, labelIds: added });
    }
    if (removed.length > 0) {
      this.record({ type: "labelRemoved", messageId: id, labelIds: removed });
    }
    const updated = { ...message, labelIds, historyId: this.historyId };
    this.messages.set(id, updated);
    return updated;
  }

  expireHistory() {
    this.historyFloor = this.historyId;
  }

  historySince(startHistoryId: number) {
    if (startHistoryId < this.historyFloor) {
      return;
    }
    return this.history.filter((record) => record.id > startHistoryId);
  }

  newestFirst() {
    return [...this.messages.values()].sort(
      (a, b) => b.internalDate - a.internalDate || b.historyId - a.historyId
    );
  }
}
