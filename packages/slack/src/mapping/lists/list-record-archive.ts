export const LIST_RECORD_ARCHIVE = "lists.records.archive";

export const listRecordArchiveParams = (
  listId: string,
  recordId: string,
  archived: boolean
): Readonly<Record<string, string>> => ({
  list_id: listId,
  ids: recordId,
  ...(archived ? {} : { restore: "true" }),
});
