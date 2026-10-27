interface ReplyRow {
  readonly authorExternalId: string | null;
  readonly externalId: string;
}

export const newRepliesAfter = (
  replies: readonly ReplyRow[],
  rootId: string,
  lastReadId: string | null,
  me: string
): number => {
  if (lastReadId === null) {
    return 0;
  }
  const read =
    lastReadId === rootId
      ? -1
      : replies.findIndex((row) => row.externalId === lastReadId);
  if (read === -1 && lastReadId !== rootId) {
    return 0;
  }
  return replies.slice(read + 1).filter((row) => row.authorExternalId !== me)
    .length;
};
