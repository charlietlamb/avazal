interface ReplyRow {
  readonly authorExternalId: string | null;
  readonly externalId: string;
}

const readThrough = (
  replies: readonly ReplyRow[],
  rootId: string,
  lastReadId: string | null,
  me: string
): number | null => {
  if (lastReadId === null) {
    return replies.findLastIndex((row) => row.authorExternalId === me);
  }
  if (lastReadId === rootId) {
    return -1;
  }
  const read = replies.findIndex((row) => row.externalId === lastReadId);
  return read === -1 ? null : read;
};

export const newRepliesAfter = (
  replies: readonly ReplyRow[],
  rootId: string,
  lastReadId: string | null,
  me: string
): number => {
  const read = readThrough(replies, rootId, lastReadId, me);
  if (read === null) {
    return 0;
  }
  return replies.slice(read + 1).filter((row) => row.authorExternalId !== me)
    .length;
};
