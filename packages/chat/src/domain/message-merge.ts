export interface StoredVersion {
  readonly deletedAt: Date | null;
  readonly editedAt: Date | null;
  readonly sentAt: Date;
}

export interface IncomingVersion {
  readonly editedAt: Date | null;
  readonly sentAt: Date;
}

export type MessageMerge = "write" | "metadata" | "thread";

const versionOf = (message: IncomingVersion) =>
  (message.editedAt ?? message.sentAt).getTime();

export const mergeMessage = (
  stored: StoredVersion | undefined,
  incoming: IncomingVersion
): MessageMerge => {
  if (stored === undefined) {
    return "write";
  }
  if (stored.deletedAt !== null) {
    return "metadata";
  }
  return versionOf(incoming) >= versionOf(stored) ? "write" : "thread";
};

export const showsInChannel = (message: {
  readonly id: string;
  readonly thread: {
    readonly rootId: string;
    readonly broadcast: boolean;
  } | null;
}) =>
  message.thread === null ||
  message.thread.rootId === message.id ||
  message.thread.broadcast;
