import type { FakeState } from "../fake-state";
import { notFound } from "../http/api-error";
import {
  historyResource,
  historyTypeMatches,
  type MessageFormat,
  messageRef,
  messageResource,
} from "../http/resources";

const pageOf = <A>(items: readonly A[], url: URL, fallbackSize: number) => {
  const start = Number(url.searchParams.get("pageToken") ?? "0");
  const size = Number(url.searchParams.get("maxResults") ?? fallbackSize);
  const end = start + size;
  return {
    page: items.slice(start, end),
    nextPageToken: end < items.length ? String(end) : undefined,
  };
};

const queryBound = (query: string, operator: "after" | "before") => {
  const match = query.match(new RegExp(`${operator}:(\\d+)`));
  return match ? Number(match[1]) * 1000 : undefined;
};

const RFC822_MESSAGE_ID = /rfc822msgid:(\S+)/;

export const listMessages = (state: FakeState, url: URL) => {
  const labelIds = url.searchParams.getAll("labelIds");
  const includeSpamTrash = url.searchParams.get("includeSpamTrash") === "true";
  const query = url.searchParams.get("q") ?? "";
  const after = queryBound(query, "after");
  const before = queryBound(query, "before");
  const messageId = query.match(RFC822_MESSAGE_ID)?.[1];
  const matching = state.mailbox
    .newestFirst()
    .filter((message) =>
      labelIds.every((label) => message.labelIds.includes(label))
    )
    .filter(
      (message) =>
        includeSpamTrash ||
        !message.labelIds.some((label) => label === "SPAM" || label === "TRASH")
    )
    .filter((message) => after === undefined || message.internalDate > after)
    .filter((message) => before === undefined || message.internalDate < before)
    .filter(
      (message) => messageId === undefined || message.messageId === messageId
    );
  const { page, nextPageToken } = pageOf(matching, url, 100);
  return Response.json({
    messages: page.map(messageRef),
    nextPageToken,
    resultSizeEstimate: matching.length,
  });
};

export const getMessage = (state: FakeState, id: string, url: URL) => {
  const message = state.mailbox.messages.get(id);
  if (!message) {
    return notFound();
  }
  const format = (url.searchParams.get("format") ?? "full") as MessageFormat;
  return Response.json(
    messageResource(message, format, url.searchParams.getAll("metadataHeaders"))
  );
};

export const getAttachment = (
  state: FakeState,
  id: string,
  attachmentId: string
) => {
  const data = state.mailbox.messages.get(id)?.attachments[attachmentId];
  return data === undefined
    ? notFound()
    : Response.json({
        size: Buffer.from(data, "base64url").length,
        data,
      });
};

export const listHistory = (state: FakeState, url: URL) => {
  const start = Number(url.searchParams.get("startHistoryId"));
  const records = state.mailbox.historySince(start);
  if (!records) {
    return notFound();
  }
  const historyTypes = url.searchParams.getAll("historyTypes");
  const matching = records.filter((record) =>
    historyTypeMatches(record.change, historyTypes)
  );
  const { page, nextPageToken } = pageOf(matching, url, 100);
  return Response.json({
    history: page.map((record) =>
      historyResource(state.mailbox, record.id, record.change)
    ),
    historyId: String(state.mailbox.historyId),
    nextPageToken,
  });
};
